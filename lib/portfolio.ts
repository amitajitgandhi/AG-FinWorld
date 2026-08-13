import { readData, writeData } from './github';
import {
  Coupon,
  Entry,
  Member,
  MEMBERS,
  PortfolioData,
  Snapshot,
} from './types';
import { xirr } from './xirr';
import { PRIMARY_BANK_INSTITUTION } from './constants';

function todayISODate(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateId(): string {
  return `e_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/** Entries with status === 'closed' are excluded from all "live" totals
 * (net worth, by-member, by-category, snapshots, insights) but are never
 * deleted from data.entries — they remain for historical/closed record
 * keeping. Missing `status` is treated as 'active'. Use this helper
 * everywhere entries are summed/reduced for current totals so the filter
 * stays consistent. */
export function getActiveEntries(entries: Entry[]): Entry[] {
  return entries.filter((e) => e.status !== 'closed');
}

function computeSnapshotFromEntries(entries: Entry[], date: string): Snapshot {
  const byMember: Record<Member, number> = {
    Amit: 0,
    Rashmi: 0,
    Ajit: 0,
    Suvarna: 0,
  };
  const byCategory: Record<string, number> = {};
  let totalAssets = 0;
  let totalLiabilities = 0;

  for (const e of getActiveEntries(entries)) {
    const value = e.currentValue || 0;
    byCategory[e.category] = (byCategory[e.category] || 0) + value;

    if (e.type === 'asset') {
      totalAssets += value;
      byMember[e.member] += value;
    } else {
      totalLiabilities += value;
      byMember[e.member] -= value;
    }
  }

  return {
    date,
    totalAssets,
    totalLiabilities,
    netWorth: totalAssets - totalLiabilities,
    byMember,
    byCategory,
  };
}

/** Recomputes a snapshot for today from current entries and upserts it
 * into data.snapshots (one snapshot per date; overwrite if one exists). */
export function upsertTodaySnapshot(data: PortfolioData): PortfolioData {
  const date = todayISODate();
  const snapshot = computeSnapshotFromEntries(data.entries, date);
  const existingIndex = data.snapshots.findIndex((s) => s.date === date);
  const snapshots = [...data.snapshots];
  if (existingIndex >= 0) {
    snapshots[existingIndex] = snapshot;
  } else {
    snapshots.push(snapshot);
  }
  snapshots.sort((a, b) => a.date.localeCompare(b.date));
  return { ...data, snapshots };
}

export async function getPortfolio(): Promise<PortfolioData> {
  return readData();
}

export async function addEntry(input: Omit<Entry, 'id' | 'createdAt' | 'updatedAt'>): Promise<PortfolioData> {
  const data = await readData();
  const now = new Date().toISOString();
  const entry: Entry = {
    ...input,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
  };
  const next: PortfolioData = { ...data, entries: [...data.entries, entry] };
  const withSnapshot = upsertTodaySnapshot(next);
  await writeData(withSnapshot);
  return withSnapshot;
}

export async function updateEntry(
  id: string,
  updates: Partial<Omit<Entry, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<PortfolioData> {
  const data = await readData();
  const idx = data.entries.findIndex((e) => e.id === id);
  if (idx === -1) {
    throw new Error('Entry not found');
  }
  const updatedEntry: Entry = {
    ...data.entries[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  const entries = [...data.entries];
  entries[idx] = updatedEntry;
  const next: PortfolioData = { ...data, entries };
  const withSnapshot = upsertTodaySnapshot(next);
  await writeData(withSnapshot);
  return withSnapshot;
}

export async function deleteEntry(id: string): Promise<PortfolioData> {
  const data = await readData();
  const entries = data.entries.filter((e) => e.id !== id);
  const next: PortfolioData = { ...data, entries };
  const withSnapshot = upsertTodaySnapshot(next);
  await writeData(withSnapshot);
  return withSnapshot;
}

// ---------------- Coupons (Bond entries) ----------------

function generateCouponId(): string {
  return `c_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/** Appends a coupon to an entry's coupons array (does not mutate the input
 * entry). Callers are responsible for persisting the returned entry via
 * updateEntry. */
export function addCoupon(entry: Entry, coupon: Omit<Coupon, 'id'> & { id?: string }): Entry {
  const newCoupon: Coupon = { ...coupon, id: coupon.id || generateCouponId() };
  return { ...entry, coupons: [...(entry.coupons || []), newCoupon] };
}

/** Patches an existing coupon by id (does not mutate the input entry).
 * Callers are responsible for persisting the returned entry via
 * updateEntry. */
export function updateCoupon(entry: Entry, couponId: string, patch: Partial<Omit<Coupon, 'id'>>): Entry {
  const coupons = (entry.coupons || []).map((c) => (c.id === couponId ? { ...c, ...patch } : c));
  return { ...entry, coupons };
}

// ---------------- Close & transfer to bank ----------------

/**
 * Closes a Fixed Deposit or Bond entry (matured / redeemed) and transfers
 * the final proceeds into the member's primary bank account.
 *
 * Note: only `finalAmount` credits the bank account. Coupons received
 * along the way are NOT auto-added to any bank balance here — they are
 * tracked purely for XIRR / historical record. The user is expected to
 * already reflect coupon cash via their own ordinary bank-balance edits
 * (or those coupons flowed into an account outside this app's tracking).
 * Auto-crediting them here on top of `finalAmount` would double-count.
 */
export function closeEntryAndTransferToBank(
  data: PortfolioData,
  entryId: string,
  finalAmount: number,
  finalDate: string
): PortfolioData {
  const entries = [...data.entries];
  const idx = entries.findIndex((e) => e.id === entryId);
  if (idx === -1) {
    throw new Error('Entry not found');
  }
  const entry = entries[idx];
  if (entry.category !== 'Fixed Deposit' && entry.category !== 'Bond') {
    throw new Error('Only Fixed Deposit or Bond entries can be closed and transferred');
  }

  let computedXirr: number | undefined;

  if (entry.category === 'Bond') {
    // Full cashflow list: initial investment (outflow), every received
    // coupon (inflow), then the final principal/redemption inflow.
    const cashflows: { date: string; amount: number }[] = [];
    if (entry.investedDate && typeof entry.investedValue === 'number') {
      cashflows.push({ date: entry.investedDate, amount: -entry.investedValue });
    }
    for (const c of entry.coupons || []) {
      if (c.status === 'received' && c.receivedDate && typeof c.receivedAmount === 'number') {
        cashflows.push({ date: c.receivedDate, amount: c.receivedAmount });
      }
    }
    cashflows.push({ date: finalDate, amount: finalAmount });
    const result = xirr(cashflows);
    if (result !== null) computedXirr = result;
  } else if (entry.category === 'Fixed Deposit') {
    // Simple two-cashflow case; skip silently (no crash) if investedDate
    // is missing since XIRR is optional for FDs.
    if (entry.investedDate && typeof entry.investedValue === 'number') {
      const result = xirr([
        { date: entry.investedDate, amount: -entry.investedValue },
        { date: finalDate, amount: finalAmount },
      ]);
      if (result !== null) computedXirr = result;
    }
  }

  const closedEntry: Entry = {
    ...entry,
    status: 'closed',
    closedDate: finalDate,
    currentValue: 0, // proceeds have moved out to the bank account below
    updatedAt: finalDate,
    ...(computedXirr !== undefined ? { xirr: computedXirr } : {}),
  };
  entries[idx] = closedEntry;

  // Find (or create) the member's primary bank account and credit it with
  // finalAmount. Coupons already received are NOT added again here — see
  // the function-level comment above.
  const bankIdx = entries.findIndex(
    (e) =>
      e.member === entry.member &&
      e.category === 'Bank Account' &&
      e.institution === PRIMARY_BANK_INSTITUTION
  );

  if (bankIdx !== -1) {
    entries[bankIdx] = {
      ...entries[bankIdx],
      currentValue: entries[bankIdx].currentValue + finalAmount,
      updatedAt: finalDate,
    };
  } else {
    const newBankEntry: Entry = {
      id: generateId(),
      member: entry.member,
      type: 'asset',
      category: 'Bank Account',
      name: 'Savings Account',
      institution: PRIMARY_BANK_INSTITUTION,
      currentValue: finalAmount,
      status: 'active',
      createdAt: finalDate,
      updatedAt: finalDate,
    };
    entries.push(newBankEntry);
  }

  const next: PortfolioData = { ...data, entries };
  return upsertTodaySnapshot(next);
}

// ---------------- Insights ----------------

export interface TrendComparison {
  label: string;
  snapshotDate: string | null;
  netWorth: number | null;
  changeAbs: number | null;
  changePct: number | null;
}

export interface Mover {
  id: string;
  name: string;
  member: Member;
  category: string;
  previousValue: number;
  currentValue: number;
  changeAbs: number;
  changePct: number | null;
}

export interface Insights {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  byMember: Record<Member, number>;
  byCategoryAssets: { category: string; value: number; pct: number }[];
  byCategoryLiabilities: { category: string; value: number; pct: number }[];
  byMemberBreakdown: { member: Member; netWorth: number; pct: number }[];
  comparisons: TrendComparison[];
  topMovers: Mover[];
  debtToAssetRatio: number | null;
  facts: string[];
  snapshots: Snapshot[];
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

/** Finds the snapshot whose date is closest to (today - months) while being
 * on or before today. */
function findSnapshotNearMonthsAgo(
  snapshots: Snapshot[],
  months: number,
  today: Date
): Snapshot | null {
  const target = addMonths(today, -months);
  const eligible = snapshots.filter((s) => new Date(s.date) <= today);
  if (eligible.length === 0) return null;

  let best: Snapshot | null = null;
  let bestDiff = Infinity;
  for (const s of eligible) {
    const diff = Math.abs(new Date(s.date).getTime() - target.getTime());
    if (diff < bestDiff) {
      bestDiff = diff;
      best = s;
    }
  }
  return best;
}

function pctChange(from: number, to: number): number | null {
  if (from === 0) return null;
  return ((to - from) / Math.abs(from)) * 100;
}

export function computeInsights(data: PortfolioData): Insights {
  const today = new Date();
  // Closed entries (matured FDs/Bonds moved to a bank account, etc.) are
  // excluded from all live totals/insights but remain in data.entries for
  // historical record.
  const entries = getActiveEntries(data.entries);
  const snapshots = [...data.snapshots].sort((a, b) => a.date.localeCompare(b.date));

  let totalAssets = 0;
  let totalLiabilities = 0;
  const byMember: Record<Member, number> = { Amit: 0, Rashmi: 0, Ajit: 0, Suvarna: 0 };
  const assetCategoryTotals: Record<string, number> = {};
  const liabilityCategoryTotals: Record<string, number> = {};

  for (const e of entries) {
    const value = e.currentValue || 0;
    if (e.type === 'asset') {
      totalAssets += value;
      byMember[e.member] += value;
      assetCategoryTotals[e.category] = (assetCategoryTotals[e.category] || 0) + value;
    } else {
      totalLiabilities += value;
      byMember[e.member] -= value;
      liabilityCategoryTotals[e.category] = (liabilityCategoryTotals[e.category] || 0) + value;
    }
  }
  const netWorth = totalAssets - totalLiabilities;

  const byCategoryAssets = Object.entries(assetCategoryTotals)
    .map(([category, value]) => ({
      category,
      value,
      pct: totalAssets > 0 ? (value / totalAssets) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const byCategoryLiabilities = Object.entries(liabilityCategoryTotals)
    .map(([category, value]) => ({
      category,
      value,
      pct: totalLiabilities > 0 ? (value / totalLiabilities) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const byMemberBreakdown = MEMBERS.map((member) => ({
    member,
    netWorth: byMember[member],
    pct: netWorth !== 0 ? (byMember[member] / netWorth) * 100 : 0,
  }));

  const comparisons: TrendComparison[] = [1, 3].map((months) => {
    const snap = findSnapshotNearMonthsAgo(snapshots, months, today);
    if (!snap) {
      return {
        label: `${months} month${months > 1 ? 's' : ''} ago`,
        snapshotDate: null,
        netWorth: null,
        changeAbs: null,
        changePct: null,
      };
    }
    const changeAbs = netWorth - snap.netWorth;
    const changePct = pctChange(snap.netWorth, netWorth);
    return {
      label: `${months} month${months > 1 ? 's' : ''} ago`,
      snapshotDate: snap.date,
      netWorth: snap.netWorth,
      changeAbs,
      changePct,
    };
  });

  // Top movers: compare current entry values vs. the previous snapshot's
  // category+member composition is not entry-level, so we approximate by
  // comparing against the entry values recorded implicitly at the time of
  // the previous snapshot using createdAt/updatedAt heuristics not available.
  // Instead, we surface movers based on entries updated most recently with
  // the largest absolute change vs their invested value (best available
  // proxy for "movement") when no entry-level history exists.
  const movers: Mover[] = entries
    .map((e) => {
      const previousValue = e.investedValue ?? e.currentValue;
      const changeAbs = e.currentValue - previousValue;
      return {
        id: e.id,
        name: e.name,
        member: e.member,
        category: e.category,
        previousValue,
        currentValue: e.currentValue,
        changeAbs,
        changePct: pctChange(previousValue, e.currentValue),
      };
    })
    .filter((m) => m.changeAbs !== 0)
    .sort((a, b) => Math.abs(b.changeAbs) - Math.abs(a.changeAbs))
    .slice(0, 5);

  const debtToAssetRatio = totalAssets > 0 ? totalLiabilities / totalAssets : null;

  const facts: string[] = [];

  // Category trend facts (3 months) using snapshot byCategory data.
  const snap3 = findSnapshotNearMonthsAgo(snapshots, 3, today);
  if (snap3) {
    for (const cat of byCategoryAssets) {
      const prevVal = snap3.byCategory[cat.category];
      if (prevVal && prevVal > 0) {
        const change = pctChange(prevVal, cat.value);
        if (change !== null && Math.abs(change) >= 1) {
          facts.push(
            `${cat.category} is ${change >= 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}% over 3 months.`
          );
        }
      }
    }
  }

  // Month-over-month liability facts.
  const snap1 = findSnapshotNearMonthsAgo(snapshots, 1, today);
  if (snap1) {
    for (const catLiab of byCategoryLiabilities) {
      const prevVal = snap1.byCategory[catLiab.category];
      if (prevVal !== undefined) {
        const diff = prevVal - catLiab.value;
        if (Math.abs(diff) >= 1000) {
          facts.push(
            `${catLiab.category} ${diff > 0 ? 'reduced' : 'increased'} by ₹${Math.abs(diff).toLocaleString('en-IN')} this month.`
          );
        }
      }
    }
  }

  // Per-member category concentration facts.
  for (const member of MEMBERS) {
    const memberEntries = entries.filter((e) => e.member === member && e.type === 'asset');
    const memberAssetTotal = memberEntries.reduce((sum, e) => sum + e.currentValue, 0);
    if (memberAssetTotal <= 0) continue;
    const catTotals: Record<string, number> = {};
    for (const e of memberEntries) {
      catTotals[e.category] = (catTotals[e.category] || 0) + e.currentValue;
    }
    const [topCat, topVal] = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];
    const pct = (topVal / memberAssetTotal) * 100;
    if (pct >= 30) {
      facts.push(`${topCat}s make up ${pct.toFixed(0)}% of ${member}'s assets.`);
    }
  }

  // Debt ratio fact.
  if (debtToAssetRatio !== null) {
    facts.push(`The family's debt-to-asset ratio is ${(debtToAssetRatio * 100).toFixed(1)}%.`);
  }

  // Net worth trend fact.
  const oneMoComparison = comparisons.find((c) => c.label.startsWith('1 month'));
  if (oneMoComparison && oneMoComparison.changeAbs !== null) {
    facts.push(
      `Family net worth is ${oneMoComparison.changeAbs >= 0 ? 'up' : 'down'} ₹${Math.abs(
        oneMoComparison.changeAbs
      ).toLocaleString('en-IN')} (${oneMoComparison.changePct !== null ? Math.abs(oneMoComparison.changePct).toFixed(1) : '—'}%) vs. 1 month ago.`
    );
  }

  return {
    totalAssets,
    totalLiabilities,
    netWorth,
    byMember,
    byCategoryAssets,
    byCategoryLiabilities,
    byMemberBreakdown,
    comparisons,
    topMovers: movers,
    debtToAssetRatio,
    facts,
    snapshots,
  };
}

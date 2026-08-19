import { readData, writeData } from './github';
import {
  Coupon,
  DetailRecord,
  Entry,
  ManualSnapshot,
  Member,
  MEMBERS,
  PortfolioData,
  Snapshot,
  SnapshotEntryDetail,
  UdharEntry,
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

/** Upserts a { date, currentValue, investedValue } point into an entry's
 * valueHistory (does not mutate the input entry — returns a new Entry).
 * One point per calendar day: if a point for `date` already exists it is
 * overwritten in place, otherwise a new point is appended. This mirrors the
 * upsert-per-day pattern used for the family-wide snapshot so multiple
 * edits on the same day don't spam duplicate history rows, while every
 * distinct day of editing accumulates a new point. */
export function upsertValueHistoryPoint(
  entry: Entry,
  date: string,
  currentValue: number,
  investedValue?: number
): Entry {
  const history = [...(entry.valueHistory || [])];
  const point = { date, currentValue, ...(investedValue !== undefined ? { investedValue } : {}) };
  const idx = history.findIndex((p) => p.date === date);
  if (idx >= 0) {
    history[idx] = point;
  } else {
    history.push(point);
  }
  history.sort((a, b) => a.date.localeCompare(b.date));
  return { ...entry, valueHistory: history };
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

/** If this is a Gold entry with a weight set, its currentValue is derived
 * from weight * the global gold price rather than being manually entered —
 * keeps it in sync automatically whenever the entry is saved. Entries
 * without a weight (e.g. existing manually-valued Gold holdings) are left
 * untouched. If no global price has been set yet, falls back to whatever
 * currentValue was already given (nothing to compute with). */
function applyGoldWeightPricing(entry: Entry, data: PortfolioData): Entry {
  if (entry.category !== 'Gold' || entry.weightGrams === undefined) return entry;
  const price = data.settings?.goldPricePerGram;
  if (price === undefined) return entry;
  return { ...entry, currentValue: Math.round(entry.weightGrams * price * 100) / 100 };
}

export async function addEntry(input: Omit<Entry, 'id' | 'createdAt' | 'updatedAt'>): Promise<PortfolioData> {
  const data = await readData();
  const now = new Date().toISOString();
  let entry: Entry = {
    ...input,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
  };
  entry = applyGoldWeightPricing(entry, data);
  entry = upsertValueHistoryPoint(entry, now.slice(0, 10), entry.currentValue, entry.investedValue);
  const next: PortfolioData = { ...data, entries: [...data.entries, entry] };
  await writeData(next);
  return next;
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
  const existing = data.entries[idx];
  let updatedEntry: Entry = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  updatedEntry = applyGoldWeightPricing(updatedEntry, data);

  // Compare against the entry AFTER gold-weight repricing (not just the raw
  // `updates` payload) so a weight/price-driven currentValue change is
  // still recorded in valueHistory even when the client never sent an
  // explicit `currentValue` itself.
  const valueChanged =
    updatedEntry.currentValue !== existing.currentValue ||
    (updates.investedValue !== undefined && updates.investedValue !== existing.investedValue);
  if (valueChanged) {
    updatedEntry = upsertValueHistoryPoint(
      updatedEntry,
      todayISODate(),
      updatedEntry.currentValue,
      updatedEntry.investedValue
    );
  }

  const entries = [...data.entries];
  entries[idx] = updatedEntry;
  const next: PortfolioData = { ...data, entries };
  await writeData(next);
  return next;
}

export async function deleteEntry(id: string): Promise<PortfolioData> {
  const data = await readData();
  const entries = data.entries.filter((e) => e.id !== id);
  const next: PortfolioData = { ...data, entries };
  await writeData(next);
  return next;
}

/** Updates the global gold price (₹/gram) and recomputes `currentValue` for
 * every active Gold entry that has a `weightGrams` set, across ALL members
 * — that's the whole point of tracking weight instead of a manually-typed
 * value. Gold entries without a weight (valued the old manual way) are left
 * completely untouched. Recomputed entries also get a valueHistory point
 * for today so their trend still reflects the repricing. */
export async function updateGoldPrice(pricePerGram: number): Promise<PortfolioData> {
  const data = await readData();
  const today = todayISODate();
  const entries = data.entries.map((e) => {
    if (e.category !== 'Gold' || e.weightGrams === undefined) return e;
    const newValue = Math.round(e.weightGrams * pricePerGram * 100) / 100;
    if (newValue === e.currentValue) return e;
    const repriced: Entry = { ...e, currentValue: newValue, updatedAt: new Date().toISOString() };
    return upsertValueHistoryPoint(repriced, today, repriced.currentValue, repriced.investedValue);
  });
  const next: PortfolioData = {
    ...data,
    entries,
    settings: {
      ...(data.settings || {}),
      goldPricePerGram: pricePerGram,
      goldPriceUpdatedAt: new Date().toISOString(),
    },
  };
  await writeData(next);
  return next;
}

// ---------------- Important Details (member-wise reference vault) ----------------
//
// A NEW, separate concept from Entry records above — purely informational
// reference data (bank account numbers, IFSC, UAN/PRAN, demat/trading IDs,
// etc). Never affects net worth or any financial totals/insights, so these
// CRUD functions are simple — no snapshot/insights recompute needed.

function generateDetailId(): string {
  return `d_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function addDetail(
  input: Omit<DetailRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<PortfolioData> {
  const data = await readData();
  const now = new Date().toISOString();
  const detail: DetailRecord = {
    ...input,
    id: generateDetailId(),
    createdAt: now,
    updatedAt: now,
  };
  const next: PortfolioData = {
    ...data,
    importantDetails: [...(data.importantDetails || []), detail],
  };
  await writeData(next);
  return next;
}

export async function updateDetail(
  id: string,
  updates: Partial<Omit<DetailRecord, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<PortfolioData> {
  const data = await readData();
  const importantDetails = data.importantDetails || [];
  const idx = importantDetails.findIndex((d) => d.id === id);
  if (idx === -1) {
    throw new Error('Detail not found');
  }
  const existing = importantDetails[idx];
  const updatedDetail: DetailRecord = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  const nextDetails = [...importantDetails];
  nextDetails[idx] = updatedDetail;
  const next: PortfolioData = { ...data, importantDetails: nextDetails };
  await writeData(next);
  return next;
}

export async function deleteDetail(id: string): Promise<PortfolioData> {
  const data = await readData();
  const importantDetails = (data.importantDetails || []).filter((d) => d.id !== id);
  const next: PortfolioData = { ...data, importantDetails };
  await writeData(next);
  return next;
}

function generateUdharId(): string {
  return `u_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function addUdhar(
  input: Omit<UdharEntry, 'id' | 'createdAt'>
): Promise<PortfolioData> {
  const data = await readData();
  const entry: UdharEntry = {
    ...input,
    id: generateUdharId(),
    createdAt: new Date().toISOString(),
  };
  const next: PortfolioData = { ...data, udhar: [...(data.udhar || []), entry] };
  await writeData(next);
  return next;
}

export async function updateUdhar(
  id: string,
  updates: Partial<Omit<UdharEntry, 'id' | 'createdAt'>>
): Promise<PortfolioData> {
  const data = await readData();
  const udhar = data.udhar || [];
  const idx = udhar.findIndex((u) => u.id === id);
  if (idx === -1) {
    throw new Error('Udhar entry not found');
  }
  const updated: UdharEntry = { ...udhar[idx], ...updates };
  const nextUdhar = [...udhar];
  nextUdhar[idx] = updated;
  const next: PortfolioData = { ...data, udhar: nextUdhar };
  await writeData(next);
  return next;
}

/** "Received" is modeled as deletion — there's no separate collected/
 * pending status to track once the money's back. */
export async function deleteUdhar(id: string): Promise<PortfolioData> {
  const data = await readData();
  const udhar = (data.udhar || []).filter((u) => u.id !== id);
  const next: PortfolioData = { ...data, udhar };
  await writeData(next);
  return next;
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

  let closedEntry: Entry = {
    ...entry,
    status: 'closed',
    closedDate: finalDate,
    currentValue: 0, // proceeds have moved out to the bank account below
    updatedAt: finalDate,
    ...(computedXirr !== undefined ? { xirr: computedXirr } : {}),
  };
  closedEntry = upsertValueHistoryPoint(closedEntry, finalDate, closedEntry.currentValue, closedEntry.investedValue);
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
    const updatedBankValue = entries[bankIdx].currentValue + finalAmount;
    entries[bankIdx] = upsertValueHistoryPoint(
      {
        ...entries[bankIdx],
        currentValue: updatedBankValue,
        updatedAt: finalDate,
      },
      finalDate,
      updatedBankValue,
      entries[bankIdx].investedValue
    );
  } else {
    let newBankEntry: Entry = {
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
    newBankEntry = upsertValueHistoryPoint(newBankEntry, finalDate, finalAmount, undefined);
    entries.push(newBankEntry);
  }

  return { ...data, entries };
}

// ---------------- Manual snapshots ----------------

/** Builds a fresh, numbered, timestamped snapshot from the portfolio's
 * currently-active entries and appends it to `data.manualSnapshots`.
 * `nextSnapshotSeq` always increments, even across deletions, so snapshot
 * numbers are never reused. Multiple snapshots taken on the same day are
 * kept distinctly — every call appends a new entry, there is no
 * upsert-per-day behavior here (unlike the old automatic mechanism). */
export function takeSnapshot(data: PortfolioData): PortfolioData {
  const activeEntries = getActiveEntries(data.entries);
  const base = computeSnapshotFromEntries(data.entries, todayISODate());

  const entries: SnapshotEntryDetail[] = activeEntries.map((e) => ({
    id: e.id,
    member: e.member,
    type: e.type,
    category: e.category,
    name: e.name,
    currentValue: e.currentValue,
    ...(e.investedValue !== undefined ? { investedValue: e.investedValue } : {}),
  }));

  // Older data files (from before this feature existed) won't have these
  // fields at all, which used to crash with "is not iterable" — always
  // fall back to safe defaults instead of assuming they're present.
  const existingSnapshots = data.manualSnapshots || [];
  const nextSeq = data.nextSnapshotSeq ?? 1;

  const snapshot: ManualSnapshot = {
    seq: nextSeq,
    takenAt: new Date().toISOString(),
    totalAssets: base.totalAssets,
    totalLiabilities: base.totalLiabilities,
    netWorth: base.netWorth,
    byMember: base.byMember,
    byCategory: base.byCategory,
    entries,
  };

  return {
    ...data,
    manualSnapshots: [...existingSnapshots, snapshot],
    nextSnapshotSeq: nextSeq + 1,
  };
}

/** Removes the manual snapshot with the given `seq`. Does NOT change
 * `nextSnapshotSeq` — numbers are never reused/renumbered. */
export function deleteSnapshot(data: PortfolioData, seq: number): PortfolioData {
  return {
    ...data,
    manualSnapshots: (data.manualSnapshots || []).filter((s) => s.seq !== seq),
  };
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

function pctChange(from: number, to: number): number | null {
  if (from === 0) return null;
  return ((to - from) / Math.abs(from)) * 100;
}

export function computeInsights(data: PortfolioData): Insights {
  // Closed entries (matured FDs/Bonds moved to a bank account, etc.) are
  // excluded from all live totals/insights but remain in data.entries for
  // historical record.
  const entries = getActiveEntries(data.entries);
  const snapshots = [...data.snapshots].sort((a, b) => a.date.localeCompare(b.date));
  const manualSnapshots = [...(data.manualSnapshots || [])].sort((a, b) => a.seq - b.seq);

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

  // Single "vs previous snapshot" comparison, replacing the old "vs 1
  // month ago / vs 3 months ago" pair that was derived from the automatic
  // daily-snapshot array. Needs at least 2 manual snapshots to compare.
  let comparisons: TrendComparison[];
  if (manualSnapshots.length >= 2) {
    const latest = manualSnapshots[manualSnapshots.length - 1];
    const previous = manualSnapshots[manualSnapshots.length - 2];
    const changeAbs = latest.netWorth - previous.netWorth;
    const changePct = pctChange(previous.netWorth, latest.netWorth);
    comparisons = [
      {
        label: `vs Snapshot #${previous.seq}`,
        snapshotDate: previous.takenAt,
        netWorth: previous.netWorth,
        changeAbs,
        changePct,
      },
    ];
  } else {
    comparisons = [
      {
        label: 'vs previous snapshot',
        snapshotDate: null,
        netWorth: null,
        changeAbs: null,
        changePct: null,
      },
    ];
  }

  // Top movers: when an entry has at least 2 recorded valueHistory points,
  // use real period-over-period movement — the previous history point vs.
  // the entry's current value. This reflects actual revaluations captured
  // over time (the primary case being Mutual Fund/Stocks edited in place).
  // Entries with fewer than 2 history points fall back to the old proxy of
  // comparing investedValue vs. currentValue (best available signal before
  // any real history has accumulated).
  const movers: Mover[] = entries
    .map((e) => {
      const history = e.valueHistory || [];
      let previousValue: number;
      if (history.length >= 2) {
        previousValue = history[history.length - 2].currentValue;
      } else {
        previousValue = e.investedValue ?? e.currentValue;
      }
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

  // Category-level facts vs the previous manual snapshot (replaces the old
  // 3-month / 1-month category facts that were derived from the automatic
  // daily-snapshot array).
  if (manualSnapshots.length >= 2) {
    const previousSnap = manualSnapshots[manualSnapshots.length - 2];

    for (const cat of byCategoryAssets) {
      const prevVal = previousSnap.byCategory[cat.category];
      if (prevVal && prevVal > 0) {
        const change = pctChange(prevVal, cat.value);
        if (change !== null && Math.abs(change) >= 1) {
          facts.push(
            `${cat.category} is ${change >= 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}% since your last snapshot.`
          );
        }
      }
    }

    for (const catLiab of byCategoryLiabilities) {
      const prevVal = previousSnap.byCategory[catLiab.category];
      if (prevVal !== undefined) {
        const diff = prevVal - catLiab.value;
        if (Math.abs(diff) >= 1000) {
          facts.push(
            `${catLiab.category} ${diff > 0 ? 'reduced' : 'increased'} by ₹${Math.abs(diff).toLocaleString('en-IN')} since your last snapshot.`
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

  // Net worth trend fact (vs previous manual snapshot).
  const netWorthComparison = comparisons[0];
  if (netWorthComparison && netWorthComparison.changeAbs !== null) {
    facts.push(
      `Family net worth is ${netWorthComparison.changeAbs >= 0 ? 'up' : 'down'} ₹${Math.abs(
        netWorthComparison.changeAbs
      ).toLocaleString('en-IN')} (${netWorthComparison.changePct !== null ? Math.abs(netWorthComparison.changePct).toFixed(1) : '—'}%) vs your last snapshot.`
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

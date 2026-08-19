export type Member = 'Amit' | 'Rashmi' | 'Ajit' | 'Suvarna';

export const MEMBERS: Member[] = ['Amit', 'Rashmi', 'Ajit', 'Suvarna'];

export type EntryType = 'asset' | 'liability';

export type AssetCategory =
  | 'Bank Account'
  | 'Fixed Deposit'
  | 'Bond'
  | 'Mutual Fund'
  | 'Gold'
  | 'Stocks'
  | 'PPF/EPF'
  | 'Real Estate'
  | 'Other';

export type LiabilityCategory = 'Home Loan' | 'Personal Loan' | 'Other';

export type Category = AssetCategory | LiabilityCategory;

export const ASSET_CATEGORIES: AssetCategory[] = [
  'Bank Account',
  'Fixed Deposit',
  'Bond',
  'Mutual Fund',
  'Gold',
  'Stocks',
  'PPF/EPF',
  'Real Estate',
  'Other',
];

export const LIABILITY_CATEGORIES: LiabilityCategory[] = [
  'Home Loan',
  'Personal Loan',
  'Other',
];

export interface Coupon {
  id: string;
  dueDate: string; // ISO date, expected/scheduled coupon date (e.g. monthly)
  expectedAmount?: number;
  receivedAmount?: number;
  receivedDate?: string;
  status: 'pending' | 'received';
}

export interface Entry {
  id: string;
  member: Member;
  type: EntryType;
  category: Category;
  name: string;
  institution?: string;
  currentValue: number;
  investedValue?: number;
  interestRate?: number;
  maturityDate?: string;
  /** Structured eventual maturity payout for a Fixed Deposit/Bond, distinct
   * from `currentValue` (which just mirrors `investedValue` until the entry
   * is closed). Previously this figure only lived inside free-text `notes`. */
  maturityAmount?: number;
  /** ISO date the FD/Bond was purchased/invested — distinct from createdAt/
   * updatedAt, which are just record bookkeeping timestamps. */
  investedDate?: string;
  /** Missing status is treated as 'active' everywhere in code. */
  status?: 'active' | 'closed';
  /** Set when an entry is closed/matured and moved to historical. */
  closedDate?: string;
  /** Computed annualized XIRR % once a bond (or FD) is closed. */
  xirr?: number;
  /** Only meaningful for category === 'Bond'. */
  coupons?: Coupon[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
  /** Per-entry value history so holdings that are revalued in place (e.g.
   * Mutual Fund / Stocks) still show a progression over time. One point is
   * recorded per distinct calendar day the entry's currentValue/investedValue
   * changed (same-day edits upsert/overwrite that day's point rather than
   * appending duplicates). date = YYYY-MM-DD. */
  valueHistory?: { date: string; currentValue: number; investedValue?: number }[];
  /** Only meaningful for category === 'Gold'. When set, `currentValue` is
   * automatically kept in sync as weightGrams * PortfolioData.settings
   * .goldPricePerGram — both when this entry is saved and whenever the
   * global gold price is updated (see updateGoldPrice in lib/portfolio.ts).
   * Existing Gold entries without a weight keep their manually-entered
   * currentValue untouched. */
  weightGrams?: number;
}

export interface Snapshot {
  date: string; // YYYY-MM-DD
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  byMember: Record<Member, number>;
  byCategory: Record<string, number>;
}

/** Per-entry detail captured at the moment a manual snapshot is taken
 * (active entries only). */
export interface SnapshotEntryDetail {
  id: string;
  member: Member;
  type: EntryType;
  category: Category;
  name: string;
  currentValue: number;
  investedValue?: number;
}

/** A manual, user-triggered, numbered point-in-time capture of the whole
 * portfolio. `seq` is a permanent label — it is never reused, even after
 * the snapshot it was assigned to is deleted (see PortfolioData.nextSnapshotSeq). */
export interface ManualSnapshot {
  seq: number;
  takenAt: string; // full ISO timestamp (date + time)
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  byMember: Record<Member, number>;
  byCategory: Record<string, number>;
  entries: SnapshotEntryDetail[];
}

/** Sensitive person-wise reference info — Aadhaar, PAN, bank account
 * numbers, IFSC, UAN/PRAN, demat/trading IDs, etc. This is a NEW, separate
 * concept from investment `Entry` records: it is purely informational and
 * does NOT affect net worth or any financial totals/insights. */
export type DetailCategory = 'Aadhaar' | 'PAN' | 'Bank Account' | 'PF/UAN' | 'NPS' | 'Demat/Trading' | 'Other';

/** Canonical display order for detail categories (also the section order
 * used when the Details tab groups records by category). */
export const DETAIL_CATEGORIES: DetailCategory[] = [
  'Aadhaar',
  'PAN',
  'Bank Account',
  'PF/UAN',
  'NPS',
  'Demat/Trading',
  'Other',
];

/** People who can have a Details record. Unlike `MEMBERS` (which drives
 * net-worth calculations and is locked to the 4 tracked investment
 * members), this is only a UI convenience list of quick-pick names for the
 * Details vault — `DetailRecord.member` is a free-text string so any other
 * person (e.g. a child with no investment entries) can also be recorded. */
export const DETAIL_PEOPLE: string[] = ['Amit', 'Rashmi', 'Ajit', 'Suvarna', 'Viaan', 'Yuvaan'];

export interface DetailRecord {
  id: string;
  /** Free-text person name — NOT restricted to `Member`/`MEMBERS`. See
   * `DETAIL_PEOPLE` for the preset quick-pick list offered in the UI. */
  member: string;
  category: DetailCategory;
  label: string; // e.g. "HDFC Savings Account", "Zerodha Client ID"
  value: string; // the primary sensitive value, e.g. account number / UAN / client ID
  ifsc?: string; // only relevant for Bank Account
  branch?: string; // only relevant for Bank Account
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

/** Money owed TO the family that's expected to be collected — separate
 * from investment `Entry` records and never counted in net worth/insights
 * (kept intentionally simple: just enough to remind someone to collect
 * it). Deleting the record (via the "Received" button) IS how it's marked
 * collected — there's no separate status field. */
export interface UdharEntry {
  id: string;
  name: string;
  amount: number;
  dueDate?: string; // ISO date, optional
  notes?: string;
  createdAt: string;
}

export interface PortfolioData {
  entries: Entry[];
  /** Legacy auto-generated daily snapshots. Frozen historical artifact as
   * of the manual snapshot feature — no longer written to, kept only for
   * backward compatibility with any existing data. */
  snapshots: Snapshot[];
  /** User-triggered, numbered, timestamped snapshots. Replaces the old
   * automatic daily-snapshot mechanism going forward. */
  manualSnapshots: ManualSnapshot[];
  /** Always increments, even across deletions, so snapshot numbers are
   * never reused. Starts at 1. */
  nextSnapshotSeq: number;
  /** Person-wise sensitive reference info (Aadhaar, PAN, bank details, UAN,
   * PRAN, demat IDs, etc). Purely informational — never included in net
   * worth or any financial totals/insights computation. Covers any person
   * (see `DetailRecord.member`), not just the 4 tracked investment members. */
  importantDetails: DetailRecord[];
  /** Portfolio-wide settings. Optional/may be entirely absent on older data
   * files — always guard with `data.settings || {}` rather than assuming
   * it's present (the manualSnapshots feature learned this lesson the hard
   * way; don't repeat that mistake here). */
  settings?: {
    /** ₹ per gram. When updated, every Gold entry that has `weightGrams`
     * set gets its `currentValue` recomputed automatically. */
    goldPricePerGram?: number;
    goldPriceUpdatedAt?: string;
  };
  /** Udhar (money to collect) records. Optional/may be absent on older data
   * files — always guard with `data.udhar || []`. */
  udhar?: UdharEntry[];
}

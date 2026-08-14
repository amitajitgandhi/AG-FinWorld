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
}

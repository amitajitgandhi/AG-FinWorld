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
}

export interface Snapshot {
  date: string; // YYYY-MM-DD
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  byMember: Record<Member, number>;
  byCategory: Record<string, number>;
}

export interface PortfolioData {
  entries: Entry[];
  snapshots: Snapshot[];
}

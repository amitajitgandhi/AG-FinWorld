import { Category } from './types';

export interface CategoryStyleEntry {
  /** Single distinct emoji representing the category. */
  icon: string;
  /** Tailwind color family name (for reference/debugging). */
  color: string;
  /** Light background class, e.g. "bg-blue-50". */
  bg: string;
  /** Matching readable-on-bg text class, e.g. "text-blue-700". */
  text: string;
  /** Hex value of the same color family, for chart fills (e.g. Recharts). */
  hex: string;
}

/**
 * Single shared source of truth for category visuals — icon + color pairing
 * — used across the dashboard, member pages, insights charts, and the
 * add/edit entry forms so the same category always looks the same
 * everywhere in the app.
 */
export const CATEGORY_STYLE: Record<Category, CategoryStyleEntry> = {
  'Bank Account': { icon: '🏦', color: 'blue', bg: 'bg-blue-50', text: 'text-blue-700', hex: '#3b82f6' },
  'Fixed Deposit': { icon: '💰', color: 'amber', bg: 'bg-amber-50', text: 'text-amber-700', hex: '#f59e0b' },
  Bond: { icon: '📜', color: 'purple', bg: 'bg-purple-50', text: 'text-purple-700', hex: '#a855f7' },
  'Mutual Fund': { icon: '📈', color: 'green', bg: 'bg-green-50', text: 'text-green-700', hex: '#22c55e' },
  Gold: { icon: '🪙', color: 'yellow', bg: 'bg-yellow-50', text: 'text-yellow-700', hex: '#eab308' },
  Stocks: { icon: '📊', color: 'indigo', bg: 'bg-indigo-50', text: 'text-indigo-700', hex: '#6366f1' },
  'PPF/EPF': { icon: '🛡️', color: 'teal', bg: 'bg-teal-50', text: 'text-teal-700', hex: '#14b8a6' },
  'Real Estate': { icon: '🏠', color: 'orange', bg: 'bg-orange-50', text: 'text-orange-700', hex: '#f97316' },
  Other: { icon: '🗂️', color: 'gray', bg: 'bg-gray-50', text: 'text-gray-700', hex: '#6b7280' },
  'Home Loan': { icon: '🏡', color: 'red', bg: 'bg-red-50', text: 'text-red-700', hex: '#ef4444' },
  'Personal Loan': { icon: '💳', color: 'rose', bg: 'bg-rose-50', text: 'text-rose-700', hex: '#f43f5e' },
};

import { DetailCategory } from './types';

export interface DetailCategoryStyleEntry {
  /** Friendly section heading shown in the UI (raw stored value stays the
   * short DetailCategory string, e.g. "PF/UAN" -> "PF / UAN"). */
  label: string;
  /** Single distinct emoji representing the category. */
  icon: string;
  /** Light background class, e.g. "bg-blue-50". */
  bg: string;
  /** Matching readable-on-bg text class, e.g. "text-blue-700". */
  text: string;
}

/**
 * Single shared source of truth for Details-tab category visuals — friendly
 * label + icon + color pairing — used across the details list and
 * add/edit detail forms so the same category always looks the same
 * everywhere in the app. Mirrors the pattern established by
 * `CATEGORY_STYLE` for investment categories.
 */
export const DETAIL_CATEGORY_STYLE: Record<DetailCategory, DetailCategoryStyleEntry> = {
  Aadhaar: { label: 'Aadhaar Number', icon: '🆔', bg: 'bg-cyan-50', text: 'text-cyan-700' },
  PAN: { label: 'PAN Number', icon: '🪪', bg: 'bg-violet-50', text: 'text-violet-700' },
  'Bank Account': { label: 'Bank Account Number', icon: '🏦', bg: 'bg-blue-50', text: 'text-blue-700' },
  'PF/UAN': { label: 'PF / UAN', icon: '🧾', bg: 'bg-teal-50', text: 'text-teal-700' },
  NPS: { label: 'NPS', icon: '🏛️', bg: 'bg-amber-50', text: 'text-amber-700' },
  'Demat/Trading': { label: 'Demat / Trading', icon: '📊', bg: 'bg-indigo-50', text: 'text-indigo-700' },
  Other: { label: 'Other', icon: '🗂️', bg: 'bg-gray-50', text: 'text-gray-700' },
};

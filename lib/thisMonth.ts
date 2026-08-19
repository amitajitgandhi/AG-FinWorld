import { Member, PortfolioData } from './types';

// NOTE: deliberately does NOT import from './portfolio' — that module pulls
// in './github' (fs-based read/write), which is server-only and would break
// client bundles that import this file (e.g. the This Month page). The
// "active entries" filter below is duplicated from
// `portfolio.ts#getActiveEntries` (missing `status` is treated as active).
function getActiveEntriesLocal<T extends { status?: 'active' | 'closed' }>(entries: T[]): T[] {
  return entries.filter((e) => e.status !== 'closed');
}

export interface ThisMonthItem {
  entryId: string;
  member: Member;
  category: 'Fixed Deposit' | 'Bond';
  /** Entry name (for Bonds this is the bond's name; the coupon itself has
   * no separate name). */
  name: string;
  /** maturityAmount for FDs, expectedAmount for bond coupons — omitted
   * entirely (rather than shown as 0/blank) when not available. */
  amount?: number;
  /** maturityDate for FDs, dueDate for bond coupons. ISO YYYY-MM-DD. */
  date: string;
  overdue: boolean;
}

export interface ThisMonthEvents {
  overdue: ThisMonthItem[];
  dueThisMonth: ThisMonthItem[];
  totalDueThisMonth: number;
  totalOverdue: number;
}

function todayISODate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Buckets active Fixed Deposit maturities and pending Bond coupons into:
 *  - overdue: date is strictly before today (still active/pending — i.e.
 *    not yet actioned in the app), regardless of which month it fell in.
 *  - dueThisMonth: date falls in the current calendar year+month and is
 *    today or later (anything already overdue is only counted once, in the
 *    overdue bucket, even if that date also happens to be this month).
 * Anything further out (future months) is excluded from both buckets.
 */
export function getThisMonthEvents(data: PortfolioData): ThisMonthEvents {
  const today = todayISODate();
  const currentYearMonth = today.slice(0, 7); // YYYY-MM
  const activeEntries = getActiveEntriesLocal(data.entries);

  const overdue: ThisMonthItem[] = [];
  const dueThisMonth: ThisMonthItem[] = [];

  function bucket(item: ThisMonthItem) {
    if (item.overdue) {
      overdue.push(item);
    } else if (item.date.slice(0, 7) === currentYearMonth) {
      dueThisMonth.push(item);
    }
  }

  for (const entry of activeEntries) {
    if (entry.category === 'Fixed Deposit' && entry.maturityDate) {
      bucket({
        entryId: entry.id,
        member: entry.member,
        category: 'Fixed Deposit',
        name: entry.name,
        amount: entry.maturityAmount,
        date: entry.maturityDate,
        overdue: entry.maturityDate < today,
      });
    }

    if (entry.category === 'Bond') {
      for (const coupon of entry.coupons || []) {
        if (coupon.status !== 'pending') continue;
        bucket({
          entryId: entry.id,
          member: entry.member,
          category: 'Bond',
          name: entry.name,
          amount: coupon.expectedAmount,
          date: coupon.dueDate,
          overdue: coupon.dueDate < today,
        });
      }
    }
  }

  overdue.sort((a, b) => a.date.localeCompare(b.date));
  dueThisMonth.sort((a, b) => a.date.localeCompare(b.date));

  const totalDueThisMonth = dueThisMonth.reduce((sum, i) => sum + (i.amount || 0), 0);
  const totalOverdue = overdue.reduce((sum, i) => sum + (i.amount || 0), 0);

  return { overdue, dueThisMonth, totalDueThisMonth, totalOverdue };
}

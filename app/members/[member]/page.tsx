'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiGet } from '@/lib/useClient';
import { formatINR, formatDate } from '@/lib/format';
import {
  PortfolioData,
  MEMBERS,
  Member,
  Entry,
  Category,
  ASSET_CATEGORIES,
  LIABILITY_CATEGORIES,
} from '@/lib/types';
import { CATEGORY_STYLE } from '@/lib/categoryStyle';
import Loading from '@/components/Loading';

/** Small "since last update" chip for entries with 2+ valueHistory points —
 * mirrors TrendChip's positive/negative color language (brand green vs red)
 * but as a compact inline pill rather than a full stat card. */
function historyChip(entry: Entry): { text: string; positive: boolean } | null {
  const history = entry.valueHistory;
  if (!history || history.length < 2) return null;
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const prev = sorted[sorted.length - 2];
  const last = sorted[sorted.length - 1];
  const changeAbs = last.currentValue - prev.currentValue;
  if (changeAbs === 0) return null;
  const changePct = prev.currentValue !== 0 ? (changeAbs / Math.abs(prev.currentValue)) * 100 : null;
  const positive = changeAbs >= 0;
  const pctText = changePct !== null ? `${Math.abs(changePct).toFixed(1)}%` : formatINR(Math.abs(changeAbs));
  return { text: `${positive ? '▲' : '▼'} ${pctText} since last update`, positive };
}

/** Sums all coupon payments actually received so far for a Bond entry. */
function totalReceivedForEntry(entry: Entry): number {
  return (entry.coupons || [])
    .filter((c) => c.status === 'received' && typeof c.receivedAmount === 'number')
    .reduce((sum, c) => sum + (c.receivedAmount || 0), 0);
}

/** Earliest still-pending coupon for a Bond entry, flagged as overdue if its
 * due date has already passed — an early warning for missed payments
 * (exactly the kind of thing that's easy to miss once you're tracking many
 * bonds at once). */
function nextCouponForEntry(
  entry: Entry
): { dueDate: string; expectedAmount?: number; overdue: boolean } | null {
  const pending = (entry.coupons || [])
    .filter((c) => c.status === 'pending')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (pending.length === 0) return null;
  const next = pending[0];
  const today = new Date().toISOString().slice(0, 10);
  return { dueDate: next.dueDate, expectedAmount: next.expectedAmount, overdue: next.dueDate < today };
}

const ALL_CATEGORIES: Category[] = [...ASSET_CATEGORIES, ...LIABILITY_CATEGORIES];

export default function MemberPage() {
  const params = useParams<{ member: string }>();
  const memberParam = params.member;
  const member = memberParam as Member | 'All';

  const [data, setData] = useState<PortfolioData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<Category | 'All'>('All');

  useEffect(() => {
    apiGet<{ data: PortfolioData }>('/api/data')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, []);

  const grouped = useMemo(() => {
    if (!data) return null;
    // Active entries only — closed/matured entries are shown separately
    // below in the "Matured / Closed" card.
    const memberEntries = data.entries.filter(
      (e) =>
        (member === 'All' || e.member === member) &&
        e.status !== 'closed' &&
        (categoryFilter === 'All' || e.category === categoryFilter)
    );
    const groups: Record<string, Entry[]> = {};
    for (const e of memberEntries) {
      groups[e.category] = groups[e.category] || [];
      groups[e.category].push(e);
    }
    return groups;
  }, [data, member, categoryFilter]);

  const closedEntries = useMemo(() => {
    if (!data) return [];
    return data.entries.filter(
      (e) =>
        (member === 'All' || e.member === member) &&
        e.status === 'closed' &&
        (categoryFilter === 'All' || e.category === categoryFilter)
    );
  }, [data, member, categoryFilter]);

  if (member !== 'All' && !MEMBERS.includes(member)) {
    return <p className="py-10 text-center text-red-600">Unknown member</p>;
  }
  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!data || !grouped) return <Loading />;

  const memberEntries = data.entries.filter(
    (e) =>
      (member === 'All' || e.member === member) &&
      e.status !== 'closed' &&
      (categoryFilter === 'All' || e.category === categoryFilter)
  );
  const assets = memberEntries.filter((e) => e.type === 'asset').reduce((s, e) => s + e.currentValue, 0);
  const liabilities = memberEntries
    .filter((e) => e.type === 'liability')
    .reduce((s, e) => s + e.currentValue, 0);

  return (
    <div className="space-y-4 pb-4">
      <h1 className="text-lg font-bold">Details</h1>

      <div className="flex gap-2 overflow-x-auto">
        {(['All', ...MEMBERS] as const).map((m) => (
          <Link
            key={m}
            href={`/members/${m}`}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${
              m === member ? 'bg-brand-700 text-white' : 'bg-gray-100 text-gray-600'
            }`}
          >
            {m}
          </Link>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor="categoryFilter" className="text-xs font-medium text-gray-500">
          Asset type
        </label>
        <select
          id="categoryFilter"
          className="input flex-1 py-1.5 text-sm"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as Category | 'All')}
        >
          <option value="All">All categories</option>
          {ALL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <section className="card">
        <p className="text-sm text-gray-500">
          {member === 'All' ? 'Family' : `${member}'s`} Net Worth
        </p>
        <p className="text-2xl font-bold">{formatINR(assets - liabilities)}</p>
        <div className="mt-2 flex gap-4 text-sm">
          <span className="text-brand-700">Assets: {formatINR(assets)}</span>
          <span className="text-red-600">Liabilities: {formatINR(liabilities)}</span>
        </div>
      </section>

      {Object.entries(grouped).length === 0 && (
        <p className="py-10 text-center text-gray-400">No entries match these filters.</p>
      )}

      {Object.entries(grouped).map(([category, entries]) => {
        const categoryStyle = CATEGORY_STYLE[category as Category];
        return (
          <section key={category}>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-600">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${categoryStyle.bg}`}
              >
                {categoryStyle.icon}
              </span>
              {category} · {formatINR(entries.reduce((s, e) => s + e.currentValue, 0))}
            </h2>
            <div className="space-y-2">
              {entries.map((entry) => {
                const style = CATEGORY_STYLE[entry.category];
                const chip = historyChip(entry);

                // Bond entries get a compact 4-column stat grid instead of a
                // tall right-aligned stack, so cards stay short even with
                // invested/received/next-coupon/maturity all shown at once.
                // Fixed Deposit and every other category's layout below is
                // unchanged.
                if (entry.category === 'Bond') {
                  const next = nextCouponForEntry(entry);
                  return (
                    <Link
                      key={entry.id}
                      href={`/entries/${entry.id}/edit`}
                      className="card flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base ${style.bg}`}
                          >
                            {style.icon}
                          </span>
                          <div>
                            <p className="font-medium">
                              {entry.name}
                              {member === 'All' && (
                                <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                                  {entry.member}
                                </span>
                              )}
                            </p>
                            {entry.institution && <p className="text-xs text-gray-400">{entry.institution}</p>}
                            <p className="text-xs text-gray-400">Updated {formatDate(entry.updatedAt)}</p>
                          </div>
                        </div>
                        <span className="shrink-0 text-gray-300">›</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pl-12 sm:grid-cols-4">
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-gray-400">Invested</p>
                          <p className="text-sm font-semibold text-gray-900">
                            {formatINR(entry.investedValue ?? entry.currentValue)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-gray-400">Received</p>
                          <p className="text-sm font-semibold text-brand-700">
                            {formatINR(totalReceivedForEntry(entry))}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-gray-400">Next coupon</p>
                          {next ? (
                            <p
                              className={`text-sm font-semibold ${
                                next.overdue ? 'text-red-600' : 'text-gray-900'
                              }`}
                            >
                              {next.overdue ? '⚠ ' : ''}
                              {formatDate(next.dueDate)}
                              {next.expectedAmount !== undefined ? ` · ${formatINR(next.expectedAmount)}` : ''}
                            </p>
                          ) : (
                            <p className="text-sm text-gray-400">—</p>
                          )}
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-gray-400">Maturity</p>
                          <p className="text-sm font-semibold text-gray-900">
                            {entry.maturityDate ? formatDate(entry.maturityDate) : '—'}
                          </p>
                        </div>
                      </div>

                      {chip && (
                        <p
                          className={`ml-12 inline-block w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            chip.positive ? 'bg-brand-50 text-brand-700' : 'bg-red-50 text-red-600'
                          }`}
                        >
                          {chip.text}
                        </p>
                      )}
                    </Link>
                  );
                }

                if (entry.category === 'Fixed Deposit') {
                  return (
                    <Link
                      key={entry.id}
                      href={`/entries/${entry.id}/edit`}
                      className="card flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base ${style.bg}`}
                          >
                            {style.icon}
                          </span>
                          <div>
                            <p className="font-medium">
                              {entry.name}
                              {member === 'All' && (
                                <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                                  {entry.member}
                                </span>
                              )}
                            </p>
                            {entry.institution && <p className="text-xs text-gray-400">{entry.institution}</p>}
                            <p className="text-xs text-gray-400">Updated {formatDate(entry.updatedAt)}</p>
                          </div>
                        </div>
                        <span className="shrink-0 text-gray-300">›</span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pl-12">
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-gray-400">Invested</p>
                          <p className="text-sm font-semibold text-gray-900">
                            {formatINR(entry.investedValue ?? entry.currentValue)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-gray-400">Maturity Amt</p>
                          <p className="text-sm font-semibold text-brand-700">
                            {entry.maturityAmount !== undefined ? formatINR(entry.maturityAmount) : '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-gray-400">Maturity</p>
                          <p className="text-sm font-semibold text-gray-900">
                            {entry.maturityDate ? formatDate(entry.maturityDate) : '—'}
                          </p>
                        </div>
                      </div>

                      {chip && (
                        <p
                          className={`ml-12 inline-block w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            chip.positive ? 'bg-brand-50 text-brand-700' : 'bg-red-50 text-red-600'
                          }`}
                        >
                          {chip.text}
                        </p>
                      )}
                    </Link>
                  );
                }

                return (
                  <Link
                    key={entry.id}
                    href={`/entries/${entry.id}/edit`}
                    className="card flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base ${style.bg}`}
                      >
                        {style.icon}
                      </span>
                      <div>
                        <p className="font-medium">
                          {entry.name}
                          {member === 'All' && (
                            <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                              {entry.member}
                            </span>
                          )}
                        </p>
                        {entry.institution && <p className="text-xs text-gray-400">{entry.institution}</p>}
                        <p className="text-xs text-gray-400">Updated {formatDate(entry.updatedAt)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p
                        className={`font-semibold ${
                          entry.type === 'liability' ? 'text-red-600' : 'text-gray-900'
                        }`}
                      >
                        {formatINR(entry.currentValue)}
                      </p>
                      {entry.investedValue !== undefined && (
                        <p className="text-xs text-gray-400">Invested {formatINR(entry.investedValue)}</p>
                      )}
                      {chip && (
                        <p
                          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            chip.positive ? 'bg-brand-50 text-brand-700' : 'bg-red-50 text-red-600'
                          }`}
                        >
                          {chip.text}
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}

      {closedEntries.length > 0 && (
        <section className="card">
          <button
            type="button"
            className="flex w-full items-center justify-between text-left"
            onClick={() => setShowClosed((v) => !v)}
          >
            <h2 className="text-sm font-semibold text-gray-600">
              Matured / Closed · {closedEntries.length}
            </h2>
            <span className="text-xs text-gray-400">{showClosed ? 'Hide' : 'Show'}</span>
          </button>

          {showClosed && (
            <div className="mt-3 space-y-2">
              {closedEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-lg border border-gray-100 p-2.5"
                >
                  <div>
                    <p className="font-medium">
                      {entry.name}
                      {member === 'All' && (
                        <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                          {entry.member}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-gray-400">
                      {entry.category} · Closed {formatDate(entry.closedDate || '')}
                    </p>
                  </div>
                  <div className="text-right">
                    {entry.xirr !== undefined && (
                      <p className="text-sm font-semibold text-brand-700">{entry.xirr.toFixed(2)}% XIRR</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGet } from '@/lib/useClient';
import { formatINR, formatDate } from '@/lib/format';
import { PortfolioData } from '@/lib/types';
import { getThisMonthEvents, ThisMonthItem } from '@/lib/thisMonth';
import { CATEGORY_STYLE } from '@/lib/categoryStyle';
import Loading from '@/components/Loading';

function ItemRow({ item, overdue }: { item: ThisMonthItem; overdue: boolean }) {
  const style = CATEGORY_STYLE[item.category];
  const label = item.category === 'Bond' ? 'Bond coupon' : 'Fixed Deposit';
  return (
    <Link
      href={`/entries/${item.entryId}/edit`}
      className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
        overdue ? 'border-red-100 bg-red-50' : 'border-gray-100 bg-white'
      }`}
    >
      <div className="flex items-center gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base ${style.bg}`}>
          {style.icon}
        </span>
        <div>
          <p className="font-medium">{item.name}</p>
          <p className="text-xs text-gray-400">
            {item.member} · {label}
          </p>
        </div>
      </div>
      <div className="text-right">
        {item.amount !== undefined && (
          <p className={`font-semibold ${overdue ? 'text-red-600' : 'text-gray-900'}`}>
            {formatINR(item.amount)}
          </p>
        )}
        <p className={`text-xs ${overdue ? 'font-semibold text-red-600' : 'text-gray-400'}`}>
          {overdue ? '⚠ Overdue since ' : ''}
          {formatDate(item.date)}
        </p>
      </div>
    </Link>
  );
}

export default function ThisMonthPage() {
  const [data, setData] = useState<PortfolioData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<{ data: PortfolioData }>('/api/data')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!data) return <Loading />;

  const { overdue, dueThisMonth, totalDueThisMonth, totalOverdue } = getThisMonthEvents(data);
  const nothingDue = overdue.length === 0 && dueThisMonth.length === 0;

  return (
    <div className="space-y-5 pb-4">
      <h1 className="text-lg font-bold">This Month</h1>

      {nothingDue ? (
        <section className="card text-center text-gray-500">
          <p className="text-2xl">🎉</p>
          <p className="mt-2 font-medium">Nothing due this month</p>
          <p className="text-sm text-gray-400">No FD maturities or bond coupons expected right now.</p>
        </section>
      ) : (
        <section className="card bg-gradient-to-br from-brand-600 to-brand-800 text-white">
          <p className="text-sm text-brand-100">Expected This Month</p>
          <p className="mt-1 text-3xl font-bold">{formatINR(totalDueThisMonth)}</p>
          <p className="mt-1 text-xs text-brand-100">
            {dueThisMonth.length} {dueThisMonth.length === 1 ? 'item' : 'items'} due
          </p>
        </section>
      )}

      {overdue.length > 0 && (
        <section className="rounded-2xl border border-red-200 bg-red-50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-red-700">⚠ Overdue</h2>
            <span className="text-xs font-semibold text-red-700">
              {formatINR(totalOverdue)} · {overdue.length} {overdue.length === 1 ? 'item' : 'items'}
            </span>
          </div>
          <div className="space-y-2">
            {overdue.map((item) => (
              <ItemRow key={`${item.entryId}-${item.date}`} item={item} overdue />
            ))}
          </div>
        </section>
      )}

      {dueThisMonth.length > 0 && (
        <section className="card">
          <h2 className="mb-2 text-sm font-semibold text-gray-600">Due This Month</h2>
          <div className="space-y-2">
            {dueThisMonth.map((item) => (
              <ItemRow key={`${item.entryId}-${item.date}`} item={item} overdue={false} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

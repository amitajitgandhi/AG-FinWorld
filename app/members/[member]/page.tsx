'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiGet } from '@/lib/useClient';
import { formatINR, formatDate } from '@/lib/format';
import { PortfolioData, MEMBERS, Member, Entry, Category } from '@/lib/types';
import { CATEGORY_STYLE } from '@/lib/categoryStyle';
import Loading from '@/components/Loading';

export default function MemberPage() {
  const params = useParams<{ member: string }>();
  const member = params.member as Member;

  const [data, setData] = useState<PortfolioData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);

  useEffect(() => {
    apiGet<{ data: PortfolioData }>('/api/data')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, []);

  const grouped = useMemo(() => {
    if (!data) return null;
    // Active entries only — closed/matured entries are shown separately
    // below in the "Matured / Closed" card.
    const memberEntries = data.entries.filter((e) => e.member === member && e.status !== 'closed');
    const groups: Record<string, Entry[]> = {};
    for (const e of memberEntries) {
      groups[e.category] = groups[e.category] || [];
      groups[e.category].push(e);
    }
    return groups;
  }, [data, member]);

  const closedEntries = useMemo(() => {
    if (!data) return [];
    return data.entries.filter((e) => e.member === member && e.status === 'closed');
  }, [data, member]);

  if (!MEMBERS.includes(member)) {
    return <p className="py-10 text-center text-red-600">Unknown member</p>;
  }
  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!data || !grouped) return <Loading />;

  const memberEntries = data.entries.filter((e) => e.member === member && e.status !== 'closed');
  const assets = memberEntries.filter((e) => e.type === 'asset').reduce((s, e) => s + e.currentValue, 0);
  const liabilities = memberEntries
    .filter((e) => e.type === 'liability')
    .reduce((s, e) => s + e.currentValue, 0);

  return (
    <div className="space-y-4 pb-4">
      <div className="flex gap-2 overflow-x-auto">
        {MEMBERS.map((m) => (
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

      <section className="card">
        <p className="text-sm text-gray-500">{member}&apos;s Net Worth</p>
        <p className="text-2xl font-bold">{formatINR(assets - liabilities)}</p>
        <div className="mt-2 flex gap-4 text-sm">
          <span className="text-brand-700">Assets: {formatINR(assets)}</span>
          <span className="text-red-600">Liabilities: {formatINR(liabilities)}</span>
        </div>
      </section>

      {Object.entries(grouped).length === 0 && (
        <p className="py-10 text-center text-gray-400">No entries yet. Tap Add to create one.</p>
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
                const isFdOrBond = entry.category === 'Fixed Deposit' || entry.category === 'Bond';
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
                        <p className="font-medium">{entry.name}</p>
                        {entry.institution && <p className="text-xs text-gray-400">{entry.institution}</p>}
                        <p className="text-xs text-gray-400">Updated {formatDate(entry.updatedAt)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      {isFdOrBond ? (
                        <>
                          <p className="text-xs text-gray-400">Invested</p>
                          <p className="font-semibold text-gray-900">
                            {formatINR(entry.investedValue ?? entry.currentValue)}
                          </p>
                          {entry.maturityAmount !== undefined && (
                            <>
                              <p className="mt-1 text-xs text-gray-400">Maturity</p>
                              <p className="text-sm font-semibold text-brand-700">
                                {formatINR(entry.maturityAmount)}
                              </p>
                            </>
                          )}
                          {entry.maturityDate && (
                            <p className="mt-1 text-xs text-gray-400">
                              on {formatDate(entry.maturityDate)}
                            </p>
                          )}
                        </>
                      ) : (
                        <>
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
                        </>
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
                    <p className="font-medium">{entry.name}</p>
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

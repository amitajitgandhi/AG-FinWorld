'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGet, apiSend } from '@/lib/useClient';
import { formatINR } from '@/lib/format';
import { Insights } from '@/lib/portfolio';
import { PortfolioData, MEMBERS, Member } from '@/lib/types';
import Loading from '@/components/Loading';
import TrendChip from '@/components/TrendChip';

const MEMBER_EMOJI: Record<Member, string> = {
  Amit: '🧑',
  Rashmi: '👩',
  Ajit: '👴',
  Suvarna: '👵',
};

export default function DashboardPage() {
  const [data, setData] = useState<PortfolioData | null>(null);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [snapshotMessage, setSnapshotMessage] = useState<string | null>(null);

  function refetch() {
    return apiGet<{ data: PortfolioData; insights: Insights }>('/api/data')
      .then((res) => {
        setData(res.data);
        setInsights(res.insights);
      })
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    refetch();
  }, []);

  async function handleTakeSnapshot() {
    setSnapshotBusy(true);
    setSnapshotMessage(null);
    try {
      await apiSend('/api/snapshots', 'POST');
      await refetch();
      setSnapshotMessage('Snapshot taken!');
      setTimeout(() => setSnapshotMessage(null), 3000);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSnapshotBusy(false);
    }
  }

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!data || !insights) return <Loading />;

  const memberEntryCounts = MEMBERS.reduce<Record<Member, number>>((acc, m) => {
    acc[m] = data.entries.filter((e) => e.member === m).length;
    return acc;
  }, { Amit: 0, Rashmi: 0, Ajit: 0, Suvarna: 0 });

  return (
    <div className="space-y-5 pb-4">
      <section className="card bg-gradient-to-br from-brand-600 to-brand-800 text-white">
        <p className="text-sm text-brand-100">Family Net Worth</p>
        <p className="mt-1 text-3xl font-bold">{formatINR(insights.netWorth)}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-brand-100">Assets</p>
            <p className="font-semibold">{formatINR(insights.totalAssets)}</p>
          </div>
          <div>
            <p className="text-brand-100">Liabilities</p>
            <p className="font-semibold">{formatINR(insights.totalLiabilities)}</p>
          </div>
        </div>
      </section>

      <section className="flex gap-3">
        {insights.comparisons.map((c) => (
          <TrendChip key={c.label} label={c.label} changeAbs={c.changeAbs} changePct={c.changePct} />
        ))}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-gray-600">Members</h2>
        <div className="grid grid-cols-2 gap-3">
          {MEMBERS.map((member) => (
            <Link key={member} href={`/members/${member}`} className="card flex flex-col gap-1">
              <span className="text-2xl">{MEMBER_EMOJI[member]}</span>
              <span className="font-semibold">{member}</span>
              <span
                className={`text-sm font-bold ${
                  insights.byMember[member] >= 0 ? 'text-brand-700' : 'text-red-600'
                }`}
              >
                {formatINR(insights.byMember[member])}
              </span>
              <span className="text-xs text-gray-400">{memberEntryCounts[member]} entries</span>
            </Link>
          ))}
        </div>
      </section>

      {insights.facts.length > 0 && (
        <section className="card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-gray-600">Highlights</h2>
            <button
              type="button"
              onClick={handleTakeSnapshot}
              disabled={snapshotBusy}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              📸 Take Snapshot
            </button>
          </div>
          {snapshotMessage && <p className="mt-2 text-xs font-medium text-brand-700">{snapshotMessage}</p>}
          <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
            {insights.facts.slice(0, 4).map((fact, i) => (
              <li key={i} className="flex gap-2">
                <span>•</span>
                <span>{fact}</span>
              </li>
            ))}
          </ul>
          <Link href="/insights" className="mt-3 inline-block text-sm font-semibold text-brand-700">
            See all insights →
          </Link>
        </section>
      )}
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { apiGet } from '@/lib/useClient';
import { formatINR, formatPct, formatDate } from '@/lib/format';
import { Insights } from '@/lib/portfolio';
import { Category, PortfolioData } from '@/lib/types';
import { CATEGORY_STYLE } from '@/lib/categoryStyle';
import Loading from '@/components/Loading';

// Fallback palette, only used if a category is somehow missing from
// CATEGORY_STYLE (shouldn't happen — every Category has an entry there).
const FALLBACK_COLORS = [
  '#128c69',
  '#41c99b',
  '#f59e0b',
  '#3b82f6',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#6b7280',
];

export default function InsightsPage() {
  const [insights, setInsights] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<{ data: PortfolioData; insights: Insights }>('/api/data')
      .then((res) => setInsights(res.insights))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!insights) return <Loading />;

  const trendData = insights.snapshots.map((s) => ({
    date: formatDate(s.date),
    netWorth: s.netWorth,
  }));

  const memberBarData = insights.byMemberBreakdown.map((m) => ({
    member: m.member,
    netWorth: m.netWorth,
  }));

  return (
    <div className="space-y-6 pb-8">
      <h1 className="text-lg font-bold">Insights</h1>

      <section className="card">
        <h2 className="mb-2 text-sm font-semibold text-gray-600">Net Worth Trend</h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `₹${(v / 100000).toFixed(0)}L`}
                width={50}
              />
              <Tooltip formatter={(v: number) => formatINR(v)} />
              <Line type="monotone" dataKey="netWorth" stroke="#128c69" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card">
        <h2 className="mb-2 text-sm font-semibold text-gray-600">Asset Allocation by Category</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={insights.byCategoryAssets}
                dataKey="value"
                nameKey="category"
                cx="50%"
                cy="50%"
                outerRadius={90}
                label={({ category, pct }) => `${category} ${pct.toFixed(0)}%`}
                labelLine={false}
              >
                {insights.byCategoryAssets.map((c, i) => (
                  <Cell
                    key={i}
                    fill={CATEGORY_STYLE[c.category as Category]?.hex || FALLBACK_COLORS[i % FALLBACK_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip formatter={(v: number) => formatINR(v)} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {insights.byCategoryAssets.map((c) => {
            const style = CATEGORY_STYLE[c.category as Category];
            return (
              <span
                key={c.category}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${style?.bg} ${style?.text}`}
              >
                <span>{style?.icon}</span>
                {c.category}
              </span>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h2 className="mb-2 text-sm font-semibold text-gray-600">Net Worth by Member</h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={memberBarData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="member" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `₹${(v / 100000).toFixed(0)}L`}
                width={50}
              />
              <Tooltip formatter={(v: number) => formatINR(v)} />
              <Bar dataKey="netWorth" fill="#128c69" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card">
        <h2 className="mb-2 text-sm font-semibold text-gray-600">Top Movers Since Last Update</h2>
        {insights.topMovers.length === 0 ? (
          <p className="text-sm text-gray-400">No movement recorded yet.</p>
        ) : (
          <ul className="space-y-2">
            {insights.topMovers.map((m) => {
              const style = CATEGORY_STYLE[m.category as Category];
              return (
                <li key={m.id} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm ${style?.bg}`}
                    >
                      {style?.icon}
                    </span>
                    <div>
                      <p className="font-medium">{m.name}</p>
                      <p className="text-xs text-gray-400">
                        {m.member} · {m.category}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={m.changeAbs >= 0 ? 'font-semibold text-brand-700' : 'font-semibold text-red-600'}>
                      {m.changeAbs >= 0 ? '+' : ''}
                      {formatINR(m.changeAbs)}
                    </p>
                    <p className="text-xs text-gray-400">{formatPct(m.changePct)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <h2 className="mb-1 text-sm font-semibold text-gray-600">Debt-to-Asset Ratio</h2>
        <p className="text-2xl font-bold">
          {insights.debtToAssetRatio !== null ? `${(insights.debtToAssetRatio * 100).toFixed(1)}%` : '—'}
        </p>
        <p className="text-xs text-gray-400">Total liabilities ÷ total assets</p>
      </section>

      <section className="card">
        <h2 className="mb-2 text-sm font-semibold text-gray-600">Plain-Language Facts</h2>
        <ul className="space-y-1.5 text-sm text-gray-700">
          {insights.facts.length === 0 && <li className="text-gray-400">Not enough history yet.</li>}
          {insights.facts.map((fact, i) => (
            <li key={i} className="flex gap-2">
              <span>•</span>
              <span>{fact}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

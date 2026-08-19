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
import { apiGet, apiSend } from '@/lib/useClient';
import { formatINR, formatPct, formatDate } from '@/lib/format';
import { Insights } from '@/lib/portfolio';
import { Category, PortfolioData } from '@/lib/types';
import { CATEGORY_STYLE } from '@/lib/categoryStyle';
import { exportPortfolioPdf } from '@/lib/exportPdf';
import Loading from '@/components/Loading';

function formatDateTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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
  const [data, setData] = useState<PortfolioData | null>(null);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [snapshotMessage, setSnapshotMessage] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [goldPriceInput, setGoldPriceInput] = useState('');
  const [goldPriceBusy, setGoldPriceBusy] = useState(false);
  const [goldPriceMessage, setGoldPriceMessage] = useState<string | null>(null);
  // In-app confirmation modal for snapshot deletion — window.confirm() is
  // unreliable on some mobile browsers/installed PWAs (silently
  // suppressed rather than shown), so this is a real UI element that's
  // guaranteed to render instead of relying on the native dialog.
  const [confirmDeleteSeq, setConfirmDeleteSeq] = useState<number | null>(null);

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

  useEffect(() => {
    if (data?.settings?.goldPricePerGram !== undefined) {
      setGoldPriceInput(String(data.settings.goldPricePerGram));
    }
  }, [data?.settings?.goldPricePerGram]);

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

  async function handleExportPdf() {
    if (!data || !insights) return;
    setPdfBusy(true);
    try {
      exportPortfolioPdf(data, insights);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPdfBusy(false);
    }
  }

  function handleDownloadBackup() {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `ag-finworld-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleSaveGoldPrice() {
    const price = parseFloat(goldPriceInput);
    if (!price || Number.isNaN(price) || price <= 0) {
      setGoldPriceMessage('Enter a valid price');
      return;
    }
    setGoldPriceBusy(true);
    setGoldPriceMessage(null);
    try {
      await apiSend('/api/settings/gold-price', 'POST', { pricePerGram: price });
      await refetch();
      setGoldPriceMessage('Gold price updated — all Gold entries with a weight have been recalculated.');
      setTimeout(() => setGoldPriceMessage(null), 4000);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGoldPriceBusy(false);
    }
  }

  function handleDeleteSnapshot(seq: number) {
    setConfirmDeleteSeq(seq);
  }

  async function confirmDeleteSnapshot() {
    if (confirmDeleteSeq === null) return;
    const seq = confirmDeleteSeq;
    setConfirmDeleteSeq(null);
    setSnapshotBusy(true);
    try {
      await apiSend(`/api/snapshots/${seq}`, 'DELETE');
      await refetch();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSnapshotBusy(false);
    }
  }

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!insights || !data) return <Loading />;

  // Older data files (from before this feature existed) may not have this
  // field at all — fall back to an empty array instead of crashing.
  const manualSnapshots = [...(data.manualSnapshots || [])].sort((a, b) => b.seq - a.seq);
  const snapshotTrendData = [...(data.manualSnapshots || [])]
    .sort((a, b) => a.seq - b.seq)
    .map((s) => ({ label: `#${s.seq}`, netWorth: s.netWorth }));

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
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold">Insights</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            ⬇ Backup JSON
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={pdfBusy}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            {pdfBusy ? 'Exporting...' : '📄 Export PDF'}
          </button>
        </div>
      </div>

      <section className="card">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-gray-600">Snapshots</h2>
          <button
            type="button"
            onClick={handleTakeSnapshot}
            disabled={snapshotBusy}
            className="btn-primary px-3 py-1.5 text-xs"
          >
            📸 Take Snapshot
          </button>
        </div>
        {snapshotMessage && <p className="mt-2 text-xs font-medium text-brand-700">{snapshotMessage}</p>}

        {snapshotTrendData.length >= 2 && (
          <div className="mt-3 h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={snapshotTrendData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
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
        )}

        <ul className="mt-3 divide-y divide-gray-100">
          {manualSnapshots.length === 0 && (
            <li className="py-2 text-sm text-gray-400">No snapshots yet — take your first one above.</li>
          )}
          {manualSnapshots.map((s) => (
            <li key={s.seq} className="flex items-center justify-between py-2 text-sm">
              <div>
                <p className="font-medium">Snapshot #{s.seq}</p>
                <p className="text-xs text-gray-400">{formatDateTime(s.takenAt)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-brand-700">{formatINR(s.netWorth)}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteSnapshot(s.seq)}
                  disabled={snapshotBusy}
                  aria-label={`Delete Snapshot #${s.seq}`}
                  className="text-gray-400 hover:text-red-600"
                >
                  🗑️
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="text-sm font-semibold text-gray-600">Gold Price</h2>
        <p className="mt-1 text-xs text-gray-400">
          Set the current price per gram — every Gold entry with a weight will be revalued automatically.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-sm text-gray-500">₹</span>
          <input
            type="number"
            inputMode="decimal"
            className="input flex-1"
            placeholder="e.g. 7250"
            value={goldPriceInput}
            onChange={(e) => setGoldPriceInput(e.target.value)}
          />
          <span className="whitespace-nowrap text-xs text-gray-400">/ gram</span>
          <button
            type="button"
            onClick={handleSaveGoldPrice}
            disabled={goldPriceBusy}
            className="btn-primary px-3 py-1.5 text-xs"
          >
            {goldPriceBusy ? 'Saving...' : 'Save'}
          </button>
        </div>
        {goldPriceMessage && <p className="mt-2 text-xs font-medium text-brand-700">{goldPriceMessage}</p>}
        {data.settings?.goldPriceUpdatedAt && (
          <p className="mt-2 text-xs text-gray-400">
            Last updated {formatDateTime(data.settings.goldPriceUpdatedAt)}
          </p>
        )}
      </section>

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

      {confirmDeleteSeq !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-4 shadow-xl">
            <p className="font-semibold text-gray-900">Delete Snapshot #{confirmDeleteSeq}?</p>
            <p className="mt-1 text-sm text-gray-500">This cannot be undone.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-sm"
                onClick={() => setConfirmDeleteSeq(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white"
                onClick={confirmDeleteSnapshot}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

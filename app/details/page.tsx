'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiGet, apiSend } from '@/lib/useClient';
import { DetailRecord, Member, MEMBERS, PortfolioData } from '@/lib/types';
import Loading from '@/components/Loading';

const MEMBER_EMOJI: Record<Member, string> = {
  Amit: '🧑',
  Rashmi: '👩',
  Ajit: '👴',
  Suvarna: '👵',
};

/** Masks all but the last 4 characters of a sensitive value, e.g.
 * "1234567892382" -> "•••• •••• •••• 2382". Short values (<=4 chars) are
 * masked in full since there'd be nothing left to hide otherwise. */
function maskValue(value: string): string {
  if (value.length <= 4) return '•'.repeat(value.length);
  const last4 = value.slice(-4);
  const hiddenLength = value.length - 4;
  const groups = Math.max(1, Math.ceil(hiddenLength / 4));
  return `${Array(groups).fill('••••').join(' ')} ${last4}`;
}

function DetailCard({ detail, onDelete }: { detail: DetailRecord; onDelete: (id: string) => void }) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(detail.value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can fail (e.g. insecure context) — silently ignore,
      // the value is still visible via the Show toggle.
    }
  }

  return (
    <div className="rounded-lg border border-gray-100 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-gray-400">{detail.category}</p>
          <p className="font-medium">{detail.label}</p>
        </div>
        <div className="flex shrink-0 gap-2 text-xs font-semibold">
          <Link href={`/details/${detail.id}/edit`} className="text-gray-500">
            Edit
          </Link>
          <button type="button" className="text-red-600" onClick={() => onDelete(detail.id)}>
            Delete
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
        <span className="truncate font-mono text-sm text-gray-900">
          {revealed ? detail.value : maskValue(detail.value)}
        </span>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            className="text-xs font-semibold text-brand-700"
            onClick={() => setRevealed((v) => !v)}
          >
            {revealed ? '🙈 Hide' : '👁 Show'}
          </button>
          <button type="button" className="text-xs font-semibold text-brand-700" onClick={handleCopy}>
            {copied ? '✓ Copied' : '📋 Copy'}
          </button>
        </div>
      </div>

      {detail.category === 'Bank Account' && (detail.ifsc || detail.branch) && (
        <div className="mt-2 flex gap-4 text-xs text-gray-500">
          {detail.ifsc && (
            <span>
              IFSC: <span className="font-medium text-gray-700">{detail.ifsc}</span>
            </span>
          )}
          {detail.branch && (
            <span>
              Branch: <span className="font-medium text-gray-700">{detail.branch}</span>
            </span>
          )}
        </div>
      )}

      {detail.notes && <p className="mt-2 text-xs text-gray-400">{detail.notes}</p>}
    </div>
  );
}

export default function DetailsPage() {
  const [data, setData] = useState<PortfolioData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  function refetch() {
    return apiGet<{ data: PortfolioData }>('/api/data')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    refetch();
  }, []);

  const grouped = useMemo(() => {
    if (!data) return null;
    const groups: Record<Member, DetailRecord[]> = { Amit: [], Rashmi: [], Ajit: [], Suvarna: [] };
    for (const d of data.importantDetails || []) {
      groups[d.member] = groups[d.member] || [];
      groups[d.member].push(d);
    }
    return groups;
  }, [data]);

  async function handleDelete(id: string) {
    if (!confirm('Delete this detail? This cannot be undone.')) return;
    try {
      await apiSend(`/api/details/${id}`, 'DELETE');
      await refetch();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!data || !grouped) return <Loading />;

  const total = data.importantDetails?.length || 0;

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Details</h1>
        <Link href="/details/add" className="btn-primary px-3 py-1.5 text-sm">
          + Add Detail
        </Link>
      </div>
      <p className="text-xs text-gray-400">
        Reference vault for bank accounts, PF/UAN, NPS, demat/trading IDs, etc. Purely informational —
        never affects net worth.
      </p>

      {total === 0 && (
        <p className="py-10 text-center text-gray-400">No details yet. Tap + Add Detail to create one.</p>
      )}

      {MEMBERS.map((member) => {
        const items = grouped[member];
        if (items.length === 0) return null;
        const isCollapsed = collapsed[member];
        return (
          <section key={member} className="card">
            <button
              type="button"
              className="flex w-full items-center justify-between text-left"
              onClick={() => setCollapsed((c) => ({ ...c, [member]: !c[member] }))}
            >
              <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-600">
                <span className="text-lg">{MEMBER_EMOJI[member]}</span>
                {member} · {items.length}
              </h2>
              <span className="text-xs text-gray-400">{isCollapsed ? 'Show' : 'Hide'}</span>
            </button>

            {!isCollapsed && (
              <div className="mt-3 space-y-2">
                {items.map((detail) => (
                  <DetailCard key={detail.id} detail={detail} onDelete={handleDelete} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

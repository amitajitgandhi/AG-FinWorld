'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiGet, apiSend } from '@/lib/useClient';
import { DETAIL_CATEGORIES, DetailCategory, DetailRecord, PortfolioData } from '@/lib/types';
import { DETAIL_CATEGORY_STYLE } from '@/lib/detailStyle';
import Loading from '@/components/Loading';

/** Emoji shown next to a person's name. Falls back to a generic icon for
 * anyone not in this preset map (e.g. a newly added family member). */
const PERSON_EMOJI: Record<string, string> = {
  Amit: '🧑',
  Rashmi: '👩',
  Ajit: '👴',
  Suvarna: '👵',
  Viaan: '🧒',
  Yuvaan: '🧒',
};

function personEmoji(name: string): string {
  return PERSON_EMOJI[name] || '👤';
}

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

function matchesSearch(detail: DetailRecord, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  const haystack = [detail.label, detail.value, detail.member, detail.notes, detail.ifsc, detail.branch]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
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
          <p className="flex items-center gap-1.5 text-base font-semibold text-gray-900">
            <span>{personEmoji(detail.member)}</span> {detail.member}
          </p>
          <p className="text-xs text-gray-400">{detail.label}</p>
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
  const [search, setSearch] = useState('');
  const [personFilter, setPersonFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | DetailCategory>('All');

  function refetch() {
    return apiGet<{ data: PortfolioData }>('/api/data')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    refetch();
  }, []);

  const allDetails = data?.importantDetails || [];

  // Filter dropdown options are derived from ALL records (not the
  // search-narrowed subset) so they stay stable as the user types.
  const peopleOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const d of allDetails) seen.add(d.member);
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [allDetails]);

  const categoryOptions = useMemo(() => {
    const present = new Set(allDetails.map((d) => d.category));
    return DETAIL_CATEGORIES.filter((c) => present.has(c));
  }, [allDetails]);

  const filtered = useMemo(() => {
    return allDetails.filter(
      (d) =>
        (personFilter === 'All' || d.member === personFilter) &&
        (categoryFilter === 'All' || d.category === categoryFilter) &&
        matchesSearch(d, search)
    );
  }, [allDetails, personFilter, categoryFilter, search]);

  const groupedByCategory = useMemo(() => {
    const groups: Record<string, DetailRecord[]> = {};
    for (const d of filtered) {
      groups[d.category] = groups[d.category] || [];
      groups[d.category].push(d);
    }
    for (const cat of Object.keys(groups)) {
      groups[cat].sort((a, b) => a.member.localeCompare(b.member));
    }
    return groups;
  }, [filtered]);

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
  if (!data) return <Loading />;

  const total = allDetails.length;
  const filteredTotal = filtered.length;
  const hasActiveFilters = search.trim() !== '' || personFilter !== 'All' || categoryFilter !== 'All';

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Details</h1>
        <Link href="/details/add" className="btn-primary px-3 py-1.5 text-sm">
          + Add Detail
        </Link>
      </div>
      <p className="text-xs text-gray-400">
        Reference vault for Aadhaar, PAN, bank accounts, PF/UAN, NPS, demat/trading IDs, etc. Purely
        informational — never affects net worth.
      </p>

      {total > 0 && (
        <div className="card space-y-2">
          <input
            type="text"
            className="input"
            placeholder="Search by name, person, value, notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              className="input"
              value={personFilter}
              onChange={(e) => setPersonFilter(e.target.value)}
              aria-label="Filter by person"
            >
              <option value="All">All people</option>
              {peopleOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              className="input"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | DetailCategory)}
              aria-label="Filter by category"
            >
              <option value="All">All categories</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {DETAIL_CATEGORY_STYLE[c].label}
                </option>
              ))}
            </select>
          </div>
          {hasActiveFilters && (
            <p className="text-xs text-gray-400">
              Showing {filteredTotal} of {total}
            </p>
          )}
        </div>
      )}

      {total === 0 && (
        <p className="py-10 text-center text-gray-400">No details yet. Tap + Add Detail to create one.</p>
      )}

      {total > 0 && filteredTotal === 0 && (
        <p className="py-10 text-center text-gray-400">No details match your filters.</p>
      )}

      {DETAIL_CATEGORIES.map((cat) => {
        const items = groupedByCategory[cat];
        if (!items || items.length === 0) return null;
        const isCollapsed = collapsed[cat];
        const style = DETAIL_CATEGORY_STYLE[cat];
        return (
          <section key={cat} className="card">
            <button
              type="button"
              className="flex w-full items-center justify-between text-left"
              onClick={() => setCollapsed((c) => ({ ...c, [cat]: !c[cat] }))}
            >
              <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-600">
                <span className={`rounded-md px-1.5 py-0.5 text-lg ${style.bg}`}>{style.icon}</span>
                <span className={style.text}>{style.label}</span>
                <span className="text-gray-400">· {items.length}</span>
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

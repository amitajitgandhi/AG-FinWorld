'use client';

import { useEffect, useState } from 'react';
import { apiGet, apiSend } from '@/lib/useClient';
import { formatINR, formatDate } from '@/lib/format';
import { PortfolioData, UdharEntry } from '@/lib/types';
import Loading from '@/components/Loading';

function isOverdue(u: UdharEntry): boolean {
  if (!u.dueDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return u.dueDate < today;
}

export default function UdharPage() {
  const [data, setData] = useState<PortfolioData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setName('');
    setAmount('');
    setDueDate('');
    setNotes('');
    setFormError(null);
  }

  function startEdit(u: UdharEntry) {
    setEditingId(u.id);
    setName(u.name);
    setAmount(String(u.amount));
    setDueDate(u.dueDate || '');
    setNotes(u.notes || '');
    setFormError(null);
    setShowForm(true);
  }

  function refetch() {
    return apiGet<{ data: PortfolioData }>('/api/data')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    refetch();
  }, []);

  const udhar = [...(data?.udhar || [])].sort((a, b) => {
    // Entries with a due date come first (earliest due first), undated ones last.
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
  const total = udhar.reduce((s, u) => s + u.amount, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsedAmount = parseFloat(amount);
    if (!name.trim()) {
      setFormError('Name is required');
      return;
    }
    if (!parsedAmount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid amount');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        amount: parsedAmount,
        dueDate: dueDate || undefined,
        notes: notes.trim() || undefined,
      };
      if (editingId) {
        await apiSend(`/api/udhar/${editingId}`, 'PUT', payload);
      } else {
        await apiSend('/api/udhar', 'POST', payload);
      }
      await refetch();
      resetForm();
      setShowForm(false);
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReceived(id: string, entryName: string) {
    if (!confirm(`Mark "${entryName}" as received? This will remove it from the list.`)) return;
    setBusy(true);
    try {
      await apiSend(`/api/udhar/${id}`, 'DELETE');
      await refetch();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!data) return <Loading />;

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Udhar</h1>
        <button
          type="button"
          className="btn-primary px-3 py-1.5 text-sm"
          onClick={() => {
            if (showForm) {
              resetForm();
              setShowForm(false);
            } else {
              setShowForm(true);
            }
          }}
        >
          {showForm ? 'Cancel' : '+ Add'}
        </button>
      </div>
      <p className="text-xs text-gray-400">
        Money you&apos;ve lent out and expect to collect. Purely a reminder list — never affects net
        worth.
      </p>

      {showForm && (
        <form onSubmit={handleSubmit} className="card space-y-3">
          <p className="text-sm font-semibold text-gray-600">{editingId ? 'Edit Udhar' : 'New Udhar'}</p>
          <div>
            <label className="label" htmlFor="udhar-name">
              Name
            </label>
            <input
              id="udhar-name"
              type="text"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Who owes you"
            />
          </div>
          <div>
            <label className="label" htmlFor="udhar-amount">
              Amount
            </label>
            <input
              id="udhar-amount"
              type="number"
              inputMode="decimal"
              className="input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 25000"
            />
          </div>
          <div>
            <label className="label" htmlFor="udhar-due">
              Due date — optional
            </label>
            <input
              id="udhar-due"
              type="date"
              className="input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="udhar-notes">
              Notes — optional
            </label>
            <input
              id="udhar-notes"
              type="text"
              className="input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {formError && <p className="text-xs text-red-600">{formError}</p>}
          <button type="submit" className="btn-primary w-full py-2" disabled={busy}>
            {busy ? 'Saving...' : editingId ? 'Save changes' : 'Save'}
          </button>
        </form>
      )}

      {udhar.length > 0 && (
        <section className="card">
          <p className="text-sm text-gray-500">Total to collect</p>
          <p className="text-2xl font-bold text-brand-700">{formatINR(total)}</p>
        </section>
      )}

      {udhar.length === 0 && !showForm && (
        <p className="py-10 text-center text-gray-400">Nothing pending. Tap + Add to track a Udhar.</p>
      )}

      <div className="space-y-2">
        {udhar.map((u) => {
          const overdue = isOverdue(u);
          return (
            <div key={u.id} className="card flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{u.name}</p>
                {u.dueDate && (
                  <p className={`text-xs ${overdue ? 'font-semibold text-red-600' : 'text-gray-400'}`}>
                    {overdue ? '⚠ Overdue since ' : 'Due '}
                    {formatDate(u.dueDate)}
                  </p>
                )}
                {u.notes && <p className="mt-0.5 text-xs text-gray-400">{u.notes}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-semibold text-gray-900">{formatINR(u.amount)}</span>
                <button
                  type="button"
                  className="text-xs font-semibold text-gray-500"
                  disabled={busy}
                  onClick={() => startEdit(u)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2.5 py-1 text-xs"
                  disabled={busy}
                  onClick={() => handleReceived(u.id, u.name)}
                >
                  ✓ Received
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

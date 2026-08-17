'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DETAIL_CATEGORIES, DetailCategory, DetailRecord, Member, MEMBERS } from '@/lib/types';
import { apiSend } from '@/lib/useClient';

interface DetailFormProps {
  mode: 'add' | 'edit';
  initial?: DetailRecord;
}

export default function DetailForm({ mode, initial }: DetailFormProps) {
  const router = useRouter();
  const [member, setMember] = useState<Member>(initial?.member || 'Amit');
  const [category, setCategory] = useState<DetailCategory>(
    initial?.category || (DETAIL_CATEGORIES[0] as DetailCategory)
  );
  const [label, setLabel] = useState(initial?.label || '');
  const [value, setValue] = useState(initial?.value || '');
  const [ifsc, setIfsc] = useState(initial?.ifsc || '');
  const [branch, setBranch] = useState(initial?.branch || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBankAccount = category === 'Bank Account';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!label.trim()) {
      setError('Label is required');
      return;
    }
    if (!value.trim()) {
      setError('Value is required');
      return;
    }

    const payload = {
      member,
      category,
      label,
      value,
      ifsc: isBankAccount && ifsc ? ifsc : undefined,
      branch: isBankAccount && branch ? branch : undefined,
      notes: notes || undefined,
    };

    setSubmitting(true);
    try {
      if (mode === 'add') {
        await apiSend('/api/details', 'POST', payload);
      } else if (initial) {
        await apiSend(`/api/details/${initial.id}`, 'PUT', payload);
      }
      router.push('/details');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!initial) return;
    if (!confirm('Delete this detail? This cannot be undone.')) return;
    setSubmitting(true);
    try {
      await apiSend(`/api/details/${initial.id}`, 'DELETE');
      router.push('/details');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pb-8">
      <div>
        <label className="label">Member</label>
        <div className="grid grid-cols-4 gap-2">
          {MEMBERS.map((m) => (
            <button
              type="button"
              key={m}
              onClick={() => setMember(m)}
              className={`rounded-lg py-2 text-sm font-medium ${
                m === member ? 'bg-brand-700 text-white' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="label" htmlFor="category">
          Category
        </label>
        <select
          id="category"
          className="input"
          value={category}
          onChange={(e) => setCategory(e.target.value as DetailCategory)}
        >
          {DETAIL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="label">
          Label
        </label>
        <input
          id="label"
          className="input"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. HDFC Savings Account"
          required
        />
      </div>

      <div>
        <label className="label" htmlFor="value">
          Value
        </label>
        <input
          id="value"
          className="input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="e.g. account number / UAN / client ID"
          required
        />
      </div>

      {isBankAccount && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="ifsc">
              IFSC (optional)
            </label>
            <input
              id="ifsc"
              className="input"
              value={ifsc}
              onChange={(e) => setIfsc(e.target.value)}
              placeholder="e.g. HDFC0001234"
            />
          </div>
          <div>
            <label className="label" htmlFor="branch">
              Branch (optional)
            </label>
            <input
              id="branch"
              className="input"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="e.g. Kothrud"
            />
          </div>
        </div>
      )}

      <div>
        <label className="label" htmlFor="notes">
          Notes (optional)
        </label>
        <textarea
          id="notes"
          className="input"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button type="submit" disabled={submitting} className="btn-primary w-full">
        {submitting ? 'Saving...' : mode === 'add' ? 'Add Detail' : 'Save Changes'}
      </button>

      {mode === 'edit' && (
        <button type="button" onClick={handleDelete} disabled={submitting} className="btn-danger w-full">
          Delete Detail
        </button>
      )}
    </form>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ASSET_CATEGORIES,
  LIABILITY_CATEGORIES,
  Entry,
  EntryType,
  Member,
  MEMBERS,
  Category,
  PortfolioData,
} from '@/lib/types';
import { apiGet, apiSend } from '@/lib/useClient';
import { COMMON_BANK_INSTITUTIONS, PRIMARY_BANK_INSTITUTION } from '@/lib/constants';
import { CATEGORY_STYLE } from '@/lib/categoryStyle';
import { formatINR } from '@/lib/format';

interface EntryFormProps {
  mode: 'add' | 'edit';
  initial?: Entry;
}

export default function EntryForm({ mode, initial }: EntryFormProps) {
  const router = useRouter();
  const [member, setMember] = useState<Member>(initial?.member || 'Amit');
  const [type, setType] = useState<EntryType>(initial?.type || 'asset');
  const [category, setCategory] = useState<Category>(
    initial?.category || (ASSET_CATEGORIES[0] as Category)
  );
  const [name, setName] = useState(initial?.name || '');
  const [institution, setInstitution] = useState(
    initial?.institution || (!initial && category === 'Bank Account' ? PRIMARY_BANK_INSTITUTION : '')
  );
  const [currentValue, setCurrentValue] = useState(
    initial?.currentValue !== undefined ? String(initial.currentValue) : ''
  );
  const [investedValue, setInvestedValue] = useState(
    initial?.investedValue !== undefined ? String(initial.investedValue) : ''
  );
  const [interestRate, setInterestRate] = useState(
    initial?.interestRate !== undefined ? String(initial.interestRate) : ''
  );
  const [maturityDate, setMaturityDate] = useState(initial?.maturityDate || '');
  const [maturityAmount, setMaturityAmount] = useState(
    initial?.maturityAmount !== undefined ? String(initial.maturityAmount) : ''
  );
  const [investedDate, setInvestedDate] = useState(initial?.investedDate || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [weightGrams, setWeightGrams] = useState(
    initial?.weightGrams !== undefined ? String(initial.weightGrams) : ''
  );
  const [goldPricePerGram, setGoldPricePerGram] = useState<number | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = type === 'asset' ? ASSET_CATEGORIES : LIABILITY_CATEGORIES;
  const isFdOrBond = category === 'Fixed Deposit' || category === 'Bond';
  const isBankAccount = category === 'Bank Account';
  const isGold = category === 'Gold';
  // A Fixed Deposit's "current value" is just a bookkeeping mirror of the
  // invested/principal amount until it matures (the real payout is tracked
  // separately via Maturity Amount), so don't make the user re-type it.
  const isFixedDeposit = category === 'Fixed Deposit';
  // Only once a weight is actually entered do we take over Current Value —
  // Gold entries without a weight keep working exactly as before (manual
  // value), so existing holdings aren't forced to switch over.
  const isWeightedGold = isGold && weightGrams !== '';

  // Fetch the current global gold price (only needed to show a live
  // preview / context note) once, when Gold is relevant.
  useEffect(() => {
    if (!isGold) return;
    apiGet<{ data: PortfolioData }>('/api/data')
      .then((res) => setGoldPricePerGram(res.data.settings?.goldPricePerGram))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGold]);

  function handleTypeChange(next: EntryType) {
    setType(next);
    const list = next === 'asset' ? ASSET_CATEGORIES : LIABILITY_CATEGORIES;
    setCategory(list[0] as Category);
  }

  function handleCategoryChange(next: Category) {
    setCategory(next);
    // Default institution to the family's primary bank when creating a new
    // Bank Account entry (only if the user hasn't typed anything yet).
    if (!initial && next === 'Bank Account' && !institution) {
      setInstitution(PRIMARY_BANK_INSTITUTION);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    let parsedWeight: number | undefined;
    if (isGold && weightGrams !== '') {
      parsedWeight = parseFloat(weightGrams);
      if (Number.isNaN(parsedWeight)) {
        setError('Weight must be a number');
        return;
      }
    }

    let parsedCurrent: number;
    if (isWeightedGold) {
      // Server derives currentValue from weight * global gold price — send
      // a best-effort local estimate (or 0 if no price is set yet) as a
      // placeholder; it'll be overridden server-side once a price exists.
      parsedCurrent = goldPricePerGram !== undefined ? (parsedWeight || 0) * goldPricePerGram : 0;
    } else if (isFixedDeposit && currentValue === '') {
      // Default to the invested/principal value when left blank.
      const fallback = parseFloat(investedValue);
      if (Number.isNaN(fallback)) {
        setError('Enter an invested value (current value defaults to it for FDs)');
        return;
      }
      parsedCurrent = fallback;
    } else {
      parsedCurrent = parseFloat(currentValue);
      if (Number.isNaN(parsedCurrent)) {
        setError('Current value must be a number');
        return;
      }
    }

    const payload = {
      member,
      type,
      category,
      name,
      institution: institution || undefined,
      currentValue: parsedCurrent,
      investedValue: investedValue !== '' ? parseFloat(investedValue) : undefined,
      interestRate: interestRate !== '' ? parseFloat(interestRate) : undefined,
      maturityDate: maturityDate || undefined,
      maturityAmount: maturityAmount !== '' ? parseFloat(maturityAmount) : undefined,
      investedDate: investedDate || undefined,
      notes: notes || undefined,
      weightGrams: parsedWeight,
    };

    setSubmitting(true);
    try {
      if (mode === 'add') {
        await apiSend('/api/entries', 'POST', payload);
      } else if (initial) {
        await apiSend(`/api/entries/${initial.id}`, 'PUT', payload);
      }
      router.push(`/members/${member}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!initial) return;
    if (!confirm('Delete this entry? This cannot be undone.')) return;
    setSubmitting(true);
    try {
      await apiSend(`/api/entries/${initial.id}`, 'DELETE');
      router.push(`/members/${initial.member}`);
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
        <label className="label">Type</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleTypeChange('asset')}
            className={`rounded-lg py-2 text-sm font-medium ${
              type === 'asset' ? 'bg-brand-700 text-white' : 'bg-gray-100 text-gray-600'
            }`}
          >
            Asset
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('liability')}
            className={`rounded-lg py-2 text-sm font-medium ${
              type === 'liability' ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-600'
            }`}
          >
            Liability
          </button>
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
          onChange={(e) => handleCategoryChange(e.target.value as Category)}
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_STYLE[c].icon} {c}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="name">
          Name
        </label>
        <input
          id="name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. 3-Year FD"
          required
        />
      </div>

      <div>
        <label className="label" htmlFor="institution">
          Institution (optional)
        </label>
        <input
          id="institution"
          className="input"
          value={institution}
          onChange={(e) => setInstitution(e.target.value)}
          placeholder="e.g. HDFC Bank"
          list={isBankAccount ? 'bank-institutions' : undefined}
        />
        {isBankAccount && (
          <datalist id="bank-institutions">
            {COMMON_BANK_INSTITUTIONS.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        )}
      </div>

      {isGold && (
        <div>
          <label className="label" htmlFor="weightGrams">
            Weight (grams) — optional
          </label>
          <input
            id="weightGrams"
            className="input"
            type="number"
            inputMode="decimal"
            value={weightGrams}
            onChange={(e) => setWeightGrams(e.target.value)}
            placeholder="e.g. 50"
          />
          {weightGrams !== '' && (
            <p className="mt-1 text-xs text-gray-400">
              {goldPricePerGram !== undefined
                ? `Current value = ${formatINR(parseFloat(weightGrams) * goldPricePerGram || 0)} at today's price of ${formatINR(goldPricePerGram)}/g. Updates automatically whenever the gold price is changed on the Insights page.`
                : "No gold price set yet — set it on the Insights page so this entry's value can be calculated. It'll show as ₹0 until then."}
            </p>
          )}
          {weightGrams === '' && (
            <p className="mt-1 text-xs text-gray-400">
              Leave blank to keep entering Current Value manually instead.
            </p>
          )}
        </div>
      )}

      {!isFixedDeposit && !isWeightedGold && (
        <div>
          <label className="label" htmlFor="currentValue">
            Current Value (₹)
          </label>
          <input
            id="currentValue"
            className="input"
            type="number"
            inputMode="decimal"
            value={currentValue}
            onChange={(e) => setCurrentValue(e.target.value)}
            required
          />
        </div>
      )}

      <div>
        <label className="label" htmlFor="investedValue">
          {isFixedDeposit ? 'Invested / Principal Value (₹)' : 'Invested / Principal Value (optional)'}
        </label>
        <input
          id="investedValue"
          className="input"
          type="number"
          inputMode="decimal"
          value={investedValue}
          onChange={(e) => setInvestedValue(e.target.value)}
          required={isFixedDeposit}
        />
        {isFixedDeposit && (
          <p className="mt-1 text-xs text-gray-400">
            Current value is tracked as the same amount until this FD matures.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="interestRate">
            Interest Rate % (optional)
          </label>
          <input
            id="interestRate"
            className="input"
            type="number"
            inputMode="decimal"
            value={interestRate}
            onChange={(e) => setInterestRate(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="maturityDate">
            Maturity Date (optional)
          </label>
          <input
            id="maturityDate"
            className="input"
            type="date"
            value={maturityDate}
            onChange={(e) => setMaturityDate(e.target.value)}
          />
        </div>
      </div>

      {isFdOrBond && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="investedDate">
              Invested Date (optional)
            </label>
            <input
              id="investedDate"
              className="input"
              type="date"
              value={investedDate}
              onChange={(e) => setInvestedDate(e.target.value)}
            />
            <p className="mt-1 text-xs text-gray-400">
              When this FD/Bond was purchased — used for XIRR once it&apos;s closed.
            </p>
          </div>
          <div>
            <label className="label" htmlFor="maturityAmount">
              Maturity Amount (₹, optional)
            </label>
            <input
              id="maturityAmount"
              className="input"
              type="number"
              inputMode="decimal"
              value={maturityAmount}
              onChange={(e) => setMaturityAmount(e.target.value)}
            />
            <p className="mt-1 text-xs text-gray-400">Expected payout on the maturity date above.</p>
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
        {submitting ? 'Saving...' : mode === 'add' ? 'Add Entry' : 'Save Changes'}
      </button>

      {mode === 'edit' && (
        <button
          type="button"
          onClick={handleDelete}
          disabled={submitting}
          className="btn-danger w-full"
        >
          Delete Entry
        </button>
      )}
    </form>
  );
}

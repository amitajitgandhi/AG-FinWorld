'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { apiGet, apiSend } from '@/lib/useClient';
import { Coupon, Entry, PortfolioData } from '@/lib/types';
import { formatDate, formatINR, formatPct } from '@/lib/format';
import EntryForm from '@/components/EntryForm';
import Loading from '@/components/Loading';

function todayISODate(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateCouponId(): string {
  return `c_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export default function EditEntryPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Coupon UI state.
  const [couponBusy, setCouponBusy] = useState(false);
  const [receivingId, setReceivingId] = useState<string | null>(null);
  const [receivedDate, setReceivedDate] = useState(todayISODate());
  const [receivedAmount, setReceivedAmount] = useState('');
  const [showAddCoupon, setShowAddCoupon] = useState(false);
  const [newDueDate, setNewDueDate] = useState(todayISODate());
  const [newExpectedAmount, setNewExpectedAmount] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDueDate, setEditDueDate] = useState('');
  const [editExpectedAmount, setEditExpectedAmount] = useState('');
  const [editStatus, setEditStatus] = useState<'pending' | 'received'>('pending');
  const [editReceivedDate, setEditReceivedDate] = useState(todayISODate());
  const [editReceivedAmount, setEditReceivedAmount] = useState('');

  // Close & transfer UI state.
  const [showClose, setShowClose] = useState(false);
  const [finalAmount, setFinalAmount] = useState('');
  const [finalDate, setFinalDate] = useState(todayISODate());
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [closeResult, setCloseResult] = useState<string | null>(null);

  function load() {
    return apiGet<{ data: PortfolioData }>('/api/data').then((res) => {
      const found = res.data.entries.find((e) => e.id === params.id);
      if (!found) {
        setError('Entry not found');
      } else {
        setEntry(found);
        setFinalAmount(String(found.currentValue));
      }
    });
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function persistCoupons(coupons: Coupon[]) {
    if (!entry) return;
    setCouponBusy(true);
    try {
      const res = await apiSend<{ data: PortfolioData }>(`/api/entries/${entry.id}`, 'PUT', {
        coupons,
      });
      const updated = res.data.entries.find((e) => e.id === entry.id);
      if (updated) setEntry(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCouponBusy(false);
    }
  }

  async function handleAddCoupon() {
    if (!entry) return;
    const coupon: Coupon = {
      id: generateCouponId(),
      dueDate: newDueDate,
      expectedAmount: newExpectedAmount !== '' ? parseFloat(newExpectedAmount) : undefined,
      status: 'pending',
    };
    await persistCoupons([...(entry.coupons || []), coupon]);
    setShowAddCoupon(false);
    setNewDueDate(todayISODate());
    setNewExpectedAmount('');
  }

  function startMarkReceived(coupon: Coupon) {
    setReceivingId(coupon.id);
    setReceivedDate(todayISODate());
    setReceivedAmount(coupon.expectedAmount !== undefined ? String(coupon.expectedAmount) : '');
  }

  async function confirmMarkReceived() {
    if (!entry || !receivingId) return;
    const amount = receivedAmount !== '' ? parseFloat(receivedAmount) : undefined;
    const coupons = (entry.coupons || []).map((c) =>
      c.id === receivingId
        ? { ...c, status: 'received' as const, receivedDate, receivedAmount: amount }
        : c
    );
    await persistCoupons(coupons);
    setReceivingId(null);
  }

  function startEditCoupon(c: Coupon) {
    setReceivingId(null);
    setEditingId(c.id);
    setEditDueDate(c.dueDate);
    setEditExpectedAmount(c.expectedAmount !== undefined ? String(c.expectedAmount) : '');
    setEditStatus(c.status);
    setEditReceivedDate(c.receivedDate || todayISODate());
    setEditReceivedAmount(c.receivedAmount !== undefined ? String(c.receivedAmount) : '');
  }

  async function confirmEditCoupon() {
    if (!entry || !editingId) return;
    const coupons: Coupon[] = (entry.coupons || []).map((c) => {
      if (c.id !== editingId) return c;
      const base: Coupon = {
        ...c,
        dueDate: editDueDate,
        expectedAmount: editExpectedAmount !== '' ? parseFloat(editExpectedAmount) : undefined,
        status: editStatus,
      };
      if (editStatus === 'received') {
        base.receivedDate = editReceivedDate;
        base.receivedAmount = editReceivedAmount !== '' ? parseFloat(editReceivedAmount) : undefined;
      } else {
        delete base.receivedDate;
        delete base.receivedAmount;
      }
      return base;
    });
    await persistCoupons(coupons);
    setEditingId(null);
  }

  async function handleDeleteCoupon(id: string) {
    if (!entry) return;
    if (!confirm('Delete this coupon entry? This cannot be undone.')) return;
    const coupons = (entry.coupons || []).filter((c) => c.id !== id);
    await persistCoupons(coupons);
  }

  async function handleClose() {
    if (!entry) return;
    setCloseError(null);
    const amount = parseFloat(finalAmount);
    if (Number.isNaN(amount)) {
      setCloseError('Final amount must be a number');
      return;
    }
    if (!finalDate) {
      setCloseError('Final date is required');
      return;
    }
    setClosing(true);
    try {
      const res = await apiSend<{ data: PortfolioData }>(`/api/entries/${entry.id}/close`, 'POST', {
        finalAmount: amount,
        finalDate,
      });
      const closed = res.data.entries.find((e) => e.id === entry.id);
      const xirrMsg = closed?.xirr !== undefined ? ` XIRR: ${closed.xirr.toFixed(2)}%.` : '';
      setCloseResult(`Closed and transferred ${formatINR(amount)} to ${entry.member}'s bank account.${xirrMsg}`);
      setTimeout(() => {
        router.push(`/members/${entry.member}`);
        router.refresh();
      }, 1800);
    } catch (err) {
      setCloseError((err as Error).message);
    } finally {
      setClosing(false);
    }
  }

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!entry) return <Loading />;

  const isBond = entry.category === 'Bond';
  const canClose = entry.category === 'Fixed Deposit' || entry.category === 'Bond';
  const isClosed = entry.status === 'closed';
  const totalReceived = (entry.coupons || [])
    .filter((c) => c.status === 'received' && typeof c.receivedAmount === 'number')
    .reduce((sum, c) => sum + (c.receivedAmount || 0), 0);

  const history = [...(entry.valueHistory || [])].sort((a, b) => a.date.localeCompare(b.date));
  const firstPoint = history[0];
  const lastPoint = history[history.length - 1];
  const growthAbs = history.length >= 2 ? lastPoint.currentValue - firstPoint.currentValue : null;
  const growthPct =
    history.length >= 2 && firstPoint.currentValue !== 0
      ? ((lastPoint.currentValue - firstPoint.currentValue) / Math.abs(firstPoint.currentValue)) * 100
      : null;
  const chartData = history.map((p) => ({ date: formatDate(p.date), currentValue: p.currentValue }));

  return (
    <div className="space-y-6 pb-8">
      <h1 className="mb-4 text-lg font-bold">Edit Entry</h1>

      {history.length > 0 && (
        <section className="card">
          <h2 className="mb-2 text-sm font-semibold text-gray-600">History</h2>

          {history.length === 1 ? (
            <p className="text-sm text-gray-500">
              Tracking started {formatDate(firstPoint.date)} — edit this entry over time to build a trend.
            </p>
          ) : (
            <p className="text-sm">
              <span className={growthAbs !== null && growthAbs >= 0 ? 'font-semibold text-brand-700' : 'font-semibold text-red-600'}>
                {growthAbs !== null && growthAbs >= 0 ? '▲' : '▼'} {formatINR(Math.abs(growthAbs ?? 0))}
              </span>{' '}
              <span className="text-gray-500">
                ({formatPct(growthPct)}) since {formatDate(firstPoint.date)}
              </span>
            </p>
          )}

          {history.length >= 3 && (
            <div className="mt-3 h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v) => `₹${(v / 100000).toFixed(0)}L`}
                    width={40}
                  />
                  <Tooltip formatter={(v: number) => formatINR(v)} />
                  <Line type="monotone" dataKey="currentValue" stroke="#128c69" strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <ul className="mt-3 space-y-1.5 border-t border-gray-100 pt-2 text-sm">
            {history
              .slice()
              .reverse()
              .map((p) => (
                <li key={p.date} className="flex items-center justify-between">
                  <span className="text-gray-400">{formatDate(p.date)}</span>
                  <span className="text-right">
                    <span className="font-medium text-gray-900">{formatINR(p.currentValue)}</span>
                    {p.investedValue !== undefined && (
                      <span className="ml-2 text-xs text-gray-400">Invested {formatINR(p.investedValue)}</span>
                    )}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {canClose && !isClosed && (
        <section className="card">
          <p className="text-xs text-gray-400">Invested</p>
          <p className="text-lg font-semibold text-gray-900">
            {formatINR(entry.investedValue ?? entry.currentValue)}
          </p>
          {isBond ? (
            <>
              <p className="mt-2 text-xs text-gray-400">Received so far</p>
              <p className="text-lg font-semibold text-brand-700">{formatINR(totalReceived)}</p>
              {entry.maturityDate && (
                <p className="mt-1 text-xs text-gray-400">Maturity date: {formatDate(entry.maturityDate)}</p>
              )}
            </>
          ) : (
            <>
              {entry.maturityAmount !== undefined && (
                <>
                  <p className="mt-2 text-xs text-gray-400">Maturity</p>
                  <p className="text-lg font-semibold text-brand-700">{formatINR(entry.maturityAmount)}</p>
                </>
              )}
              {entry.maturityDate && (
                <p className="mt-1 text-xs text-gray-400">Maturity date: {formatDate(entry.maturityDate)}</p>
              )}
            </>
          )}
        </section>
      )}

      <EntryForm mode="edit" initial={entry} />

      {isBond && (
        <section className="card">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-600">Coupons</h2>
            <button
              type="button"
              className="text-sm font-semibold text-brand-700"
              onClick={() => setShowAddCoupon((v) => !v)}
            >
              + Add coupon
            </button>
          </div>

          {showAddCoupon && (
            <div className="mb-3 space-y-2 rounded-lg bg-gray-50 p-3">
              <div>
                <label className="label" htmlFor="newDueDate">
                  Due Date
                </label>
                <input
                  id="newDueDate"
                  className="input"
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="newExpectedAmount">
                  Expected Amount (optional)
                </label>
                <input
                  id="newExpectedAmount"
                  className="input"
                  type="number"
                  inputMode="decimal"
                  value={newExpectedAmount}
                  onChange={(e) => setNewExpectedAmount(e.target.value)}
                />
              </div>
              <button
                type="button"
                disabled={couponBusy}
                onClick={handleAddCoupon}
                className="btn-primary w-full"
              >
                {couponBusy ? 'Saving...' : 'Save Coupon'}
              </button>
            </div>
          )}

          {(entry.coupons || []).length === 0 ? (
            <p className="text-sm text-gray-400">No coupons recorded yet.</p>
          ) : (
            <ul className="space-y-2">
              {(entry.coupons || [])
                .slice()
                .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                .map((c) => {
                  const isOverdue = c.status === 'pending' && c.dueDate < todayISODate();
                  return (
                  <li key={c.id} className="rounded-lg border border-gray-100 p-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">{formatDate(c.dueDate)}</p>
                        {c.expectedAmount !== undefined && (
                          <p className="text-xs text-gray-400">Expected {formatINR(c.expectedAmount)}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            c.status === 'received'
                              ? 'bg-brand-100 text-brand-700'
                              : isOverdue
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {c.status === 'received' ? 'Received' : isOverdue ? '⚠ Overdue' : 'Pending'}
                        </span>
                        {c.status === 'received' && c.receivedAmount !== undefined && (
                          <p className="mt-1 text-xs text-gray-500">
                            {formatINR(c.receivedAmount)} on {formatDate(c.receivedDate || '')}
                          </p>
                        )}
                      </div>
                    </div>

                    {editingId !== c.id && (
                      <div className="mt-2 flex gap-3">
                        {c.status === 'pending' && receivingId !== c.id && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-brand-700"
                            onClick={() => startMarkReceived(c)}
                          >
                            Mark Received
                          </button>
                        )}
                        {receivingId !== c.id && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-gray-500"
                            onClick={() => startEditCoupon(c)}
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          className="text-xs font-semibold text-red-600"
                          onClick={() => handleDeleteCoupon(c.id)}
                        >
                          Delete
                        </button>
                      </div>
                    )}

                    {editingId === c.id && (
                      <div className="mt-2 space-y-2 rounded-lg bg-gray-50 p-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="label" htmlFor={`editDueDate-${c.id}`}>
                              Due Date
                            </label>
                            <input
                              id={`editDueDate-${c.id}`}
                              className="input"
                              type="date"
                              value={editDueDate}
                              onChange={(e) => setEditDueDate(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="label" htmlFor={`editExpectedAmount-${c.id}`}>
                              Expected Amount
                            </label>
                            <input
                              id={`editExpectedAmount-${c.id}`}
                              className="input"
                              type="number"
                              inputMode="decimal"
                              value={editExpectedAmount}
                              onChange={(e) => setEditExpectedAmount(e.target.value)}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="label" htmlFor={`editStatus-${c.id}`}>
                            Status
                          </label>
                          <select
                            id={`editStatus-${c.id}`}
                            className="input"
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value as 'pending' | 'received')}
                          >
                            <option value="pending">Pending</option>
                            <option value="received">Received</option>
                          </select>
                        </div>
                        {editStatus === 'received' && (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="label" htmlFor={`editReceivedDate-${c.id}`}>
                                Received Date
                              </label>
                              <input
                                id={`editReceivedDate-${c.id}`}
                                className="input"
                                type="date"
                                value={editReceivedDate}
                                onChange={(e) => setEditReceivedDate(e.target.value)}
                              />
                            </div>
                            <div>
                              <label className="label" htmlFor={`editReceivedAmount-${c.id}`}>
                                Received Amount
                              </label>
                              <input
                                id={`editReceivedAmount-${c.id}`}
                                className="input"
                                type="number"
                                inputMode="decimal"
                                value={editReceivedAmount}
                                onChange={(e) => setEditReceivedAmount(e.target.value)}
                              />
                            </div>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={couponBusy}
                            onClick={confirmEditCoupon}
                            className="btn-primary flex-1"
                          >
                            {couponBusy ? 'Saving...' : 'Save Changes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            disabled={couponBusy}
                            className="flex-1 rounded-lg bg-gray-100 py-2 text-sm font-medium text-gray-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {receivingId === c.id && (
                      <div className="mt-2 space-y-2 rounded-lg bg-gray-50 p-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="label" htmlFor={`receivedDate-${c.id}`}>
                              Received Date
                            </label>
                            <input
                              id={`receivedDate-${c.id}`}
                              className="input"
                              type="date"
                              value={receivedDate}
                              onChange={(e) => setReceivedDate(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="label" htmlFor={`receivedAmount-${c.id}`}>
                              Received Amount
                            </label>
                            <input
                              id={`receivedAmount-${c.id}`}
                              className="input"
                              type="number"
                              inputMode="decimal"
                              value={receivedAmount}
                              onChange={(e) => setReceivedAmount(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={couponBusy}
                            onClick={confirmMarkReceived}
                            className="btn-primary flex-1"
                          >
                            {couponBusy ? 'Saving...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReceivingId(null)}
                            className="flex-1 rounded-lg bg-gray-100 py-2 text-sm font-medium text-gray-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                  );
                })}
            </ul>
          )}

          <div className="mt-3 border-t border-gray-100 pt-2 text-sm">
            <span className="text-gray-500">Total received: </span>
            <span className="font-semibold">{formatINR(totalReceived)}</span>
          </div>
        </section>
      )}

      {canClose && !isClosed && (
        <section className="card">
          <h2 className="mb-2 text-sm font-semibold text-gray-600">Close & Transfer to Bank</h2>
          {!showClose ? (
            <button type="button" className="btn-danger w-full" onClick={() => setShowClose(true)}>
              Close & Transfer to Bank
            </button>
          ) : (
            <div className="space-y-2">
              <div>
                <label className="label" htmlFor="finalAmount">
                  Final Amount (₹)
                </label>
                <input
                  id="finalAmount"
                  className="input"
                  type="number"
                  inputMode="decimal"
                  value={finalAmount}
                  onChange={(e) => setFinalAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="finalDate">
                  Final Date
                </label>
                <input
                  id="finalDate"
                  className="input"
                  type="date"
                  value={finalDate}
                  onChange={(e) => setFinalDate(e.target.value)}
                />
              </div>
              {closeError && <p className="text-sm text-red-600">{closeError}</p>}
              {closeResult && <p className="text-sm text-brand-700">{closeResult}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={closing || !!closeResult}
                  onClick={handleClose}
                  className="btn-primary flex-1"
                >
                  {closing ? 'Closing...' : 'Confirm Close & Transfer'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowClose(false)}
                  disabled={closing}
                  className="flex-1 rounded-lg bg-gray-100 py-2 text-sm font-medium text-gray-600"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {isClosed && (
        <section className="card">
          <h2 className="mb-1 text-sm font-semibold text-gray-600">Closed</h2>
          <p className="text-sm text-gray-500">
            Closed on {formatDate(entry.closedDate || '')}
            {entry.xirr !== undefined ? ` · XIRR ${entry.xirr.toFixed(2)}%` : ''}
          </p>
        </section>
      )}
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Lock, Unlock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import type { CashShift } from '../types';

export function ShiftsPage() {
  const { currency, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [openingCash, setOpeningCash] = useState('0');
  const [actualCash, setActualCash] = useState('');
  const [note, setNote] = useState('');

  const { data: currentData } = useQuery({
    queryKey: ['current-shift', activeBranch?.id],
    queryFn: () => apiRequest<{ shift: CashShift | null }>('/shifts/current'),
  });

  const { data: listData } = useQuery({
    queryKey: ['shifts', activeBranch?.id],
    queryFn: () => apiRequest<{ shifts: CashShift[] }>('/shifts'),
  });

  const openMutation = useMutation({
    mutationFn: () =>
      apiRequest('/shifts/open', {
        method: 'POST',
        body: JSON.stringify({ opening_cash: Number(openingCash) || 0, note: note || null }),
      }),
    onSuccess: () => {
      notify('Cash register shift opened!', 'success');
      setNote('');
      void queryClient.invalidateQueries({ queryKey: ['current-shift'] });
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Failed to open shift.', 'error'),
  });

  const closeMutation = useMutation({
    mutationFn: (shiftId: number) =>
      apiRequest(`/shifts/${shiftId}/close`, {
        method: 'POST',
        body: JSON.stringify({ actual_cash: Number(actualCash) || 0, note: note || null }),
      }),
    onSuccess: () => {
      notify('Cash shift closed & reconciled!', 'success');
      setActualCash('');
      setNote('');
      void queryClient.invalidateQueries({ queryKey: ['current-shift'] });
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Failed to close shift.', 'error'),
  });

  const activeShift = currentData?.shift;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Cash Register & Shift Closing</h1>
        <p className="text-xs text-slate-500">Track opening drawer cash, live cash sales, refunds, and daily closing variance.</p>
      </div>

      {activeShift ? (
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Unlock className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900">Register Shift Open</div>
                <div className="text-xs text-slate-500">Opened by {activeShift.user?.name}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Expected Drawer Cash</div>
              <div className="font-mono text-2xl font-extrabold text-emerald-700">
                {formatMoney(activeShift.expected_cash, currency)}
              </div>
            </div>
          </div>

          <div className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">Opening Cash</div>
              <div className="mt-1 font-mono text-sm font-bold">{formatMoney(activeShift.opening_cash, currency)}</div>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3">
              <div className="text-[11px] text-emerald-700">+ Cash Sales</div>
              <div className="mt-1 font-mono text-sm font-bold text-emerald-800">{formatMoney(activeShift.cash_sales, currency)}</div>
            </div>
            <div className="rounded-xl bg-rose-50/70 p-3">
              <div className="text-[11px] text-rose-700">- Cash Refunds</div>
              <div className="mt-1 font-mono text-sm font-bold text-rose-800">{formatMoney(activeShift.cash_refunds, currency)}</div>
            </div>
            <div className="rounded-xl bg-amber-50/70 p-3">
              <div className="text-[11px] text-amber-800">- Cash Expenses</div>
              <div className="mt-1 font-mono text-sm font-bold text-amber-900">{formatMoney(activeShift.cash_expenses, currency)}</div>
            </div>
          </div>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              closeMutation.mutate(activeShift.id);
            }}
            className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4 text-xs"
          >
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Actual Counted Cash *</label>
              <input
                type="number"
                required
                min={0}
                step="any"
                value={actualCash}
                onChange={(e) => setActualCash(e.target.value)}
                placeholder={String(activeShift.expected_cash)}
                className="w-44 rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="mb-1 block font-semibold text-slate-700">Closing Note</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Shift handover note..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={closeMutation.isPending}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 font-bold text-white hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5" /> Close Shift & Reconcile
            </button>
          </form>
        </div>
      ) : (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            openMutation.mutate();
          }}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-amber-200 bg-white p-5 text-xs shadow-2xs"
        >
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Opening Drawer Cash *</label>
            <input
              type="number"
              required
              min={0}
              step="any"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              className="w-44 rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block font-semibold text-slate-700">Note (Optional)</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Morning shift opening..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={openMutation.isPending}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700"
          >
            <Clock className="h-4 w-4" /> Open Cash Shift
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-900">Shift History</div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-100 bg-slate-50 uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Staff</th>
              <th className="px-4 py-3 text-right">Opening</th>
              <th className="px-4 py-3 text-right">Cash Sales</th>
              <th className="px-4 py-3 text-right">Expected</th>
              <th className="px-4 py-3 text-right">Counted</th>
              <th className="px-4 py-3 text-right">Variance</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(listData?.shifts || []).map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 text-slate-600">{formatDate(s.opened_at)}</td>
                <td className="px-4 py-3 font-semibold">{s.user?.name || '—'}</td>
                <td className="px-4 py-3 text-right font-mono">{formatMoney(s.opening_cash, currency)}</td>
                <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatMoney(s.cash_sales, currency)}</td>
                <td className="px-4 py-3 text-right font-mono font-bold">{formatMoney(s.expected_cash, currency)}</td>
                <td className="px-4 py-3 text-right font-mono">{s.actual_cash !== null ? formatMoney(s.actual_cash, currency) : '—'}</td>
                <td className={`px-4 py-3 text-right font-mono font-bold ${(s.variance ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {s.variance !== null ? formatMoney(s.variance, currency) : '—'}
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${s.status === 'open' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}>
                    {s.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

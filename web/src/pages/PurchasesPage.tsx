import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { downloadCsv, formatDate, formatMoney } from '../lib/format';
import type { Purchase } from '../types';

export function PurchasesPage() {
  const { currency, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['purchases', activeBranch?.id, search],
    queryFn: () =>
      apiRequest<{
        purchases: Purchase[];
        summary: { total_purchase: number; total_paid: number; total_pending: number; total_units: number };
      }>('/purchases', { query: { search } }),
  });

  const voidMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/purchases/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Purchase voided.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['purchases'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const purchases = data?.purchases || [];
  const summary = data?.summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Purchase Reports</h1>
          <p className="text-xs text-slate-500">Supplier restocking bills, payables, and purchase estimates.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'megapos-purchases.csv',
              ['Date', 'Bill No', 'Supplier', 'Total', 'Paid', 'Pending', 'Status'],
              purchases.map((p) => [p.purchase_date, p.bill_no, p.supplier_name, p.grand_total, p.amount_paid, p.pending_amount, p.payment_status])
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Total Purchase</div>
            <div className="mt-1 text-lg font-bold">{formatMoney(summary.total_purchase, currency)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Total Paid</div>
            <div className="mt-1 text-lg font-bold text-emerald-700">{formatMoney(summary.total_paid, currency)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Pending Payable</div>
            <div className="mt-1 text-lg font-bold text-amber-700">{formatMoney(summary.total_pending, currency)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Units Purchased</div>
            <div className="mt-1 text-lg font-bold">{summary.total_units}</div>
          </div>
        </div>
      )}

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search supplier or bill #..."
        className="w-full max-w-sm rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
      />

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Bill #</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Pending</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">Loading...</td></tr>
            ) : purchases.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">No purchases recorded yet.</td></tr>
            ) : (
              purchases.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(p.purchase_date)}</td>
                  <td className="px-4 py-3 font-semibold">{p.bill_no}</td>
                  <td className="px-4 py-3">{p.supplier_name}</td>
                  <td className="px-4 py-3 text-right font-bold">{formatMoney(p.grand_total, currency)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-amber-700">
                    {p.pending_amount > 0 ? formatMoney(p.pending_amount, currency) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                      {p.payment_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Void purchase ${p.bill_no}?`)) voidMutation.mutate(p.id);
                      }}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

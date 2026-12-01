import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightCircle, Download, Eye, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { downloadCsv, formatDate, formatMoney } from '../lib/format';
import type { Sale } from '../types';

export function SalesPage() {
  const { currency, can, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [docType, setDocType] = useState<'all' | 'sale' | 'estimate' | 'booking'>('all');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['sales', activeBranch?.id, docType, search, from, to],
    queryFn: () =>
      apiRequest<{
        sales: Sale[];
        summary: {
          total_sales: number;
          total_paid: number;
          total_pending: number;
          total_units: number;
          total_profit: number | null;
        };
      }>('/sales', {
        query: {
          doc_type: docType === 'all' ? undefined : docType,
          search,
          from,
          to,
        },
      }),
  });

  const convertMutation = useMutation({
    mutationFn: (sale: Sale) =>
      apiRequest<{ sale: Sale }>(`/sales/${sale.id}/convert-estimate`, {
        method: 'POST',
        body: JSON.stringify({ amount_received: sale.grand_total, payment_method: sale.payment_method }),
      }),
    onSuccess: (res) => {
      notify(`Converted to Sale ${res.sale.bill_no}`, 'success');
      void queryClient.invalidateQueries({ queryKey: ['sales'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Conversion failed.', 'error'),
  });

  const voidMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/sales/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Sale voided and stock restored.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['sales'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Void failed.', 'error'),
  });

  const sales = data?.sales || [];
  const summary = data?.summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales, Estimates & Bookings</h1>
          <p className="text-xs text-slate-500">Filter invoices, convert quotations to sales, or print receipts.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'megapos-sales.csv',
              ['Date', 'Bill No', 'Type', 'Customer', 'Payment', 'Total', 'Pending', 'Status'],
              sales.map((s) => [s.sale_date, s.bill_no, s.doc_type, s.customer_name, s.payment_method, s.grand_total, s.pending_amount, s.payment_status])
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Total Amount</div>
            <div className="mt-1 text-lg font-bold text-slate-900">{formatMoney(summary.total_sales, currency)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Total Collected</div>
            <div className="mt-1 text-lg font-bold text-emerald-700">{formatMoney(summary.total_paid, currency)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Pending Udhaar</div>
            <div className="mt-1 text-lg font-bold text-rose-700">{formatMoney(summary.total_pending, currency)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{can('view_cost_price') ? 'Total Profit' : 'Total Units'}</div>
            <div className="mt-1 text-lg font-bold text-indigo-700">
              {can('view_cost_price') ? formatMoney(summary.total_profit, currency) : summary.total_units}
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
          {(['all', 'sale', 'estimate', 'booking'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setDocType(t)}
              className={`rounded-lg px-3 py-1.5 capitalize ${
                docType === t ? 'bg-indigo-600 text-white' : 'text-slate-600'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bill # or customer..."
            className="w-full text-sm focus:outline-none"
          />
        </div>

        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Bill #</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Mode</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Pending</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-500">Loading...</td>
              </tr>
            ) : sales.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-500">No records found.</td>
              </tr>
            ) : (
              sales.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(s.sale_date)}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {s.bill_no}
                    <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                      {s.doc_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{s.customer_name}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-600">{s.price_mode}</td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900">{formatMoney(s.grand_total, currency)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-rose-700">
                    {s.pending_amount > 0 ? formatMoney(s.pending_amount, currency) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        s.payment_status === 'paid'
                          ? 'bg-emerald-100 text-emerald-700'
                          : s.payment_status === 'partial'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {s.payment_status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Link
                        to={`/sales/${s.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="View / Print Receipt"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      {s.doc_type === 'estimate' && (
                        <button
                          type="button"
                          onClick={() => convertMutation.mutate(s)}
                          className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                          title="Convert Estimate to Sale"
                        >
                          <ArrowRightCircle className="h-4 w-4" />
                        </button>
                      )}
                      {can('void_sale') && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Void ${s.bill_no}? Stock will be restored.`)) {
                              voidMutation.mutate(s.id);
                            }
                          }}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Void Sale"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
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

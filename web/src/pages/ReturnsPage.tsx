import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RotateCcw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import type { Sale, SaleReturn } from '../types';

export function ReturnsPage() {
  const { currency, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [refundMethod, setRefundMethod] = useState<'cash' | 'bank_transfer' | 'khata_adjustment'>('cash');
  const [reason, setReason] = useState('');
  const [returnQtys, setReturnQtys] = useState<Record<number, number>>({});

  const { data: returnsData, isLoading } = useQuery({
    queryKey: ['returns', activeBranch?.id],
    queryFn: () => apiRequest<{ returns: SaleReturn[]; total_refund: number }>('/returns'),
  });

  const { data: salesData } = useQuery({
    queryKey: ['sales-for-return', activeBranch?.id],
    queryFn: () => apiRequest<{ sales: Sale[] }>('/sales', { query: { doc_type: 'sale' } }),
    enabled: modalOpen,
  });

  const selectedSale = (salesData?.sales || []).find((s) => String(s.id) === selectedSaleId);

  const mutation = useMutation({
    mutationFn: () => {
      const items = Object.entries(returnQtys)
        .filter(([, qty]) => qty > 0)
        .map(([saleItemId, qty]) => ({ sale_item_id: Number(saleItemId), qty }));
      return apiRequest(`/sales/${selectedSaleId}/return`, {
        method: 'POST',
        body: JSON.stringify({ refund_method: refundMethod, reason, items }),
      });
    },
    onSuccess: () => {
      notify('Return processed and stock restored!', 'success');
      setModalOpen(false);
      setSelectedSaleId('');
      setReturnQtys({});
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['returns'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Return failed.', 'error'),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const hasItems = Object.values(returnQtys).some((q) => q > 0);
    if (!selectedSaleId || !hasItems) {
      notify('Select an invoice and at least one item quantity to return.', 'error');
      return;
    }
    mutation.mutate();
  };

  const returns = returnsData?.returns || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Sales Returns & Credit Notes</h1>
          <p className="text-xs text-slate-500">
            Total Refunded: <span className="font-mono font-bold text-rose-700">{formatMoney(returnsData?.total_refund ?? 0, currency)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> Process Sale Return
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Return #</th>
              <th className="px-4 py-3">Original Bill</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3 text-right">Refund</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">Loading...</td></tr>
            ) : returns.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                  <RotateCcw className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                  No returns processed yet.
                </td>
              </tr>
            ) : (
              returns.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(r.return_date)}</td>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900">{r.return_no}</td>
                  <td className="px-4 py-3 font-mono text-xs text-indigo-600">{r.sale?.bill_no || '—'}</td>
                  <td className="px-4 py-3 text-xs">{r.customer?.name || 'Walk-in'}</td>
                  <td className="px-4 py-3 text-xs capitalize">{r.refund_method.replace('_', ' ')}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{r.reason || '—'}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-rose-700">{formatMoney(r.total_refund, currency)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Process Sale Return" maxWidth="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Select Invoice *</label>
            <select
              required
              value={selectedSaleId}
              onChange={(e) => {
                setSelectedSaleId(e.target.value);
                setReturnQtys({});
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Choose a completed sale...</option>
              {(salesData?.sales || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.bill_no} — {s.customer_name} ({formatMoney(s.grand_total, currency)})
                </option>
              ))}
            </select>
          </div>

          {selectedSale && (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {(selectedSale.items || []).map((item) => {
                const maxQty = Math.max(0, item.qty - (item.returned_qty || 0));
                return (
                  <div key={item.id} className="flex items-center justify-between gap-3 p-3">
                    <div>
                      <div className="font-semibold text-slate-900">{item.product_name}</div>
                      <div className="text-slate-500">
                        Sold: {item.qty} • Returnable: {maxQty} • Rate: {formatMoney(item.unit_price, currency)}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={maxQty}
                      step="any"
                      disabled={maxQty <= 0}
                      value={returnQtys[item.id!] ?? 0}
                      onChange={(e) =>
                        setReturnQtys((prev) => ({
                          ...prev,
                          [item.id!]: Math.min(maxQty, Math.max(0, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-right font-mono font-bold"
                    />
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Refund Method</label>
              <select
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value as 'cash' | 'bank_transfer' | 'khata_adjustment')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              >
                <option value="cash">Cash Refund</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="khata_adjustment">Adjust in Customer Khata</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Reason</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Damaged / Exchange / Customer return"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={mutation.isPending} className="btn-tactile rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700">
              {mutation.isPending ? 'Processing...' : 'Confirm Return'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

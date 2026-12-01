import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatMoney, todayIso } from '../lib/format';
import type { Party, Product } from '../types';

interface PurchaseLine {
  product: Product;
  qty: number;
  unitCost: number;
}

export function PurchaseCounterPage() {
  const { currency, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [docType, setDocType] = useState<'purchase' | 'estimate'>('purchase');
  const [supplierId, setSupplierId] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [purchaseDate, setPurchaseDate] = useState(todayIso());
  const [lines, setLines] = useState<PurchaseLine[]>([]);

  const { data: prodData } = useQuery({
    queryKey: ['products', activeBranch?.id],
    queryFn: () => apiRequest<{ products: Product[] }>('/products'),
  });
  const { data: suppData } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => apiRequest<{ parties: Party[] }>('/suppliers'),
  });

  const products = prodData?.products || [];
  const suppliers = suppData?.parties || [];

  const addProduct = (product: Product) => {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { product, qty: 1, unitCost: product.purchase_price ?? 0 }];
    });
  };

  const grandTotal = useMemo(
    () => lines.reduce((sum, l) => sum + l.qty * l.unitCost, 0),
    [lines]
  );

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest('/purchases', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      notify(docType === 'estimate' ? 'Purchase estimate saved!' : 'Stock restocked & purchase recorded!', 'success');
      setLines([]);
      setAmountPaid('');
      setSupplierId('');
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['purchases'] });
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Purchase failed.', 'error'),
  });

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.barcode || '').includes(search)
  );

  const handleSubmit = () => {
    if (lines.length === 0) return notify('Add products to restock.', 'info');
    const paidNum = amountPaid === '' ? grandTotal : Number(amountPaid) || 0;
    if (docType === 'purchase' && paidNum < grandTotal && !supplierId) {
      return notify('Please select a supplier for partial or credit purchases.', 'error');
    }

    mutation.mutate({
      doc_type: docType,
      supplier_id: supplierId ? Number(supplierId) : null,
      amount_paid: paidNum,
      payment_method: paymentMethod,
      purchase_date: purchaseDate,
      items: lines.map((l) => ({
        product_id: l.product.id,
        qty: l.qty,
        unit_cost: l.unitCost,
      })),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
            LIVE PURCHASE COUNTER
          </span>
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
            {(['purchase', 'estimate'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setDocType(t)}
                className={`rounded-lg px-3 py-1.5 capitalize ${
                  docType === t ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products to restock..."
              className="w-full text-sm focus:outline-none"
            />
          </div>

          <div className="grid max-h-[64vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
            {filtered.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addProduct(p)}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left hover:border-amber-400"
              >
                <div className="line-clamp-2 text-sm font-semibold text-slate-900">{p.name}</div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-bold text-amber-700">Cost: {formatMoney(p.purchase_price ?? 0, currency)}</span>
                  <span className="text-slate-500">Stock: {p.stock_qty}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
            <ShoppingBag className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900">Purchase Bill ({lines.length})</h2>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-4" style={{ maxHeight: '38vh' }}>
            {lines.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">Select items on the left to add stock.</div>
            ) : (
              lines.map((line, i) => (
                <div key={line.product.id} className="space-y-2 py-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{line.product.name}</span>
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-slate-400">Qty</label>
                      <input
                        type="number"
                        min={1}
                        value={line.qty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l, idx) => (idx === i ? { ...l, qty: Math.max(1, Number(e.target.value) || 1) } : l))
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 px-2 py-1"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Unit Cost</label>
                      <input
                        type="number"
                        min={0}
                        value={line.unitCost}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l, idx) => (idx === i ? { ...l, unitCost: Math.max(0, Number(e.target.value) || 0) } : l))
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 px-2 py-1"
                      />
                    </div>
                    <div className="flex flex-col justify-end text-right font-bold text-slate-900">
                      {formatMoney(line.qty * line.unitCost, currency)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 border-t border-slate-200 bg-slate-50/70 p-4 rounded-b-2xl">
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">Walk-in Supplier (Full Cash Only)</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">Amount Paid</span>
              <input
                type="number"
                placeholder={String(grandTotal)}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-32 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-right font-bold"
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-2">
              <span className="text-sm font-bold text-slate-900">Grand Total</span>
              <span className="text-xl font-extrabold text-amber-700">{formatMoney(grandTotal, currency)}</span>
            </div>

            <button
              type="button"
              disabled={mutation.isPending}
              onClick={handleSubmit}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 py-2.5 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{mutation.isPending ? 'Saving...' : 'Complete Purchase'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

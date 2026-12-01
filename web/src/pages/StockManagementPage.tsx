import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { downloadCsv, formatMoney } from '../lib/format';
import type { Product } from '../types';

export function StockManagementPage() {
  const { currency, can, activeBranch } = useAuth();
  const [status, setStatus] = useState('all');

  const { data: valData } = useQuery({
    queryKey: ['stock-valuation', activeBranch?.id],
    queryFn: () =>
      apiRequest<{
        summary: {
          purchase_value: number | null;
          sale_value: number;
          wholesale_value: number;
          expected_profit: number | null;
        };
      }>('/reports/stock-valuation'),
    enabled: can('view_reports'),
  });

  const { data: prodData, isLoading } = useQuery({
    queryKey: ['stock-products', activeBranch?.id, status],
    queryFn: () =>
      apiRequest<{ products: Product[] }>('/products', {
        query: { stock_status: status === 'all' ? undefined : status },
      }),
  });

  const products = prodData?.products || [];
  const summary = valData?.summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Stock Management & Valuation</h1>
          <p className="text-xs text-slate-500">Monitor stock levels, low-stock alerts, expiry dates, and inventory value.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'megapos-stock.csv',
              ['Product', 'Barcode', 'Stock', 'Unit', 'Low Alert', 'Retail Price', 'Expiry'],
              products.map((p) => [p.name, p.barcode, p.stock_qty, p.unit, p.low_stock_alert, p.sale_price, p.expiry_date])
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {summary.purchase_value !== null && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Purchase Value (Cost)</div>
              <div className="mt-1 text-lg font-bold">{formatMoney(summary.purchase_value, currency)}</div>
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Retail Sale Value</div>
            <div className="mt-1 text-lg font-bold text-indigo-700">{formatMoney(summary.sale_value, currency)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Wholesale Value</div>
            <div className="mt-1 text-lg font-bold">{formatMoney(summary.wholesale_value, currency)}</div>
          </div>
          {summary.expected_profit !== null && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Expected Retail Profit</div>
              <div className="mt-1 text-lg font-bold text-emerald-700">{formatMoney(summary.expected_profit, currency)}</div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {[
          { key: 'all', label: 'All Items' },
          { key: 'in_stock', label: 'In Stock' },
          { key: 'low_stock', label: 'Low Stock' },
          { key: 'out_of_stock', label: 'Out of Stock' },
          { key: 'expired', label: 'Expired' },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setStatus(f.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              status === f.key ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white text-slate-700'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3 text-right">Alert At</th>
              <th className="px-4 py-3 text-right">Retail Value</th>
              <th className="px-4 py-3">Expiry</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">Loading...</td></tr>
            ) : products.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">No items match this filter.</td></tr>
            ) : (
              products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-semibold">{p.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{p.category?.name || '—'}</td>
                  <td className="px-4 py-3 text-right font-bold">{p.stock_qty} {p.unit}</td>
                  <td className="px-4 py-3 text-right text-xs text-slate-500">{p.low_stock_alert}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatMoney(Math.max(0, p.stock_qty) * p.sale_price, currency)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{p.expiry_date || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

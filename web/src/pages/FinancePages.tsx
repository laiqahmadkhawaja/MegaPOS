import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Download, Plus, Printer, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { downloadCsv, formatDate, formatMoney, todayIso } from '../lib/format';
import type { Expense, ExpenseCategory, ManualProfit, Product } from '../types';

export function ExpensesPage() {
  const { currency, can, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [catId, setCatId] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [date, setDate] = useState(todayIso());

  const { data: catData } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: () => apiRequest<{ categories: ExpenseCategory[] }>('/expense-categories'),
  });
  const { data, isLoading } = useQuery({
    queryKey: ['expenses', activeBranch?.id],
    queryFn: () => apiRequest<{ expenses: Expense[]; total: number }>('/expenses'),
  });

  const addCatMutation = useMutation({
    mutationFn: () => apiRequest('/expense-categories', { method: 'POST', body: JSON.stringify({ name: newCatName }) }),
    onSuccess: () => {
      setNewCatName('');
      notify('Expense category added.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['expense-categories'] });
    },
  });

  const addMutation = useMutation({
    mutationFn: () =>
      apiRequest('/expenses', {
        method: 'POST',
        body: JSON.stringify({
          expense_category_id: catId ? Number(catId) : null,
          title,
          amount: Number(amount),
          expense_date: date,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setAmount('');
      notify('Expense recorded!', 'success');
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Failed.', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/expenses/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Expense deleted.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const expenses = data?.expenses || [];
  const categories = catData?.categories || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Business Expenses</h1>
          <p className="text-xs text-slate-500">
            Total Recorded: <span className="font-mono font-bold text-rose-700">{formatMoney(data?.total ?? 0, currency)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'megapos-expenses.csv',
              ['Date', 'Category', 'Title', 'Amount'],
              expenses.map((e) => [e.expense_date, e.category?.name || 'General', e.title, e.amount])
            )
          }
          className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {can('manage_expenses') && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              addMutation.mutate();
            }}
            className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-4 lg:col-span-2"
          >
            <select value={catId} onChange={(e) => setCatId(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
              <option value="">Select Category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Expense title *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input required type="number" min={1} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <div className="flex gap-2">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs" />
              <button type="submit" className="btn-tactile shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white">
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </form>

          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4">
            <input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New expense category..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => newCatName.trim() && addCatMutation.mutate()}
              className="btn-tactile shrink-0 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50"
            >
              Add Cat
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">Loading...</td></tr>
            ) : expenses.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">No expenses recorded yet.</td></tr>
            ) : (
              expenses.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(e.expense_date)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{e.category?.name || 'General'}</td>
                  <td className="px-4 py-3 font-semibold">{e.title}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-rose-700">{formatMoney(e.amount, currency)}</td>
                  <td className="px-4 py-3 text-right">
                    {can('manage_expenses') && (
                      <button type="button" onClick={() => deleteMutation.mutate(e.id)} className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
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

export function ManualProfitsPage() {
  const { currency, can, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso());

  const { data } = useQuery({
    queryKey: ['manual-profits', activeBranch?.id],
    queryFn: () => apiRequest<{ manual_profits: ManualProfit[]; total: number }>('/manual-profits'),
  });

  const addMutation = useMutation({
    mutationFn: () =>
      apiRequest('/manual-profits', {
        method: 'POST',
        body: JSON.stringify({ title, amount: Number(amount), profit_date: date }),
      }),
    onSuccess: () => {
      setTitle('');
      setAmount('');
      notify('Manual profit added!', 'success');
      void queryClient.invalidateQueries({ queryKey: ['manual-profits'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/manual-profits/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Entry removed.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['manual-profits'] });
    },
  });

  const items = data?.manual_profits || [];

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Manual Profits</h1>
        <p className="text-xs text-slate-500">
          Total Extra Income: <span className="font-mono font-bold text-emerald-700">{formatMoney(data?.total ?? 0, currency)}</span>
        </p>
      </div>

      {can('manage_expenses') && (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            addMutation.mutate();
          }}
          className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
        >
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Commission / Service title *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-2" />
          <input required type="number" min={1} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
          <div className="flex gap-2">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs" />
            <button type="submit" className="btn-tactile rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white">Add</button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">No manual profits recorded.</td></tr>
            ) : (
              items.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(m.profit_date)}</td>
                  <td className="px-4 py-3 font-semibold">{m.title}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">{formatMoney(m.amount, currency)}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => deleteMutation.mutate(m.id)} className="rounded-lg border border-rose-200 p-1.5 text-rose-600">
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

export function ReportsPage() {
  const { currency, activeBranch } = useAuth();
  const [tab, setTab] = useState<'pnl' | 'expiry'>('pnl');
  const [from, setFrom] = useState(todayIso().slice(0, 8) + '01');
  const [to, setTo] = useState(todayIso());

  const applyPreset = (preset: 'today' | 'yesterday' | '7d' | 'month' | 'year') => {
    const now = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    if (preset === 'today') {
      setFrom(iso(now));
      setTo(iso(now));
    } else if (preset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      setFrom(iso(y));
      setTo(iso(y));
    } else if (preset === '7d') {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      setFrom(iso(s));
      setTo(iso(now));
    } else if (preset === 'month') {
      setFrom(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
      setTo(iso(now));
    } else {
      setFrom(iso(new Date(now.getFullYear(), 0, 1)));
      setTo(iso(now));
    }
  };

  const { data: pl } = useQuery({
    queryKey: ['report-pl', activeBranch?.id, from, to],
    queryFn: () =>
      apiRequest<{
        bills_count: number;
        total_revenue: number;
        total_returns: number;
        net_revenue: number;
        total_discounts: number;
        total_purchases: number;
        total_expenses: number;
        manual_profits: number | null;
        gross_profit: number | null;
        net_profit: number | null;
      }>('/reports/profit-loss', { query: { from, to } }),
  });

  const { data: topData } = useQuery({
    queryKey: ['report-top', activeBranch?.id, from, to],
    queryFn: () =>
      apiRequest<{
        top_selling: Array<{
          product_name: string;
          units_sold: number;
          total_revenue: number;
          avg_price: number;
          bill_count: number;
          total_profit: number | null;
        }>;
      }>('/reports/top-selling', { query: { from, to } }),
  });

  const { data: expiryData } = useQuery({
    queryKey: ['report-expiry', activeBranch?.id],
    queryFn: () =>
      apiRequest<{
        expired: Product[];
        expiring_soon: Product[];
      }>('/reports/expiry?days=60'),
  });

  const top = topData?.top_selling || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Reports, P/L & Expiry Alerts</h1>
          <p className="text-xs text-slate-500">Financial statements, top sellers, returns impact, and medical/bakery batch expiry tracking.</p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setTab('pnl')}
              className={`rounded-lg px-3 py-1.5 ${tab === 'pnl' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
            >
              Profit & Loss
            </button>
            <button
              type="button"
              onClick={() => setTab('expiry')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 ${tab === 'expiry' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
            >
              <CalendarClock className="h-3.5 w-3.5" /> Expiry & Batches
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      {tab === 'pnl' ? (
        <>
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
              {([
                { key: 'today', label: 'Today' },
                { key: 'yesterday', label: 'Yesterday' },
                { key: '7d', label: 'Last 7 Days' },
                { key: 'month', label: 'This Month' },
                { key: 'year', label: 'This Year' },
              ] as const).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => applyPreset(p.key)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs" />
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs" />
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'megapos-top-selling.csv',
                    ['Product', 'Units Sold', 'Bills', 'Avg Price', 'Revenue', 'Profit'],
                    top.map((r) => [r.product_name, r.units_sold, r.bill_count, r.avg_price, r.total_revenue, r.total_profit])
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            </div>
          </div>

          {pl && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Gross Sales ({pl.bills_count} bills)</div>
                <div className="mt-1 font-mono text-lg font-bold">{formatMoney(pl.total_revenue, currency)}</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Returns / Refunds</div>
                <div className="mt-1 font-mono text-lg font-bold text-rose-700">{formatMoney(pl.total_returns, currency)}</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Purchases</div>
                <div className="mt-1 font-mono text-lg font-bold text-amber-700">{formatMoney(pl.total_purchases, currency)}</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Expenses</div>
                <div className="mt-1 font-mono text-lg font-bold text-rose-700">{formatMoney(pl.total_expenses, currency)}</div>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="text-xs text-emerald-800">Net Profit</div>
                <div className="mt-1 font-mono text-lg font-extrabold text-emerald-700">{formatMoney(pl.net_profit, currency)}</div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-900">Top Selling Products & Services</div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Units Sold</th>
                  <th className="px-4 py-3 text-right">Bills</th>
                  <th className="px-4 py-3 text-right">Avg Price</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                  <th className="px-4 py-3 text-right">Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {top.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">No sales in selected date range.</td></tr>
                ) : (
                  top.map((r, i) => (
                    <tr key={i}>
                      <td className="px-4 py-3 font-semibold">{r.product_name}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold">{r.units_sold}</td>
                      <td className="px-4 py-3 text-right font-mono">{r.bill_count}</td>
                      <td className="px-4 py-3 text-right font-mono">{formatMoney(r.avg_price, currency)}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">{formatMoney(r.total_revenue, currency)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">{formatMoney(r.total_profit, currency)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-rose-200 bg-white p-5">
            <h2 className="text-sm font-bold text-rose-800">Expired Items ({expiryData?.expired.length || 0})</h2>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {(expiryData?.expired || []).length === 0 ? (
                <div className="py-6 text-center text-slate-400">No expired stock.</div>
              ) : (
                (expiryData?.expired || []).map((p) => (
                  <div key={p.id} className="flex justify-between py-2.5">
                    <div>
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-slate-500">Batch: {p.batch_no || '—'} • Rack: {p.rack_location || '—'}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-rose-700">{p.expiry_date}</div>
                      <div>{p.stock_qty} {p.unit}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5">
            <h2 className="text-sm font-bold text-amber-800">Expiring Within 60 Days ({expiryData?.expiring_soon.length || 0})</h2>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {(expiryData?.expiring_soon || []).length === 0 ? (
                <div className="py-6 text-center text-slate-400">No items expiring soon.</div>
              ) : (
                (expiryData?.expiring_soon || []).map((p) => (
                  <div key={p.id} className="flex justify-between py-2.5">
                    <div>
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-slate-500">Batch: {p.batch_no || '—'} • Rack: {p.rack_location || '—'}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-amber-800">{p.expiry_date}</div>
                      <div>{p.stock_qty} {p.unit}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

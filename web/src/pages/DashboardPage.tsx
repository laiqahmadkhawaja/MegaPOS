import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarClock,
  Clock,
  DollarSign,
  MonitorSmartphone,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';

interface PeriodBucket {
  transactions: number;
  total_sales: number;
  total_units: number;
  total_profit: number | null;
  profit_margin: number | null;
}

interface DashboardResponse {
  can_view_cost: boolean;
  periods: {
    today: PeriodBucket;
    yesterday: PeriodBucket;
    last_7_days: PeriodBucket;
    this_month: PeriodBucket;
    this_year: PeriodBucket;
  };
  kpis: {
    customers_to_get: number;
    suppliers_to_give: number;
    total_expenses: number;
    total_manual_profits: number | null;
    total_returns: number;
    stock_purchase_value: number | null;
    stock_sale_value: number;
    stock_wholesale_value: number;
    expected_retail_profit: number | null;
    expected_wholesale_profit: number | null;
    total_products: number;
    in_stock_products: number;
    out_of_stock_products: number;
    low_stock_products: number;
    expired_products: number;
    expiring_soon_products: number;
    pending_jobs_count: number;
    active_rentals_count: number;
  };
  open_shift: {
    id: number;
    opening_cash: number;
    expected_cash: number;
    opened_at: string;
  } | null;
  chart: Array<{ date: string; label: string; sales: number; profit: number | null }>;
  recent_sales: Array<{
    id: number;
    bill_no: string;
    customer_name: string;
    grand_total: number;
    payment_status: string;
    payment_method: string;
    sale_date: string;
    vehicle_no?: string | null;
  }>;
  low_stock_items: Array<{
    id: number;
    name: string;
    barcode: string | null;
    stock_qty: number;
    low_stock_alert: number;
    unit: string;
  }>;
}

export function DashboardPage() {
  const { currency, activeBranch, user } = useAuth();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['dashboard', activeBranch?.id],
    queryFn: () => apiRequest<DashboardResponse>('/dashboard/summary'),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 lg:col-span-2" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  const maxChartSales = Math.max(1, ...data.chart.map((d) => d.sales));
  const flags = user?.business?.feature_flags || {};

  const periodCards = [
    { label: 'Today', bucket: data.periods.today, highlight: true },
    { label: 'Yesterday', bucket: data.periods.yesterday, highlight: false },
    { label: 'Last 7 Days', bucket: data.periods.last_7_days, highlight: false },
    { label: 'This Month', bucket: data.periods.this_month, highlight: false },
    { label: 'This Year', bucket: data.periods.this_year, highlight: false },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Quick Action Launchpad */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Command Center — {user?.business?.name}
          </h1>
          <p className="text-xs text-slate-500">
            Live branch telemetry for <span className="font-semibold text-slate-700">{activeBranch?.name}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/shifts"
            className={`btn-tactile inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
              data.open_shift
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {data.open_shift
              ? `Shift Cash: ${formatMoney(data.open_shift.expected_cash, currency)}`
              : 'Open Cash Register'}
          </Link>
          <button
            type="button"
            onClick={() => refetch()}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Quick Action Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { to: '/counter', label: 'POS Billing', icon: MonitorSmartphone, tone: 'bg-indigo-600 text-white hover:bg-indigo-700' },
          { to: '/operations', label: 'Jobs & Rentals', icon: Wrench, tone: 'bg-white text-slate-800 border border-slate-200 hover:border-indigo-300' },
          { to: '/purchase-counter', label: 'Restock Bill', icon: ShoppingCart, tone: 'bg-white text-slate-800 border border-slate-200 hover:border-indigo-300' },
          { to: '/customers/ledger', label: 'Khata Vasooli', icon: Users, tone: 'bg-white text-slate-800 border border-slate-200 hover:border-indigo-300' },
          { to: '/returns', label: 'Sale Return', icon: RotateCcw, tone: 'bg-white text-slate-800 border border-slate-200 hover:border-indigo-300' },
          { to: '/reports', label: 'Expiry & P/L', icon: TrendingUp, tone: 'bg-white text-slate-800 border border-slate-200 hover:border-indigo-300' },
        ].map((q) => {
          const Icon = q.icon;
          return (
            <Link
              key={q.to}
              to={q.to}
              className={`btn-tactile card-interactive flex items-center gap-2.5 rounded-2xl px-3.5 py-3 text-xs font-bold shadow-2xs ${q.tone}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{q.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Time buckets */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {periodCards.map((card) => (
          <div
            key={card.label}
            className={`card-interactive rounded-2xl border p-4 shadow-2xs ${
              card.highlight
                ? 'border-indigo-300 bg-gradient-to-br from-indigo-600 to-indigo-700 text-white'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <div className={`flex items-center justify-between text-xs font-semibold ${card.highlight ? 'text-indigo-100' : 'text-slate-500'}`}>
              <span>{card.label}</span>
              <span>{card.bucket.transactions} bills</span>
            </div>
            <div className="mt-2 font-mono text-xl font-extrabold tabular-nums">
              {formatMoney(card.bucket.total_sales, currency)}
            </div>
            <div className={`mt-1.5 flex items-center justify-between text-[11px] ${card.highlight ? 'text-indigo-100' : 'text-slate-500'}`}>
              <span>{card.bucket.total_units} units</span>
              {data.can_view_cost && (
                <span className={`font-bold ${card.highlight ? 'text-emerald-200' : 'text-emerald-700'}`}>
                  +{formatMoney(card.bucket.total_profit, currency)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Khata + Finance + Stock + Industry Operations KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/customers/ledger" className="card-interactive rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Customers Receivable (To Get)</span>
            <span className="rounded-lg bg-emerald-50 p-1.5 text-emerald-600"><Users className="h-4 w-4" /></span>
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-emerald-700">
            {formatMoney(data.kpis.customers_to_get, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Customer Khata total</div>
        </Link>

        <Link to="/suppliers/ledger" className="card-interactive rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Suppliers Payable (To Give)</span>
            <span className="rounded-lg bg-amber-50 p-1.5 text-amber-600"><Truck className="h-4 w-4" /></span>
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-amber-700">
            {formatMoney(data.kpis.suppliers_to_give, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Supplier Khata total</div>
        </Link>

        <Link to="/expenses" className="card-interactive rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Expenses & Returns</span>
            <span className="rounded-lg bg-rose-50 p-1.5 text-rose-600"><Wallet className="h-4 w-4" /></span>
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-rose-700">
            {formatMoney(data.kpis.total_expenses, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Returns: {formatMoney(data.kpis.total_returns, currency)}</div>
        </Link>

        <Link to="/stock" className="card-interactive rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Inventory Retail Value</span>
            <span className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600"><Boxes className="h-4 w-4" /></span>
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-slate-900">
            {formatMoney(data.kpis.stock_sale_value, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {data.can_view_cost
              ? `Cost: ${formatMoney(data.kpis.stock_purchase_value, currency)}`
              : `${data.kpis.total_products} active items`}
          </div>
        </Link>
      </div>

      {/* Interactive Chart + Operational Health */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">7-Day Revenue & Profit Pulse</h2>
              <p className="text-xs text-slate-500">Hover any bar to inspect daily revenue and profit</p>
            </div>
            {hoveredIdx !== null && data.chart[hoveredIdx] && (
              <div className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs text-white">
                <span className="font-bold">{data.chart[hoveredIdx].date}:</span>{' '}
                {formatMoney(data.chart[hoveredIdx].sales, currency)}
                {data.can_view_cost && data.chart[hoveredIdx].profit !== null && (
                  <span className="ml-2 text-emerald-300">
                    (Profit {formatMoney(data.chart[hoveredIdx].profit, currency)})
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex h-48 items-end gap-3 pt-4">
            {data.chart.map((bar, idx) => {
              const pct = Math.max(8, Math.round((bar.sales / maxChartSales) * 100));
              const active = hoveredIdx === idx;
              return (
                <div
                  key={bar.date}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex flex-1 cursor-pointer flex-col items-center gap-1.5"
                >
                  <div className="font-mono text-[11px] font-semibold tabular-nums text-slate-600">
                    {bar.sales > 0 ? formatMoney(bar.sales, currency) : '0'}
                  </div>
                  <div className="flex h-32 w-full items-end rounded-xl bg-slate-100 p-1.5">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full rounded-lg transition-all duration-300 ${
                        active ? 'bg-indigo-500 shadow-md shadow-indigo-300' : 'bg-indigo-600'
                      }`}
                    />
                  </div>
                  <div className={`text-xs font-bold ${active ? 'text-indigo-600' : 'text-slate-600'}`}>{bar.label}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-slate-900">Operations & Stock Pulse</h2>
          <div className="mt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="flex items-center gap-2 font-medium text-slate-700">
                <Package className="h-4 w-4 text-indigo-600" /> Active Catalog Items
              </span>
              <span className="font-mono font-bold text-slate-900">{data.kpis.total_products}</span>
            </div>

            <Link to="/stock" className="flex items-center justify-between rounded-xl bg-amber-50/80 px-3 py-2.5 hover:bg-amber-100/70">
              <span className="font-semibold text-amber-900">Low / Out of Stock</span>
              <span className="font-mono font-bold text-amber-900">
                {data.kpis.low_stock_products} / {data.kpis.out_of_stock_products}
              </span>
            </Link>

            {(flags.batch_expiry ?? true) && (
              <Link to="/reports" className="flex items-center justify-between rounded-xl bg-rose-50/80 px-3 py-2.5 hover:bg-rose-100/70">
                <span className="flex items-center gap-1.5 font-semibold text-rose-900">
                  <CalendarClock className="h-4 w-4" /> Expiring (30d) / Expired
                </span>
                <span className="font-mono font-bold text-rose-900">
                  {data.kpis.expiring_soon_products} / {data.kpis.expired_products}
                </span>
              </Link>
            )}

            <Link to="/operations" className="flex items-center justify-between rounded-xl bg-indigo-50/80 px-3 py-2.5 hover:bg-indigo-100/70">
              <span className="flex items-center gap-1.5 font-semibold text-indigo-900">
                <Wrench className="h-4 w-4" /> Active Jobs / Rentals
              </span>
              <span className="font-mono font-bold text-indigo-900">
                {data.kpis.pending_jobs_count} / {data.kpis.active_rentals_count}
              </span>
            </Link>

            {data.can_view_cost && (
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2.5">
                <span className="flex items-center gap-1.5 font-semibold text-emerald-900">
                  <DollarSign className="h-4 w-4" /> Potential Stock Profit
                </span>
                <span className="font-mono font-bold text-emerald-900">
                  {formatMoney(data.kpis.expected_retail_profit, currency)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Sales + Low Stock Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Recent Bills</h2>
            <Link to="/sales" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.recent_sales.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No sales recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recent_sales.map((s) => (
                <Link
                  key={s.id}
                  to={`/sales/${s.id}`}
                  className="flex items-center justify-between rounded-xl px-2 py-2.5 transition hover:bg-slate-50"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {s.bill_no} • {s.customer_name}
                      {s.vehicle_no && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">{s.vehicle_no}</span>}
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatDate(s.sale_date)} • <span className="capitalize">{s.payment_method.replace('_', ' ')}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-sm font-bold tabular-nums text-slate-900">{formatMoney(s.grand_total, currency)}</div>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        s.payment_status === 'paid'
                          ? 'bg-emerald-100 text-emerald-700'
                          : s.payment_status === 'partial'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {s.payment_status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Low & Out of Stock Alerts
            </h2>
            <Link to="/stock" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
              Manage Stock <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.low_stock_items.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">All products are well stocked.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.low_stock_items.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">Alert at {p.low_stock_alert} {p.unit}</div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 font-mono text-xs font-bold ${
                      p.stock_qty <= 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {p.stock_qty} {p.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

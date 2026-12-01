import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Boxes,
  Clock,
  LayoutDashboard,
  MonitorSmartphone,
  Package,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/format';
import type { Party, Product } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const ROUTES = [
  { label: 'Dashboard Overview', to: '/dashboard', icon: LayoutDashboard, keywords: 'home kpi stats' },
  { label: 'Sale Counter (POS)', to: '/counter', icon: MonitorSmartphone, keywords: 'billing checkout invoice' },
  { label: 'Jobs & Rentals Board', to: '/operations', icon: Wrench, keywords: 'car wash workshop rent a car booking' },
  { label: 'Cash Register Shifts', to: '/shifts', icon: Clock, keywords: 'drawer open close cash' },
  { label: 'Sales & Estimates', to: '/sales', icon: ShoppingBag, keywords: 'bills quotations' },
  { label: 'Sales Returns & Refunds', to: '/returns', icon: RotateCcw, keywords: 'credit note refund' },
  { label: 'Products & Services', to: '/products', icon: Package, keywords: 'catalog items batch expiry serial' },
  { label: 'Stock Management', to: '/stock', icon: Boxes, keywords: 'inventory valuation low stock' },
  { label: 'Customer Khata Ledger', to: '/customers/ledger', icon: BookOpen, keywords: 'udhaar receivable' },
  { label: 'Customers Directory', to: '/customers', icon: Users, keywords: 'buyers parties' },
  { label: 'Expenses', to: '/expenses', icon: Wallet, keywords: 'rent bills' },
  { label: 'Reports & Profit/Loss', to: '/reports', icon: BarChart3, keywords: 'analytics expiry top selling' },
  { label: 'Business & Industry Settings', to: '/settings', icon: Settings, keywords: 'preset bakery medical hardware' },
];

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const { currency, user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const { data: prodData } = useQuery({
    queryKey: ['products'],
    queryFn: () => apiRequest<{ products: Product[] }>('/products'),
    enabled: open && Boolean(user?.business_id),
  });
  const { data: custData } = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiRequest<{ parties: Party[] }>('/customers'),
    enabled: open && Boolean(user?.business_id),
  });

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const matchedRoutes = useMemo(
    () =>
      ROUTES.filter(
        (r) => !q || r.label.toLowerCase().includes(q) || r.keywords.includes(q)
      ).slice(0, 6),
    [q]
  );

  const matchedProducts = useMemo(() => {
    if (!q) return [];
    return (prodData?.products || [])
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [prodData?.products, q]);

  const matchedCustomers = useMemo(() => {
    if (!q) return [];
    return (custData?.parties || [])
      .filter((c) => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q))
      .slice(0, 4);
  }, [custData?.parties, q]);

  if (!open) return null;

  const go = (to: string) => {
    navigate(to);
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 p-4 pt-20 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="animate-modal-in relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
          <Search className="h-4 w-4 text-indigo-600" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to screen, search product, barcode, or customer..."
            className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2.5 space-y-3">
          {matchedRoutes.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Navigation & Tools
              </div>
              <div className="space-y-0.5">
                {matchedRoutes.map((r) => {
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.to}
                      type="button"
                      onClick={() => go(r.to)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <span className="flex items-center gap-2.5 font-medium">
                        <Icon className="h-4 w-4" />
                        {r.label}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 opacity-50" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedProducts.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Matching Products & Services
              </div>
              <div className="space-y-0.5">
                {matchedProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => go('/products')}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-slate-50"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-slate-500">
                        {p.brand ? `${p.brand} • ` : ''}Stock: {p.stock_qty} {p.unit}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-indigo-700">{formatMoney(p.sale_price, currency)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedCustomers.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Matching Customers
              </div>
              <div className="space-y-0.5">
                {matchedCustomers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => go('/customers/ledger')}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-slate-50"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{c.name}</div>
                      <div className="text-slate-500">{c.phone || 'No phone'}</div>
                    </div>
                    <span className="font-mono font-bold text-rose-700">Bal: {formatMoney(c.balance, currency)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

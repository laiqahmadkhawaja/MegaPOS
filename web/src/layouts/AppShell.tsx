import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  Package,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CommandPalette } from '../components/CommandPalette';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/format';
import type { CashShift } from '../types';

interface NavItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  perm?: string;
  superAdminOnly?: boolean;
}

const NAV_SECTIONS: Array<{ heading: string; items: NavItem[] }> = [
  {
    heading: 'POS & Operations',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Sale Counter', to: '/counter', icon: MonitorSmartphone },
      { label: 'Jobs & Rentals', to: '/operations', icon: Wrench },
      { label: 'Cash Register Shifts', to: '/shifts', icon: Clock },
      { label: 'Sales & Estimates', to: '/sales', icon: Receipt },
      { label: 'Sales Returns', to: '/returns', icon: RotateCcw },
    ],
  },
  {
    heading: 'Inventory & Supply',
    items: [
      { label: 'Products & Services', to: '/products', icon: Package },
      { label: 'Categories', to: '/categories', icon: FolderTree },
      { label: 'Stock & Valuation', to: '/stock', icon: Boxes },
      { label: 'Purchase Counter', to: '/purchase-counter', icon: ShoppingCart, perm: 'manage_purchases' },
      { label: 'Purchases', to: '/purchases', icon: ShoppingBag, perm: 'manage_purchases' },
    ],
  },
  {
    heading: 'Khata & Parties',
    items: [
      { label: 'Customers', to: '/customers', icon: Users },
      { label: 'Customer Ledger', to: '/customers/ledger', icon: BookOpen },
      { label: 'Suppliers', to: '/suppliers', icon: Truck },
      { label: 'Supplier Ledger', to: '/suppliers/ledger', icon: FileSpreadsheet },
    ],
  },
  {
    heading: 'Finance & Reports',
    items: [
      { label: 'Expenses', to: '/expenses', icon: Wallet },
      { label: 'Manual Profits', to: '/manual-profits', icon: Coins },
      { label: 'Reports & Expiry', to: '/reports', icon: BarChart3, perm: 'view_reports' },
    ],
  },
  {
    heading: 'SaaS & Store',
    items: [
      { label: 'Staff & Roles', to: '/staff', icon: ShieldCheck, perm: 'manage_staff' },
      { label: 'Branches', to: '/branches', icon: Building2, perm: 'manage_settings' },
      { label: 'Business & Industry', to: '/settings', icon: Settings, perm: 'manage_settings' },
      { label: 'SaaS Admin', to: '/admin', icon: Store, superAdminOnly: true },
    ],
  },
];

export function AppShell() {
  const { user, activeBranch, switchBranch, logout, can, currency } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const { data: shiftData } = useQuery({
    queryKey: ['current-shift', activeBranch?.id],
    queryFn: () => apiRequest<{ shift: CashShift | null }>('/shifts/current'),
    enabled: Boolean(user?.business_id),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const planName = user?.business?.active_subscription?.plan?.name || 'Starter';
  const planStatus = user?.business?.active_subscription?.status || 'trial';
  const openShift = shiftData?.shift;
  const bizTypeLabel = (user?.business?.business_type || 'general_mart').replace(/_/g, ' ');

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#0B1120] text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-3.5">
        <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-base font-extrabold text-white shadow-md shadow-indigo-950/50">
            M
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 truncate text-sm font-extrabold tracking-tight text-white">
                MegaPOS
              </div>
              <div className="truncate text-[11px] font-medium text-slate-400">
                {user?.business?.name || 'Platform Admin'}
              </div>
            </div>
          )}
        </Link>
        {!isMobile && (
          <button
            type="button"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((c) => !c)}
            className="btn-tactile rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="scrollbar-hidden flex-1 space-y-4 overflow-y-auto px-2.5 py-4">
        {NAV_SECTIONS.map((section) => {
          const visibleItems = section.items.filter((item) => {
            if (item.superAdminOnly) return Boolean(user?.is_super_admin);
            if (!user?.business_id && !user?.is_super_admin) return false;
            if (!user?.business_id && user?.is_super_admin) return item.superAdminOnly;
            if (item.perm && !can(item.perm)) return false;
            return true;
          });
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.heading}>
              {(!collapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {section.heading}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={collapsed && !isMobile ? item.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `btn-tactile flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-950/40'
                            : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        } ${collapsed && !isMobile ? 'justify-center' : ''}`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-3">
        {(!collapsed || isMobile) && user?.business && (
          <div className="mb-2.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-indigo-300">{planName} Plan</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                {planStatus}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1 truncate text-[10px] capitalize text-slate-400">
              <Sparkles className="h-3 w-3 shrink-0 text-amber-400" />
              <span className="truncate">{bizTypeLabel}</span>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          title="Sign Out"
          className={`btn-tactile flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-300 ${
            collapsed && !isMobile ? 'justify-center' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F3F6FA]">
      <aside
        className={`no-print hidden shrink-0 transition-all duration-200 md:block ${
          collapsed ? 'w-[70px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="animate-drawer-in relative z-10 w-64">{renderSidebarContent(true)}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md md:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="btn-tactile rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {user?.branches && user.branches.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                <select
                  aria-label="Active Branch"
                  value={activeBranch?.id ?? ''}
                  onChange={(e) => switchBranch(Number(e.target.value))}
                  className="bg-transparent font-semibold text-slate-800 focus:outline-none"
                >
                  {user.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {user?.business_id && (
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition hover:border-indigo-300 hover:bg-white lg:inline-flex"
              >
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <span>Quick Jump...</span>
                <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-400 shadow-2xs">
                  Ctrl+K
                </kbd>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {user?.business_id && (
              <Link
                to="/shifts"
                className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition sm:inline-flex ${
                  openShift
                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${openShift ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'}`} />
                {openShift ? `Register: ${formatMoney(openShift.expected_cash, currency)}` : 'Open Register'}
              </Link>
            )}

            {user?.business_id && (
              <Link
                to="/counter"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm shadow-indigo-200 hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                <span>New Sale</span>
              </Link>
            )}

            <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="hidden text-left sm:block">
                <div className="text-xs font-bold text-slate-900">{user?.name}</div>
                <div className="text-[11px] capitalize text-slate-500">
                  {user?.is_super_admin ? 'Super Admin' : user?.role}
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">
          <div key={location.pathname} className="animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

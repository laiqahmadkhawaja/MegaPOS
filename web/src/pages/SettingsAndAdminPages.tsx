import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/format';
import type { Branch, Business, FeatureFlags, IndustryPreset, Plan, StaffMember } from '../types';

export function StaffPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'cashier' | 'manager' | 'owner'>('cashier');
  const [branchId, setBranchId] = useState('');

  const { data } = useQuery({
    queryKey: ['staff'],
    queryFn: () => apiRequest<{ staff: StaffMember[]; available_permissions: string[] }>('/staff'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/staff', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          branch_id: branchId ? Number(branchId) : null,
        }),
      }),
    onSuccess: () => {
      notify('Staff member added!', 'success');
      setOpen(false);
      setName('');
      setEmail('');
      setPassword('');
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Failed.', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/staff/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Staff member removed.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });

  const staff = data?.staff || [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Staff & Role Permissions</h1>
          <p className="text-xs text-slate-500">Cashiers are restricted from cost prices & voiding sales by default.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Add Staff
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Branch</th>
              <th className="px-4 py-3">Permissions</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-3 font-semibold">{m.name}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{m.email}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold capitalize text-indigo-700">
                    {m.role}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">{m.branch?.name || 'All'}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{m.permissions.length} permissions</td>
                <td className="px-4 py-3 text-right">
                  {m.id !== user?.id && (
                    <button type="button" onClick={() => deleteMutation.mutate(m.id)} className="rounded-lg border border-rose-200 p-1.5 text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Staff Member">
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3 text-sm"
        >
          <input required placeholder="Full Name *" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          <input required type="email" placeholder="Email *" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          <input required type="password" minLength={6} placeholder="Password *" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          <div className="grid grid-cols-2 gap-3">
            <select value={role} onChange={(e) => setRole(e.target.value as 'cashier' | 'manager' | 'owner')} className="rounded-xl border border-slate-300 px-3 py-2">
              <option value="cashier">Cashier</option>
              <option value="manager">Manager</option>
              <option value="owner">Owner</option>
            </select>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2">
              <option value="">Default Branch</option>
              {(user?.branches || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={createMutation.isPending} className="btn-tactile rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">Create Staff</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function BranchesPage() {
  const { refreshUser } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');

  const { data } = useQuery({
    queryKey: ['branches'],
    queryFn: () => apiRequest<{ branches: Branch[] }>('/branches'),
  });

  const addMutation = useMutation({
    mutationFn: () => apiRequest('/branches', { method: 'POST', body: JSON.stringify({ name, address }) }),
    onSuccess: async () => {
      notify('Branch created!', 'success');
      setName('');
      setAddress('');
      await refreshUser();
      void queryClient.invalidateQueries({ queryKey: ['branches'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Failed.', 'error'),
  });

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Store Branches</h1>
        <p className="text-xs text-slate-500">Manage physical shop locations (subject to your SaaS plan quota).</p>
      </div>

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          addMutation.mutate();
        }}
        className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3"
      >
        <input required placeholder="Branch Name *" value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
        <input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
        <button type="submit" disabled={addMutation.isPending} className="btn-tactile rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
          Add Branch
        </button>
      </form>

      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        {(data?.branches || []).map((b) => (
          <div key={b.id} className="flex items-center justify-between px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {b.name} {b.is_default && <span className="ml-2 rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">DEFAULT</span>}
              </div>
              <div className="text-xs text-slate-500">{b.address || 'No address'}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const FEATURE_LABELS: Array<{ key: keyof FeatureFlags; label: string; desc: string }> = [
  { key: 'batch_expiry', label: 'Batch & Expiry Tracking', desc: 'Medical stores, bakeries, mart expiry alerts' },
  { key: 'serial_warranty', label: 'Serial / IMEI & Warranty', desc: 'Electronics, mobile shops, appliances' },
  { key: 'service_jobs', label: 'Service Items & Job Cards', desc: 'Car wash, workshops, repair centers' },
  { key: 'rental_bookings', label: 'Rental & Booking Mode', desc: 'Rent a car, equipment, event rentals' },
  { key: 'variants_specs', label: 'Brands, Shades & Rack Location', desc: 'Paint, hardware, sanitary, stationery' },
  { key: 'shift_register', label: 'Cash Register Shifts', desc: 'Opening & closing cash reconciliation' },
  { key: 'hold_bills', label: 'Hold / Park Bills', desc: 'Serve multiple customers simultaneously' },
  { key: 'returns', label: 'Returns & Credit Notes', desc: 'Invoice returns with stock & Khata reversal' },
];

export function BusinessSettingsPage() {
  const { refreshUser } = useAuth();
  const { notify } = useToast();

  const { data } = useQuery({
    queryKey: ['business-settings'],
    queryFn: () => apiRequest<{ business: Business; presets: Record<string, IndustryPreset> }>('/business-settings'),
  });

  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('general_mart');
  const [featureFlags, setFeatureFlags] = useState<FeatureFlags>({});
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('Rs');
  const [taxRate, setTaxRate] = useState('0');
  const [paperSize, setPaperSize] = useState<'58mm' | '80mm' | 'A4'>('80mm');
  const [qrTitle, setQrTitle] = useState('');
  const [thankYouNote, setThankYouNote] = useState('');
  const [allowNegative, setAllowNegative] = useState(false);
  const [logo, setLogo] = useState<File | null>(null);
  const [qrImage, setQrImage] = useState<File | null>(null);

  useEffect(() => {
    const b = data?.business;
    if (!b) return;
    setName(b.name);
    setBusinessType(b.business_type || 'general_mart');
    setFeatureFlags(b.feature_flags || {});
    setPhone(b.phone || '');
    setAddress(b.address || '');
    setCurrencySymbol(b.currency_symbol);
    setTaxRate(String(b.tax_rate));
    setPaperSize(b.paper_size);
    setQrTitle(b.qr_title || '');
    setThankYouNote(b.thank_you_note || '');
    setAllowNegative(b.allow_negative_stock);
  }, [data]);

  const presets = data?.presets || {};

  const applyPreset = (key: string) => {
    setBusinessType(key);
    if (presets[key]?.flags) {
      setFeatureFlags(presets[key].flags);
    }
  };

  const mutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append('name', name);
      fd.append('business_type', businessType);
      fd.append('feature_flags', JSON.stringify(featureFlags));
      fd.append('phone', phone);
      fd.append('address', address);
      fd.append('currency_symbol', currencySymbol);
      fd.append('tax_rate', taxRate);
      fd.append('paper_size', paperSize);
      fd.append('qr_title', qrTitle);
      fd.append('thank_you_note', thankYouNote);
      fd.append('allow_negative_stock', allowNegative ? '1' : '0');
      if (logo) fd.append('logo', logo);
      if (qrImage) fd.append('qr_image', qrImage);
      return apiRequest('/business-settings', { method: 'POST', body: fd });
    },
    onSuccess: async () => {
      notify('Business & industry settings updated!', 'success');
      await refreshUser();
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Update failed.', 'error'),
  });

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Business, Industry Preset & Receipt Settings</h1>
        <p className="text-xs text-slate-500">Tailor MegaPOS to Bakery, Mart, Medical Store, Hardware/Paint, Electronics, Workshop, Rental, or All-in-One.</p>
      </div>

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 text-sm"
      >
        {/* Industry Preset Selector */}
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-indigo-900">
            <Sparkles className="h-4 w-4 text-indigo-600" /> Industry Preset (1-Click Configuration)
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {Object.entries(presets).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`btn-tactile rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                  businessType === key
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {FEATURE_LABELS.map((f) => (
              <label key={f.key} className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(featureFlags[f.key])}
                  onChange={(e) => setFeatureFlags((prev) => ({ ...prev, [f.key]: e.target.checked }))}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold text-slate-800">{f.label}</div>
                  <div className="text-[11px] text-slate-500">{f.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Business Name *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Address</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Currency Symbol</label>
            <input value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tax / GST (%)</label>
            <input type="number" min={0} max={100} step="any" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Default Receipt Layout</label>
            <select value={paperSize} onChange={(e) => setPaperSize(e.target.value as '58mm' | '80mm' | 'A4')} className="w-full rounded-xl border border-slate-300 px-3 py-2">
              <option value="58mm">58mm Thermal</option>
              <option value="80mm">80mm Thermal</option>
              <option value="A4">A4 Invoice</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Receipt QR Title</label>
            <input value={qrTitle} onChange={(e) => setQrTitle(e.target.value)} placeholder="Scan for JazzCash / EasyPaisa" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Thank You Note</label>
            <input value={thankYouNote} onChange={(e) => setThankYouNote(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Shop Logo</label>
            <input type="file" accept="image/*" onChange={(e) => setLogo(e.target.files?.[0] || null)} />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Payment QR Image</label>
            <input type="file" accept="image/*" onChange={(e) => setQrImage(e.target.files?.[0] || null)} />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input type="checkbox" checked={allowNegative} onChange={(e) => setAllowNegative(e.target.checked)} />
          Allow negative stock sales on counter
        </label>

        <button type="submit" disabled={mutation.isPending} className="btn-tactile rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700">
          {mutation.isPending ? 'Saving...' : 'Save Business & Industry Settings'}
        </button>
      </form>
    </div>
  );
}

export function SuperAdminPage() {
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const { data: overview } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () =>
      apiRequest<{
        total_businesses: number;
        active_businesses: number;
        active_subscriptions: number;
        total_platform_sales: number;
      }>('/admin/overview'),
  });

  const { data: plansData } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: () => apiRequest<{ plans: Plan[] }>('/admin/plans'),
  });

  const { data: bizData } = useQuery({
    queryKey: ['admin-businesses'],
    queryFn: () =>
      apiRequest<{
        businesses: Array<Business & { branches_count: number; users_count: number }>;
      }>('/admin/businesses'),
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      apiRequest(`/admin/businesses/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active }),
      }),
    onSuccess: () => {
      notify('Tenant status updated.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['admin-businesses'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    },
  });

  const assignPlan = useMutation({
    mutationFn: ({ businessId, planId }: { businessId: number; planId: number }) =>
      apiRequest(`/admin/businesses/${businessId}/subscription`, {
        method: 'POST',
        body: JSON.stringify({ plan_id: planId, status: 'active', days: 30 }),
      }),
    onSuccess: () => {
      notify('Plan updated for tenant!', 'success');
      void queryClient.invalidateQueries({ queryKey: ['admin-businesses'] });
    },
  });

  const plans = plansData?.plans || [];
  const businesses = bizData?.businesses || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <Shield className="h-6 w-6 text-indigo-600" />
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">SaaS Platform Super Admin</h1>
          <p className="text-xs text-slate-500">Manage all tenant shops, industry types, subscription plans, and platform GMV.</p>
        </div>
      </div>

      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Total Shops</div>
            <div className="mt-1 font-mono text-2xl font-bold">{overview.total_businesses}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Active Shops</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-700">{overview.active_businesses}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Active Subscriptions</div>
            <div className="mt-1 font-mono text-2xl font-bold text-indigo-700">{overview.active_subscriptions}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Total Platform GMV</div>
            <div className="mt-1 font-mono text-2xl font-bold">{formatMoney(overview.total_platform_sales, 'Rs')}</div>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Shop</th>
              <th className="px-4 py-3">Industry</th>
              <th className="px-4 py-3">Branches / Staff</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Manage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {businesses.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{b.name}</div>
                  <div className="text-xs text-slate-400">{b.slug} • {b.phone || 'No phone'}</div>
                </td>
                <td className="px-4 py-3 text-xs capitalize text-slate-600">{(b.business_type || 'general_mart').replace(/_/g, ' ')}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{b.branches_count} / {b.users_count}</td>
                <td className="px-4 py-3">
                  <select
                    value={b.active_subscription?.plan_id || ''}
                    onChange={(e) => assignPlan.mutate({ businessId: b.id, planId: Number(e.target.value) })}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.price_monthly} {p.currency})</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${b.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {b.is_active ? 'Active' : 'Suspended'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleStatus.mutate({ id: b.id, is_active: !b.is_active })}
                    className="btn-tactile rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold hover:bg-slate-50"
                  >
                    {b.is_active ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

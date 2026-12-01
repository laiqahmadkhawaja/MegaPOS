import { ArrowRight, Sparkles, Store } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface AuthPageProps {
  mode: 'login' | 'register';
}

const BUSINESS_TYPES = [
  { value: 'general_mart', label: 'Mart / Kiryana / General Store' },
  { value: 'bakery', label: 'Bakery, Sweets & Confectionery' },
  { value: 'medical', label: 'Medical Store / Pharmacy' },
  { value: 'hardware_paint', label: 'Hardware, Paint, Sanitary & Electric' },
  { value: 'electronics', label: 'Electronics, Mobile & Appliances' },
  { value: 'car_wash_workshop', label: 'Car Wash, Auto Workshop & Service' },
  { value: 'rental', label: 'Rent a Car & Equipment Rental' },
  { value: 'stationery', label: 'Stationery, Book Shop & Printing' },
  { value: 'all_in_one', label: 'All-in-One Multi-Business Suite' },
];

export function AuthPage({ mode }: AuthPageProps) {
  const { login, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('general_mart');
  const [branchName, setBranchName] = useState('Main Branch');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(email, password);
        notify(`Welcome back, ${u.name}!`, 'success');
        navigate(u.is_super_admin && !u.business_id ? '/admin' : '/dashboard');
      } else {
        const u = await register({
          business_name: businessName,
          business_type: businessType,
          branch_name: branchName,
          owner_name: ownerName,
          email,
          phone,
          password,
          password_confirmation: passwordConfirmation,
        });
        notify(`Shop "${u.business?.name}" created!`, 'success');
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0B1120]">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-indigo-600 via-indigo-700 to-[#0B1120] p-10 text-white lg:flex lg:w-5/12">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-xs">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xl font-extrabold tracking-tight">MegaPOS</div>
            <div className="text-xs text-indigo-200">Multi-Business Cloud POS, ERP & Khata</div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-100">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Built for Every Local Business
          </div>
          <h1 className="text-3xl font-extrabold leading-tight">
            Mart, Bakery, Pharmacy, Hardware, Workshop, Rental & Electronics — in one cloud.
          </h1>
          <p className="text-sm leading-relaxed text-indigo-100/90">
            Hold & resume customer bills, track batch expiry & IMEI warranties, run car wash / workshop job cards,
            manage Rent-a-Car bookings, reconcile cash shifts, and print 58mm, 80mm, or A4 invoices.
          </p>
        </div>

        <div className="text-xs text-indigo-200/80">MegaPOS SaaS • Synchronized Web & Mobile Architecture</div>
      </div>

      <div className="flex flex-1 items-center justify-center bg-[#F3F6FA] p-6">
        <div className="animate-fade-up w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <h2 className="text-2xl font-extrabold text-slate-900">
            {mode === 'login' ? 'Sign in to MegaPOS' : 'Launch Your Business'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {mode === 'login'
              ? 'Enter your credentials to open your POS workspace.'
              : 'Pick your industry preset — all workflows adapt automatically.'}
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Business Type / Industry *</label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium focus:border-indigo-500 focus:outline-none"
                  >
                    {BUSINESS_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Shop / Business Name *</label>
                  <input
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Al-Noor Medical & Mart"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Owner Name *</label>
                    <input
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Usman Tariq"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Main Branch Name</label>
                  <input
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email Address *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourshop.pk"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Confirm Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordConfirmation}
                  onChange={(e) => setPasswordConfirmation(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-tactile flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            >
              <span>{submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Shop Workspace'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="mb-2 font-semibold text-slate-700">Quick Demo Accounts:</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmail('demo@megapos.pk');
                    setPassword('Demo@12345');
                  }}
                  className="btn-tactile rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                >
                  Shop Owner
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('cashier@megapos.pk');
                    setPassword('Cashier@12345');
                  }}
                  className="btn-tactile rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                >
                  Cashier
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('admin@megapos.pk');
                    setPassword('Admin@12345');
                  }}
                  className="btn-tactile rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                >
                  SaaS Super Admin
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 text-center text-xs text-slate-600">
            {mode === 'login' ? (
              <>
                New to MegaPOS?{' '}
                <Link to="/register" className="font-bold text-indigo-600 hover:underline">
                  Create your shop
                </Link>
              </>
            ) : (
              <>
                Already have a shop?{' '}
                <Link to="/login" className="font-bold text-indigo-600 hover:underline">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

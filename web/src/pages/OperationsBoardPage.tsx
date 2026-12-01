import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Car, CheckCircle2, Eye, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Drawer } from '../components/Drawer';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import type { Sale } from '../types';

export function OperationsBoardPage() {
  const { currency, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'jobs' | 'rentals'>('jobs');
  const [selected, setSelected] = useState<Sale | null>(null);

  const { data: jobsData, isLoading: loadingJobs } = useQuery({
    queryKey: ['operations-jobs', activeBranch?.id],
    queryFn: () => apiRequest<{ sales: Sale[] }>('/sales', { query: { has_job: 1 } }),
  });

  const { data: rentalsData, isLoading: loadingRentals } = useQuery({
    queryKey: ['operations-rentals', activeBranch?.id],
    queryFn: () => apiRequest<{ sales: Sale[] }>('/sales', { query: { doc_type: 'booking' } }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, string> }) =>
      apiRequest<{ sale: Sale }>(`/sales/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      notify('Status updated!', 'success');
      setSelected(res.sale);
      void queryClient.invalidateQueries({ queryKey: ['operations-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['operations-rentals'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Update failed.', 'error'),
  });

  const jobs = jobsData?.sales || [];
  const rentals = rentalsData?.sales || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Service Jobs & Rental Bookings</h1>
          <p className="text-xs text-slate-500">
            Track Car Wash / Workshop job cards and Rent-a-Car / Equipment rentals in real time.
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('jobs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${
              tab === 'jobs' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" /> Workshop & Car Wash ({jobs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('rentals')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${
              tab === 'rentals' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Car className="h-3.5 w-3.5" /> Rentals & Bookings ({rentals.length})
          </button>
        </div>
      </div>

      {tab === 'jobs' ? (
        loadingJobs ? (
          <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
        ) : jobs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Wrench className="mx-auto h-8 w-8 text-slate-300" />
            <div className="mt-2 text-sm font-bold text-slate-700">No active workshop or car wash jobs</div>
            <p className="mt-1 text-xs text-slate-500">
              Create a job card from <Link to="/counter" className="font-semibold text-indigo-600 underline">Sale Counter</Link> by selecting &ldquo;Service / Job Card&rdquo; mode.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {jobs.map((job) => (
              <div key={job.id} className="card-interactive rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-mono text-xs font-bold text-indigo-600">{job.bill_no}</div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900">
                      {job.vehicle_no || 'No Plate / Job Ref'}
                    </div>
                    <div className="text-xs text-slate-500">
                      {job.customer_name} • Tech: {job.assigned_staff || 'Unassigned'}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                      job.job_status === 'completed'
                        ? 'bg-emerald-100 text-emerald-700'
                        : job.job_status === 'ready'
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {job.job_status?.replace('_', ' ')}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                  <div className="font-mono text-sm font-extrabold text-slate-900">
                    {formatMoney(job.grand_total, currency)}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={job.job_status || 'pending'}
                      onChange={(e) =>
                        statusMutation.mutate({ id: job.id, payload: { job_status: e.target.value } })
                      }
                      className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="ready">Ready</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setSelected(job)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : loadingRentals ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
      ) : rentals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Car className="mx-auto h-8 w-8 text-slate-300" />
          <div className="mt-2 text-sm font-bold text-slate-700">No rental bookings yet</div>
          <p className="mt-1 text-xs text-slate-500">
            Create a booking from <Link to="/counter" className="font-semibold text-indigo-600 underline">Sale Counter</Link> using &ldquo;Rental Booking&rdquo; mode.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rentals.map((r) => (
            <div key={r.id} className="card-interactive rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-mono text-xs font-bold text-indigo-600">{r.bill_no}</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">{r.customer_name}</div>
                  <div className="text-xs text-slate-500">
                    ID/CNIC: {r.rental_id_number || '—'} • {r.book_days || 1} day(s)
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                    r.rental_status === 'returned'
                      ? 'bg-emerald-100 text-emerald-700'
                      : r.rental_status === 'active'
                        ? 'bg-indigo-100 text-indigo-700'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {r.rental_status || 'active'}
                </span>
              </div>

              <div className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <div>{formatDate(r.rental_start_date)} → {formatDate(r.rental_end_date)}</div>
                {r.security_deposit > 0 && (
                  <div className="mt-0.5 font-semibold text-slate-800">
                    Security Deposit: {formatMoney(r.security_deposit, currency)}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                <div className="font-mono text-sm font-extrabold text-slate-900">
                  {formatMoney(r.grand_total, currency)}
                </div>
                <div className="flex items-center gap-1.5">
                  {r.rental_status !== 'returned' && (
                    <button
                      type="button"
                      onClick={() =>
                        statusMutation.mutate({ id: r.id, payload: { rental_status: 'returned' } })
                      }
                      className="btn-tactile inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Return
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelected(r)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Slide-over Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Order Details — ${selected?.bill_no || ''}`}
        subtitle={selected ? `${selected.customer_name} • ${formatDate(selected.sale_date)}` : undefined}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5">
              <div><span className="text-slate-500">Total:</span> <span className="font-bold">{formatMoney(selected.grand_total, currency)}</span></div>
              <div><span className="text-slate-500">Pending:</span> <span className="font-bold text-rose-700">{formatMoney(selected.pending_amount, currency)}</span></div>
              {selected.vehicle_no && <div><span className="text-slate-500">Vehicle:</span> <span className="font-bold">{selected.vehicle_no}</span></div>}
              {selected.assigned_staff && <div><span className="text-slate-500">Technician:</span> <span className="font-bold">{selected.assigned_staff}</span></div>}
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {(selected.items || []).map((it, idx) => (
                <div key={idx} className="flex items-center justify-between p-3">
                  <div>
                    <div className="font-semibold text-slate-900">{it.product_name}</div>
                    <div className="text-slate-500">{it.qty} {it.unit} × {formatMoney(it.unit_price, currency)}</div>
                  </div>
                  <div className="font-mono font-bold">{formatMoney(it.line_total, currency)}</div>
                </div>
              ))}
            </div>

            <Link
              to={`/sales/${selected.id}`}
              className="btn-tactile block w-full rounded-xl bg-indigo-600 py-2.5 text-center font-bold text-white hover:bg-indigo-700"
            >
              Open Full Receipt & Print
            </Link>
          </div>
        )}
      </Drawer>
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatMoney, todayIso } from '../lib/format';
import type { Party, PartyTransaction } from '../types';

interface PartiesPageProps {
  kind: 'customer' | 'supplier';
  ledgerMode?: boolean;
}

export function PartiesPage({ kind, ledgerMode = false }: PartiesPageProps) {
  const { currency, can } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const endpoint = kind === 'customer' ? '/customers' : '/suppliers';
  const label = kind === 'customer' ? 'Customer' : 'Supplier';
  const plural = kind === 'customer' ? 'Customers' : 'Suppliers';

  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');

  // Khata Ledger Drawer/Modal
  const [activePartyId, setActivePartyId] = useState<number | null>(null);
  const [txType, setTxType] = useState(kind === 'customer' ? 'payment_in' : 'payment_out');
  const [txAmount, setTxAmount] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txDate, setTxDate] = useState(todayIso());
  const [txFile, setTxFile] = useState<File | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: [endpoint, search],
    queryFn: () =>
      apiRequest<{ parties: Party[]; total_balance: number }>(endpoint, { query: { search } }),
  });

  const { data: ledgerData } = useQuery({
    queryKey: [endpoint, activePartyId, 'ledger'],
    queryFn: () =>
      apiRequest<{ party: Party; transactions: PartyTransaction[] }>(`${endpoint}/${activePartyId}/ledger`),
    enabled: Boolean(activePartyId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          name,
          phone: phone || null,
          address: address || null,
          opening_balance: Number(openingBalance) || 0,
        }),
      }),
    onSuccess: () => {
      notify(`${label} added!`, 'success');
      setFormOpen(false);
      setName('');
      setPhone('');
      setAddress('');
      setOpeningBalance('0');
      void queryClient.invalidateQueries({ queryKey: [endpoint] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Save failed.', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`${endpoint}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify(`${label} removed.`, 'success');
      void queryClient.invalidateQueries({ queryKey: [endpoint] });
    },
  });

  const txMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append('type', txType);
      fd.append('amount', txAmount);
      fd.append('transaction_date', txDate);
      if (txNote) fd.append('note', txNote);
      if (txFile) fd.append('attachment', txFile);
      return apiRequest(`${endpoint}/${activePartyId}/transactions`, { method: 'POST', body: fd });
    },
    onSuccess: () => {
      notify('Khata entry recorded!', 'success');
      setTxAmount('');
      setTxNote('');
      setTxFile(null);
      void queryClient.invalidateQueries({ queryKey: [endpoint] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Transaction failed.', 'error'),
  });

  const parties = data?.parties || [];

  return (
    <div className="space-y-5">
      <div className={activePartyId ? 'no-print space-y-5' : 'space-y-5'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {ledgerMode ? `${label} Khata Ledger` : `${plural} Directory`}
          </h1>
          <p className="text-xs text-slate-500">
            Total {kind === 'customer' ? 'Receivable (To Get)' : 'Payable (To Give)'}:{' '}
            <span className="font-bold text-slate-900">{formatMoney(data?.total_balance ?? 0, currency)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> Add {label}
        </button>
      </div>

      <div className="flex max-w-md items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${plural.toLowerCase()} by name or phone...`}
          className="w-full text-sm focus:outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{label}</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3 text-right">Total Due</th>
              <th className="px-4 py-3 text-right">Total Paid</th>
              <th className="px-4 py-3 text-right">Balance</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">Loading...</td></tr>
            ) : parties.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">
                  No {plural.toLowerCase()} added yet. Click &ldquo;Add {label}&rdquo; to create your first {label.toLowerCase()}.
                </td>
              </tr>
            ) : (
              parties.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    {p.address && <div className="text-xs text-slate-400">{p.address}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{p.phone || '—'}</td>
                  <td className="px-4 py-3 text-right">{formatMoney(p.total_due, currency)}</td>
                  <td className="px-4 py-3 text-right text-emerald-700">{formatMoney(p.total_paid, currency)}</td>
                  <td className="px-4 py-3 text-right font-bold text-rose-700">{formatMoney(p.balance, currency)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setTxType(kind === 'customer' ? 'payment_in' : 'payment_out');
                          setActivePartyId(p.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Khata
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Remove ${p.name}?`)) deleteMutation.mutate(p.id);
                        }}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Party Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={`Add New ${label}`}>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3 text-sm"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">{label} Name *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Opening Balance</label>
              <input type="number" step="any" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={createMutation.isPending} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">Save {label}</button>
          </div>
        </form>
      </Modal>
      </div>

      {/* Khata Ledger Modal */}
      <Modal
        open={Boolean(activePartyId)}
        onClose={() => setActivePartyId(null)}
        title={`Khata Statement — ${ledgerData?.party.name || ''}`}
        subtitle={`Current Balance: ${formatMoney(ledgerData?.party.balance ?? 0, currency)}`}
        maxWidth="max-w-2xl"
        printable
      >
        <div className="space-y-4 print-only-sheet print-a4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <div className="text-base font-bold text-slate-900">{ledgerData?.party.name} — Khata Statement</div>
              <div className="text-xs text-slate-500">
                Current Balance: <span className="font-bold text-rose-700">{formatMoney(ledgerData?.party.balance ?? 0, currency)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" /> Print Khata
            </button>
          </div>
          {can('manage_khata') && (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                txMutation.mutate();
              }}
              className="no-print grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-2"
            >
              <select value={txType} onChange={(e) => setTxType(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2">
                {kind === 'customer' ? (
                  <>
                    <option value="payment_in">Payment Received (Vasooli)</option>
                    <option value="manual_due">Manual Udhaar Added</option>
                  </>
                ) : (
                  <>
                    <option value="payment_out">Payment Given</option>
                    <option value="manual_due">Manual Payable Added</option>
                  </>
                )}
              </select>
              <input type="number" step="any" required placeholder="Amount *" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2" />
              <input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2" />
              <input placeholder="Note / reference..." value={txNote} onChange={(e) => setTxNote(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2" />
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                <input type="file" accept="image/*" onChange={(e) => setTxFile(e.target.files?.[0] || null)} className="text-[11px] text-slate-600" />
                <button type="submit" disabled={txMutation.isPending} className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700">
                  {txMutation.isPending ? 'Saving...' : 'Post Khata Entry'}
                </button>
              </div>
            </form>
          )}

          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Date</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Note</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(ledgerData?.transactions || []).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2 text-slate-500">{formatDate(tx.transaction_date)}</td>
                    <td className="py-2 font-semibold uppercase">{tx.type.replace('_', ' ')}</td>
                    <td className="py-2 text-slate-600">
                      {tx.note || '—'}
                      {tx.attachment_path && (
                        <a href={tx.attachment_path} target="_blank" rel="noreferrer" className="ml-2 text-indigo-600 underline">
                          Slip
                        </a>
                      )}
                    </td>
                    <td className="py-2 text-right font-bold">{formatMoney(tx.amount, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>
    </div>
  );
}

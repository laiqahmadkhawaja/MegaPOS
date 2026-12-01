import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Edit2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Drawer } from '../components/Drawer';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import type { Product, ProductCategory } from '../types';

interface Movement {
  id: number;
  movement_type: string;
  qty_delta: number;
  stock_before: number;
  stock_after: number;
  note: string | null;
  created_at: string;
}

export function ProductsPage() {
  const { currency, can, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'product' | 'service' | 'low_stock' | 'expiring_soon'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('1');
  const [adjustNote, setAdjustNote] = useState('');
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState(
    'Name,Category,Brand,Variant,PurchasePrice,SalePrice,WholesalePrice,Unit,Stock\nDemo Item,General,BrandX,Standard,100,150,135,Pcs,20'
  );

  // Form fields
  const [itemType, setItemType] = useState<'product' | 'service'>('product');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [variantSpec, setVariantSpec] = useState('');
  const [rackLocation, setRackLocation] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [salePrice, setSalePrice] = useState('0');
  const [wholesalePrice, setWholesalePrice] = useState('0');
  const [unit, setUnit] = useState('Pcs');
  const [barcode, setBarcode] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [stockQty, setStockQty] = useState('0');
  const [lowStockAlert, setLowStockAlert] = useState('5');
  const [expiryDate, setExpiryDate] = useState('');
  const [warrantyMonths, setWarrantyMonths] = useState('0');
  const [trackSerial, setTrackSerial] = useState(false);
  const [isRental, setIsRental] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['products', activeBranch?.id, search, filterTab],
    queryFn: () =>
      apiRequest<{ products: Product[] }>('/products', {
        query: {
          search,
          item_type: filterTab === 'product' || filterTab === 'service' ? filterTab : undefined,
          stock_status: filterTab === 'low_stock' || filterTab === 'expiring_soon' ? filterTab : undefined,
        },
      }),
  });
  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiRequest<{ categories: ProductCategory[] }>('/categories'),
  });
  const { data: movementData } = useQuery({
    queryKey: ['product-movements', historyProduct?.id],
    queryFn: () => apiRequest<{ movements: Movement[] }>(`/products/${historyProduct?.id}/movements`),
    enabled: Boolean(historyProduct),
  });

  const products = data?.products || [];
  const categories = catData?.categories || [];
  const canManage = can('manage_products');
  const canViewCost = can('view_cost_price');

  const openCreate = () => {
    setEditing(null);
    setItemType('product');
    setName('');
    setBrand('');
    setVariantSpec('');
    setRackLocation('');
    setCategoryId(categories[0]?.id ? String(categories[0].id) : '');
    setPurchasePrice('0');
    setSalePrice('0');
    setWholesalePrice('0');
    setUnit('Pcs');
    setBarcode('');
    setBatchNo('');
    setStockQty('0');
    setLowStockAlert('5');
    setExpiryDate('');
    setWarrantyMonths('0');
    setTrackSerial(false);
    setIsRental(false);
    setFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setItemType(p.item_type || 'product');
    setName(p.name);
    setBrand(p.brand || '');
    setVariantSpec(p.variant_spec || '');
    setRackLocation(p.rack_location || '');
    setCategoryId(p.category_id ? String(p.category_id) : '');
    setPurchasePrice(String(p.purchase_price ?? 0));
    setSalePrice(String(p.sale_price));
    setWholesalePrice(String(p.wholesale_price));
    setUnit(p.unit);
    setBarcode(p.barcode || '');
    setBatchNo(p.batch_no || '');
    setStockQty(String(p.stock_qty));
    setLowStockAlert(String(p.low_stock_alert));
    setExpiryDate(p.expiry_date || '');
    setWarrantyMonths(String(p.warranty_months || 0));
    setTrackSerial(Boolean(p.track_serial));
    setIsRental(p.is_rental);
    setFormOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      editing
        ? apiRequest(`/products/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : apiRequest('/products', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      notify(editing ? 'Item updated!' : 'Item added!', 'success');
      setFormOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Save failed.', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Item deleted.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });

  const adjustMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/products/${adjustProduct?.id}/adjust-stock`, {
        method: 'POST',
        body: JSON.stringify({ qty_delta: Number(adjustDelta), note: adjustNote || 'Manual adjustment' }),
      }),
    onSuccess: () => {
      notify('Stock adjusted!', 'success');
      setAdjustProduct(null);
      setAdjustDelta('1');
      setAdjustNote('');
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Adjustment failed.', 'error'),
  });

  const bulkMutation = useMutation({
    mutationFn: (items: Array<Record<string, unknown>>) =>
      apiRequest<{ imported: number }>('/products/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ products: items }),
      }),
    onSuccess: (res) => {
      notify(`Imported ${res.imported} items!`, 'success');
      setBulkOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Bulk import failed.', 'error'),
  });

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate({
      item_type: itemType,
      name,
      brand: brand || null,
      variant_spec: variantSpec || null,
      rack_location: rackLocation || null,
      category_id: categoryId ? Number(categoryId) : null,
      purchase_price: Number(purchasePrice),
      sale_price: Number(salePrice),
      wholesale_price: Number(wholesalePrice || salePrice),
      unit,
      barcode: barcode || null,
      batch_no: batchNo || null,
      stock_qty: editing ? undefined : itemType === 'service' ? 0 : Number(stockQty),
      low_stock_alert: Number(lowStockAlert),
      expiry_date: expiryDate || null,
      warranty_months: Number(warrantyMonths) || 0,
      track_serial: trackSerial,
      is_rental: isRental,
    });
  };

  const handleBulkSubmit = () => {
    const lines = bulkCsvText.trim().split('\n').slice(1);
    const parsed = lines
      .map((line) => line.split(',').map((s) => s.trim()))
      .filter((cols) => cols[0])
      .map((cols) => ({
        name: cols[0],
        category_name: cols[1] || 'General',
        brand: cols[2] || null,
        variant_spec: cols[3] || null,
        purchase_price: Number(cols[4] || 0),
        sale_price: Number(cols[5] || 0),
        wholesale_price: Number(cols[6] || cols[5] || 0),
        unit: cols[7] || 'Pcs',
        stock_qty: Number(cols[8] || 0),
      }));
    if (parsed.length === 0) return notify('No valid rows found.', 'error');
    bulkMutation.mutate(parsed);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Products & Services Catalog</h1>
          <p className="text-xs text-slate-500">
            Supports inventory items, services/labor, batch & expiry, serial/warranty, and rack locations.
          </p>
        </div>

        {canManage && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" /> Bulk Import
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Add Product / Service
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {([
            { key: 'all', label: 'All' },
            { key: 'product', label: 'Products' },
            { key: 'service', label: 'Services' },
            { key: 'low_stock', label: 'Low Stock' },
            { key: 'expiring_soon', label: 'Expiring (30d)' },
          ] as const).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilterTab(t.key)}
              className={`btn-tactile rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                filterTab === t.key ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex w-full max-w-sm items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, brand, batch, or barcode..."
            className="w-full text-sm focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Batch / Barcode</th>
              {canViewCost && <th className="px-4 py-3 text-right">Purchase</th>}
              <th className="px-4 py-3 text-right">Retail</th>
              <th className="px-4 py-3 text-right">Wholesale</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">Loading...</td></tr>
            ) : products.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">No items match this filter.</td></tr>
            ) : (
              products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {[p.brand, p.variant_spec, p.rack_location ? `Rack: ${p.rack_location}` : null, p.category?.name]
                        .filter(Boolean)
                        .join(' • ') || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    <div>{p.barcode || '—'}</div>
                    {(p.batch_no || p.expiry_date) && (
                      <div className="text-[10px] text-amber-700">
                        {p.batch_no ? `Batch ${p.batch_no}` : ''} {p.expiry_date ? `• Exp ${p.expiry_date}` : ''}
                      </div>
                    )}
                  </td>
                  {canViewCost && (
                    <td className="px-4 py-3 text-right font-mono text-slate-600">{formatMoney(p.purchase_price, currency)}</td>
                  )}
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">{formatMoney(p.sale_price, currency)}</td>
                  <td className="px-4 py-3 text-right font-mono text-slate-700">{formatMoney(p.wholesale_price, currency)}</td>
                  <td className="px-4 py-3 text-right">
                    {p.item_type === 'service' ? (
                      <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">SERVICE</span>
                    ) : (
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                          p.stock_qty <= 0
                            ? 'bg-rose-100 text-rose-700'
                            : p.stock_qty <= p.low_stock_alert
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {p.stock_qty} {p.unit}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHistoryProduct(p)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Stock Movements"
                      >
                        <Activity className="h-4 w-4" />
                      </button>
                      {canManage && (
                        <>
                          {p.item_type !== 'service' && (
                            <button
                              type="button"
                              onClick={() => setAdjustProduct(p)}
                              className="rounded-lg border border-slate-200 p-1.5 text-indigo-600 hover:bg-indigo-50"
                              title="Adjust Stock"
                            >
                              <SlidersHorizontal className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete ${p.name}?`)) deleteMutation.mutate(p.id);
                            }}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Product or Service'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-3 text-sm">
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold">
            {([
              { key: 'product', label: 'Physical Stock Product' },
              { key: 'service', label: 'Service / Labor / Wash (No Stock)' },
            ] as const).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setItemType(t.key)}
                className={`flex-1 rounded-lg py-1.5 ${itemType === t.key ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Item Name *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2">
                <option value="">Uncategorized</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Brand / Company</label>
              <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Variant / Shade / Formula</label>
              <input value={variantSpec} onChange={(e) => setVariantSpec(e.target.value)} placeholder="500mg / 1L / Off-White" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Rack / Shelf</label>
              <input value={rackLocation} onChange={(e) => setRackLocation(e.target.value)} placeholder="A-12" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Purchase Cost *</label>
              <input type="number" min={0} step="any" required value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Retail Price *</label>
              <input type="number" min={0} step="any" required value={salePrice} onChange={(e) => setSalePrice(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Wholesale Price</label>
              <input type="number" min={0} step="any" value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Unit</label>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            {!editing && itemType === 'product' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Opening Stock</label>
                <input type="number" step="any" value={stockQty} onChange={(e) => setStockQty(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Low Alert</label>
              <input type="number" min={0} step="any" value={lowStockAlert} onChange={(e) => setLowStockAlert(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Warranty (Mo)</label>
              <input type="number" min={0} value={warrantyMonths} onChange={(e) => setWarrantyMonths(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Barcode</label>
              <div className="flex gap-1">
                <input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Auto" className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs" />
                <button
                  type="button"
                  onClick={() => setBarcode(String(Math.floor(100000000000 + Math.random() * 900000000000)))}
                  className="shrink-0 rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold hover:bg-slate-50"
                >
                  Gen
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Batch No</label>
              <input value={batchNo} onChange={(e) => setBatchNo(e.target.value)} placeholder="B-2026" className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Expiry Date</label>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs font-medium text-slate-700">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={trackSerial} onChange={(e) => setTrackSerial(e.target.checked)} />
              Prompt Serial / IMEI at POS Counter
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={isRental} onChange={(e) => setIsRental(e.target.checked)} />
              Rental / Booking Item
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={saveMutation.isPending} className="btn-tactile rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700">
              {saveMutation.isPending ? 'Saving...' : 'Save Item'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(adjustProduct)} onClose={() => setAdjustProduct(null)} title={`Adjust Stock: ${adjustProduct?.name || ''}`}>
        <div className="space-y-3 text-sm">
          <div className="text-xs text-slate-500">Current Stock: <span className="font-bold text-slate-900">{adjustProduct?.stock_qty}</span> (use negative e.g. -2 to deduct)</div>
          <input type="number" step="any" value={adjustDelta} onChange={(e) => setAdjustDelta(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          <input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="Reason (damage, audit, restock)" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdjustProduct(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="button" onClick={() => adjustMutation.mutate()} className="btn-tactile rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">Apply</button>
          </div>
        </div>
      </Modal>

      {/* Slide-over Stock Movement Drawer */}
      <Drawer
        open={Boolean(historyProduct)}
        onClose={() => setHistoryProduct(null)}
        title={`Stock Ledger — ${historyProduct?.name || ''}`}
        subtitle={`Current Stock: ${historyProduct?.stock_qty ?? 0} ${historyProduct?.unit || ''}`}
      >
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2">Date</th>
              <th className="py-2">Type</th>
              <th className="py-2 text-right">Delta</th>
              <th className="py-2 text-right">Before → After</th>
              <th className="py-2">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(movementData?.movements || []).map((m) => (
              <tr key={m.id}>
                <td className="py-2 text-slate-500">{formatDate(m.created_at)}</td>
                <td className="py-2 font-semibold uppercase">{m.movement_type}</td>
                <td className={`py-2 text-right font-mono font-bold ${m.qty_delta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {m.qty_delta >= 0 ? `+${m.qty_delta}` : m.qty_delta}
                </td>
                <td className="py-2 text-right font-mono">{m.stock_before} → {m.stock_after}</td>
                <td className="py-2 text-slate-600">{m.note || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Drawer>

      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title="Bulk CSV Product Import" maxWidth="max-w-xl">
        <div className="space-y-3 text-xs">
          <p className="text-slate-600">Paste CSV rows (`Name,Category,Brand,Variant,PurchasePrice,SalePrice,WholesalePrice,Unit,Stock`):</p>
          <textarea rows={7} value={bulkCsvText} onChange={(e) => setBulkCsvText(e.target.value)} className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBulkOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 font-semibold">Cancel</button>
            <button type="button" onClick={handleBulkSubmit} disabled={bulkMutation.isPending} className="btn-tactile rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white">
              Import Products
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

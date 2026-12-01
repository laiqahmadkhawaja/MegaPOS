import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Barcode,
  CheckCircle2,
  Eye,
  EyeOff,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatMoney, todayIso } from '../lib/format';
import { playErrorBuzz, playScanBeep, playSuccessChime } from '../lib/sound';
import type { Party, Product, ProductCategory, Sale } from '../types';
import { ReceiptPrintView } from './ReceiptPrintView';

interface CartLine {
  product: Product;
  qty: number;
  unitPrice: number;
  discountPercent: number;
  serialNumber: string;
}

interface ParkedBill {
  id: number;
  label: string;
  cart: CartLine[];
  priceMode: 'retail' | 'wholesale';
  overallDiscount: number;
}

const QUICK_PKR_CHIPS = [50, 100, 500, 1000, 5000];

export function SaleCounterPage() {
  const { currency, user, can, activeBranch } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const barcodeRef = useRef<HTMLInputElement>(null);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<number | 'all'>('all');
  const [priceMode, setPriceMode] = useState<'retail' | 'wholesale'>('retail');
  const [counterMode, setCounterMode] = useState<'sale' | 'estimate' | 'job' | 'booking'>('sale');
  const [showCost, setShowCost] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [parkedBills, setParkedBills] = useState<ParkedBill[]>([]);
  const [overallDiscount, setOverallDiscount] = useState(0);

  // Checkout Modal State
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerId, setCustomerId] = useState<string>('');
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountReceived, setAmountReceived] = useState<string>('');
  const [saleDate, setSaleDate] = useState(todayIso());
  const [vehicleNo, setVehicleNo] = useState('');
  const [assignedStaff, setAssignedStaff] = useState('');
  const [jobStatus, setJobStatus] = useState<'pending' | 'in_progress' | 'ready' | 'completed'>('pending');
  const [rentalStart, setRentalStart] = useState(todayIso());
  const [rentalEnd, setRentalEnd] = useState(todayIso());
  const [rentalIdNumber, setRentalIdNumber] = useState('');
  const [securityDeposit, setSecurityDeposit] = useState('0');
  const [note, setNote] = useState('');
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [lastSale, setLastSale] = useState<Sale | null>(null);

  const { data: prodData, isLoading: loadingProducts } = useQuery({
    queryKey: ['products', activeBranch?.id],
    queryFn: () => apiRequest<{ products: Product[] }>('/products'),
  });
  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiRequest<{ categories: ProductCategory[] }>('/categories'),
  });
  const { data: custData } = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiRequest<{ parties: Party[] }>('/customers'),
  });

  const products = useMemo(() => prodData?.products || [], [prodData?.products]);
  const categories = catData?.categories || [];
  const customers = custData?.parties || [];

  const getProductPrice = useCallback(
    (p: Product, mode: 'retail' | 'wholesale') =>
      mode === 'wholesale' ? p.wholesale_price : p.sale_price,
    []
  );

  const togglePriceMode = (nextMode: 'retail' | 'wholesale') => {
    setPriceMode(nextMode);
    setCart((prev) =>
      prev.map((line) => ({
        ...line,
        unitPrice: getProductPrice(line.product, nextMode),
      }))
    );
  };

  const addToCart = useCallback(
    (product: Product) => {
      if (
        counterMode !== 'estimate' &&
        product.item_type !== 'service' &&
        !user?.business?.allow_negative_stock &&
        product.stock_qty <= 0
      ) {
        if (soundOn) playErrorBuzz();
        notify(`${product.name} is out of stock.`, 'error');
        return;
      }
      if (soundOn) playScanBeep();
      setCart((prev) => {
        const idx = prev.findIndex((l) => l.product.id === product.id && !product.track_serial);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], qty: updated[idx].qty + 1 };
          return updated;
        }
        return [
          ...prev,
          {
            product,
            qty: 1,
            unitPrice: getProductPrice(product, priceMode),
            discountPercent: product.default_discount_percent || 0,
            serialNumber: '',
          },
        ];
      });
    },
    [counterMode, getProductPrice, notify, priceMode, soundOn, user?.business?.allow_negative_stock]
  );

  const handleBarcodeSubmit = () => {
    const code = barcodeInput.trim();
    if (!code) return;
    const match = products.find(
      (p) => p.barcode === code || p.sku === code || p.name.toLowerCase() === code.toLowerCase()
    );
    if (match) {
      addToCart(match);
      setBarcodeInput('');
    } else {
      if (soundOn) playErrorBuzz();
      notify(`No product found matching "${code}"`, 'error');
    }
  };

  const holdCurrentBill = useCallback(() => {
    if (cart.length === 0) return notify('Cart is empty.', 'info');
    setParkedBills((prev) => [
      ...prev,
      {
        id: Date.now(),
        label: `Held #${prev.length + 1} (${cart.length} items)`,
        cart,
        priceMode,
        overallDiscount,
      },
    ]);
    setCart([]);
    setOverallDiscount(0);
    notify('Bill parked! You can serve the next customer.', 'info');
  }, [cart, notify, overallDiscount, priceMode]);

  const resumeParkedBill = (bill: ParkedBill) => {
    if (cart.length > 0) {
      holdCurrentBill();
    }
    setCart(bill.cart);
    setPriceMode(bill.priceMode);
    setOverallDiscount(bill.overallDiscount);
    setParkedBills((prev) => prev.filter((b) => b.id !== bill.id));
  };

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, l) => {
        const gross = l.qty * l.unitPrice;
        return sum + (gross - (gross * l.discountPercent) / 100);
      }, 0),
    [cart]
  );
  const taxRate = user?.business?.tax_rate || 0;
  const taxable = Math.max(0, subtotal - overallDiscount);
  const taxAmount = Math.round(taxable * (taxRate / 100) * 100) / 100;
  const grandTotal = Math.round((taxable + taxAmount) * 100) / 100;

  const receivedNum = amountReceived === '' ? grandTotal : Number(amountReceived) || 0;
  const changeGiven = receivedNum > grandTotal ? receivedNum - grandTotal : 0;
  const pendingUdhaar = receivedNum < grandTotal ? grandTotal - receivedNum : 0;

  const openCheckout = useCallback(() => {
    if (cart.length === 0) {
      notify('Add at least one product or service to the bill first.', 'info');
      return;
    }
    setAmountReceived(String(grandTotal));
    setCheckoutOpen(true);
  }, [cart.length, grandTotal, notify]);

  const quickCustMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ party: Party }>('/customers', {
        method: 'POST',
        body: JSON.stringify({ name: quickCustName, phone: quickCustPhone || null }),
      }),
    onSuccess: (res) => {
      notify(`Customer "${res.party.name}" added!`, 'success');
      setCustomerId(String(res.party.id));
      setQuickCustOpen(false);
      setQuickCustName('');
      setQuickCustPhone('');
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
  });

  const saleMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest<{ sale: Sale }>('/sales', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      if (soundOn) playSuccessChime();
      notify(
        counterMode === 'estimate'
          ? `Estimate ${res.sale.bill_no} saved!`
          : `Bill ${res.sale.bill_no} completed!`,
        'success'
      );
      setCheckoutOpen(false);
      setCart([]);
      setOverallDiscount(0);
      setNote('');
      setCustomerId('');
      setVehicleNo('');
      setAssignedStaff('');
      setRentalIdNumber('');
      setSecurityDeposit('0');
      setCompletedSale(res.sale);
      setLastSale(res.sale);
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['sales'] });
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
      void queryClient.invalidateQueries({ queryKey: ['current-shift'] });
    },
    onError: (err) => {
      if (soundOn) playErrorBuzz();
      notify(err instanceof Error ? err.message : 'Failed to complete checkout.', 'error');
    },
  });

  const submitCheckout = useCallback(() => {
    if (counterMode !== 'estimate' && pendingUdhaar > 0 && !customerId) {
      notify('Please select a customer for partial or Udhaar payment.', 'error');
      return;
    }

    const start = new Date(rentalStart);
    const end = new Date(rentalEnd);
    const diffDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000) + 1);
    const docType = counterMode === 'job' ? 'sale' : counterMode;

    saleMutation.mutate({
      doc_type: docType,
      price_mode: priceMode,
      customer_id: customerId ? Number(customerId) : null,
      overall_discount: overallDiscount,
      amount_received: receivedNum,
      payment_method: paymentMethod,
      sale_date: saleDate,
      vehicle_no: counterMode === 'job' ? vehicleNo || null : null,
      assigned_staff: counterMode === 'job' ? assignedStaff || null : null,
      job_status: counterMode === 'job' ? jobStatus : null,
      rental_start_date: counterMode === 'booking' ? rentalStart : null,
      rental_end_date: counterMode === 'booking' ? rentalEnd : null,
      book_days: counterMode === 'booking' ? diffDays : null,
      rental_id_number: counterMode === 'booking' ? rentalIdNumber || null : null,
      security_deposit: counterMode === 'booking' ? Number(securityDeposit) || 0 : 0,
      rental_status: counterMode === 'booking' ? 'active' : null,
      note: note || null,
      items: cart.map((l) => ({
        product_id: l.product.id,
        qty: l.qty,
        unit_price: l.unitPrice,
        discount_percent: l.discountPercent,
        serial_number: l.serialNumber || null,
        warranty_months: l.product.warranty_months || 0,
        batch_no: l.product.batch_no || null,
      })),
    });
  }, [
    assignedStaff,
    cart,
    counterMode,
    customerId,
    jobStatus,
    note,
    notify,
    overallDiscount,
    paymentMethod,
    pendingUdhaar,
    priceMode,
    receivedNum,
    rentalEnd,
    rentalIdNumber,
    rentalStart,
    saleDate,
    saleMutation,
    securityDeposit,
    vehicleNo,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        openCheckout();
      } else if (e.key === 'F8' && checkoutOpen && !saleMutation.isPending) {
        e.preventDefault();
        submitCheckout();
      } else if (e.key === 'F9') {
        e.preventDefault();
        holdCurrentBill();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (cart.length > 0) setCart([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cart.length, checkoutOpen, holdCurrentBill, openCheckout, saleMutation.isPending, submitCheckout]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCat !== 'all' && p.category_id !== selectedCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.variant_spec || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCat]);

  const canViewCost = can('view_cost_price');
  const canEditPrice = can('edit_sale_price');
  const canDiscount = can('apply_discount');

  return (
    <div className="space-y-4">
      <div className={completedSale ? 'no-print space-y-4' : 'space-y-4'}>
        {/* Top Counter Mode Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> LIVE COUNTER
            </span>

            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
              {(['retail', 'wholesale'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => togglePriceMode(m)}
                  className={`btn-tactile rounded-lg px-3 py-1.5 capitalize transition ${
                    priceMode === m ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m} Rate
                </button>
              ))}
            </div>

            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
              {([
                { key: 'sale', label: 'Sale' },
                { key: 'estimate', label: 'Estimate' },
                { key: 'job', label: 'Service / Job' },
                { key: 'booking', label: 'Rental' },
              ] as const).map((dt) => (
                <button
                  key={dt.key}
                  type="button"
                  onClick={() => setCounterMode(dt.key)}
                  className={`btn-tactile rounded-lg px-3 py-1.5 transition ${
                    counterMode === dt.key ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {dt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="hidden rounded-lg bg-slate-100 px-2 py-1 font-mono md:inline">F2 Scan</span>
            <span className="hidden rounded-lg bg-slate-100 px-2 py-1 font-mono md:inline">F4 Pay</span>
            <span className="hidden rounded-lg bg-slate-100 px-2 py-1 font-mono md:inline">F9 Hold</span>

            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              title={soundOn ? 'Mute scanner beep' : 'Enable scanner beep'}
              className="btn-tactile rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            >
              {soundOn ? <Volume2 className="h-4 w-4 text-indigo-600" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            </button>

            {lastSale && (
              <button
                type="button"
                onClick={() => setCompletedSale(lastSale)}
                className="btn-tactile inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print {lastSale.bill_no}</span>
              </button>
            )}

            {canViewCost && (
              <button
                type="button"
                onClick={() => setShowCost((v) => !v)}
                className="btn-tactile inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {showCost ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showCost ? 'Hide Cost' : 'Show Cost'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Parked / Held Bills Strip */}
        {parkedBills.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs">
            <span className="font-bold text-amber-900">Parked Bills:</span>
            {parkedBills.map((bill) => (
              <button
                key={bill.id}
                type="button"
                onClick={() => resumeParkedBill(bill)}
                className="btn-tactile rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
              >
                Resume {bill.label}
              </button>
            ))}
          </div>
        )}

        {/* Main Split Workspace */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Barcode + Search + Product Grid */}
          <div className="space-y-4 lg:col-span-7">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus-within:border-indigo-500">
                <Barcode className="h-4 w-4 shrink-0 text-indigo-600" />
                <input
                  ref={barcodeRef}
                  autoFocus
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleBarcodeSubmit();
                    }
                  }}
                  placeholder="Scan barcode & press Enter (F2)"
                  className="w-full text-sm focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus-within:border-indigo-500">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search item, brand, formula, or SKU..."
                  className="w-full text-sm focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                className={`btn-tactile rounded-full px-3 py-1 text-xs font-semibold transition ${
                  selectedCat === 'all' ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                All ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(cat.id)}
                  className={`btn-tactile rounded-full px-3 py-1 text-xs font-semibold transition ${
                    selectedCat === cat.id
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {loadingProducts ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                No matching products or services found.
              </div>
            ) : (
              <div className="scrollbar-hidden grid max-h-[64vh] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
                {filteredProducts.map((p) => {
                  const activePrice = getProductPrice(p, priceMode);
                  const isService = p.item_type === 'service';
                  const out = !isService && p.stock_qty <= 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addToCart(p)}
                      className={`btn-tactile card-interactive flex flex-col justify-between rounded-2xl border bg-white p-3.5 text-left hover:border-indigo-400 ${
                        out ? 'border-rose-200 opacity-70' : 'border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="line-clamp-2 text-sm font-bold text-slate-900">{p.name}</div>
                        <div className="mt-1 truncate text-[11px] text-slate-500">
                          {[p.brand, p.variant_spec, p.category?.name].filter(Boolean).join(' • ') || p.unit}
                        </div>
                        {(p.warranty_months > 0 || p.batch_no) && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {p.warranty_months > 0 && (
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                {p.warranty_months}m Warranty
                              </span>
                            )}
                            {p.batch_no && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                {p.batch_no}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex items-end justify-between">
                        <div>
                          <div className="font-mono text-sm font-extrabold text-indigo-700">
                            {formatMoney(activePrice, currency)}
                          </div>
                          {showCost && canViewCost && p.purchase_price !== undefined && (
                            <div className="font-mono text-[10px] font-medium text-slate-500">
                              Cost: {formatMoney(p.purchase_price, currency)}
                            </div>
                          )}
                        </div>
                        {isService ? (
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                            SERVICE
                          </span>
                        ) : (
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                              out
                                ? 'bg-rose-100 text-rose-700'
                                : p.stock_qty <= p.low_stock_alert
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {p.stock_qty} {p.unit}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Current Bill Cart */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  {counterMode === 'estimate'
                    ? 'Estimate'
                    : counterMode === 'job'
                      ? 'Job Card'
                      : counterMode === 'booking'
                        ? 'Rental Bill'
                        : 'Current Bill'}{' '}
                  ({cart.length})
                </h2>
              </div>
              {cart.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={holdCurrentBill}
                    className="btn-tactile inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <PauseCircle className="h-3.5 w-3.5" /> Hold
                  </button>
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="btn-tactile inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Clear
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-4" style={{ maxHeight: '46vh' }}>
              {cart.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">
                  Scan a barcode or click any item on the left to start billing.
                </div>
              ) : (
                cart.map((line, index) => {
                  const gross = line.qty * line.unitPrice;
                  const lineTotal = gross - (gross * line.discountPercent) / 100;
                  return (
                    <div key={`${line.product.id}-${index}`} className="space-y-2 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{line.product.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {line.product.item_type === 'service'
                              ? 'Service Item'
                              : `Stock: ${line.product.stock_qty} ${line.product.unit}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((_, i) => i !== index))}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {line.product.track_serial && (
                        <input
                          value={line.serialNumber}
                          onChange={(e) =>
                            setCart((prev) =>
                              prev.map((l, i) => (i === index ? { ...l, serialNumber: e.target.value } : l))
                            )
                          }
                          placeholder="Enter Serial / IMEI number..."
                          className="w-full rounded-lg border border-indigo-200 bg-indigo-50/40 px-2.5 py-1 font-mono text-[11px] focus:outline-none"
                        />
                      )}

                      <div className="grid grid-cols-12 items-center gap-2 text-xs">
                        <div className="col-span-4 flex items-center rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((l, i) => (i === index ? { ...l, qty: Math.max(0.1, Number((l.qty - 1).toFixed(3))) } : l))
                              )
                            }
                            className="p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={0.01}
                            step="any"
                            value={line.qty}
                            onChange={(e) =>
                              setCart((prev) =>
                                prev.map((l, i) =>
                                  i === index ? { ...l, qty: Math.max(0.01, Number(e.target.value) || 1) } : l
                                )
                              )
                            }
                            className="w-full text-center font-mono font-bold focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((l, i) => (i === index ? { ...l, qty: Number((l.qty + 1).toFixed(3)) } : l))
                              )
                            }
                            className="p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="col-span-3">
                          <input
                            type="number"
                            min={0}
                            disabled={!canEditPrice}
                            value={line.unitPrice}
                            onChange={(e) =>
                              setCart((prev) =>
                                prev.map((l, i) =>
                                  i === index ? { ...l, unitPrice: Math.max(0, Number(e.target.value) || 0) } : l
                                )
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-right font-mono font-semibold disabled:bg-slate-50"
                          />
                        </div>

                        <div className="col-span-2">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!canDiscount}
                            value={line.discountPercent}
                            onChange={(e) =>
                              setCart((prev) =>
                                prev.map((l, i) =>
                                  i === index
                                    ? { ...l, discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }
                                    : l
                                )
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 px-1.5 py-1.5 text-right font-mono disabled:bg-slate-50"
                            title="Dis %"
                          />
                        </div>

                        <div className="col-span-3 text-right font-mono font-bold text-slate-900">
                          {formatMoney(lineTotal, currency)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-2.5 rounded-b-2xl border-t border-slate-200 bg-slate-50/80 p-4">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono font-semibold text-slate-900">{formatMoney(subtotal, currency)}</span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <span>Overall Discount ({currency})</span>
                <input
                  type="number"
                  min={0}
                  disabled={!canDiscount}
                  value={overallDiscount}
                  onChange={(e) => setOverallDiscount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right font-mono font-bold text-slate-900 disabled:bg-slate-100"
                />
              </div>

              {taxRate > 0 && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Tax ({taxRate}%)</span>
                  <span className="font-mono">{formatMoney(taxAmount, currency)}</span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                <span className="text-sm font-bold text-slate-900">Grand Total</span>
                <span className="font-mono text-xl font-extrabold text-indigo-700">{formatMoney(grandTotal, currency)}</span>
              </div>

              <button
                type="button"
                onClick={openCheckout}
                className="btn-tactile mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Checkout (F4)</span>
              </button>
            </div>
          </div>
        </div>

        {/* No-Scroll 2-Column Checkout Modal */}
        <Modal
          open={checkoutOpen}
          onClose={() => setCheckoutOpen(false)}
          title={`Complete ${
            counterMode === 'estimate'
              ? 'Estimate'
              : counterMode === 'job'
                ? 'Workshop / Service Job'
                : counterMode === 'booking'
                  ? 'Rental Booking'
                  : 'Sale'
          }`}
          subtitle="Press F8 to confirm or ESC to cancel"
          maxWidth="max-w-2xl"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Customer (Required for Udhaar)</label>
                  <button
                    type="button"
                    onClick={() => setQuickCustOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline"
                  >
                    <UserPlus className="h-3 w-3" /> Quick Add
                  </button>
                </div>

                {quickCustOpen && (
                  <div className="mb-2 flex gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-2">
                    <input
                      placeholder="Name *"
                      value={quickCustName}
                      onChange={(e) => setQuickCustName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      placeholder="Phone"
                      value={quickCustPhone}
                      onChange={(e) => setQuickCustPhone(e.target.value)}
                      className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => quickCustName.trim() && quickCustMutation.mutate()}
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white"
                    >
                      Save
                    </button>
                  </div>
                )}

                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank / JazzCash / EasyPaisa</option>
                    <option value="cod">Cash on Delivery</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Date</label>
                  <input
                    type="date"
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {counterMode === 'job' && (
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-indigo-50 p-2.5 text-xs">
                  <input
                    placeholder="Vehicle / Plate #"
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value)}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5"
                  />
                  <input
                    placeholder="Technician / Mechanic"
                    value={assignedStaff}
                    onChange={(e) => setAssignedStaff(e.target.value)}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5"
                  />
                  <select
                    value={jobStatus}
                    onChange={(e) => setJobStatus(e.target.value as 'pending' | 'in_progress' | 'ready' | 'completed')}
                    className="col-span-2 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="pending">Job Status: Pending</option>
                    <option value="in_progress">Job Status: In Progress</option>
                    <option value="ready">Job Status: Ready</option>
                    <option value="completed">Job Status: Completed</option>
                  </select>
                </div>
              )}

              {counterMode === 'booking' && (
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-indigo-50 p-2.5 text-xs">
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold text-indigo-900">Start Date</label>
                    <input
                      type="date"
                      value={rentalStart}
                      onChange={(e) => setRentalStart(e.target.value)}
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold text-indigo-900">Return Date</label>
                    <input
                      type="date"
                      value={rentalEnd}
                      onChange={(e) => setRentalEnd(e.target.value)}
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1"
                    />
                  </div>
                  <input
                    placeholder="CNIC / License #"
                    value={rentalIdNumber}
                    onChange={(e) => setRentalIdNumber(e.target.value)}
                    className="rounded-lg border border-indigo-200 bg-white px-2 py-1"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Security Deposit"
                    value={securityDeposit}
                    onChange={(e) => setSecurityDeposit(e.target.value)}
                    className="rounded-lg border border-indigo-200 bg-white px-2 py-1"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Note (Optional)</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Delivery, warranty, or Khata note..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-3 rounded-2xl bg-slate-50 p-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">Grand Total</span>
                  <span className="font-mono text-xl font-extrabold text-slate-900">{formatMoney(grandTotal, currency)}</span>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Amount Received</label>
                  <input
                    type="number"
                    min={0}
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-base font-bold text-slate-900"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAmountReceived(String(grandTotal))}
                      className="rounded-lg bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-200"
                    >
                      Exact
                    </button>
                    <button
                      type="button"
                      onClick={() => setAmountReceived('0')}
                      className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-200"
                    >
                      Full Udhaar
                    </button>
                    {QUICK_PKR_CHIPS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmountReceived(String(amt))}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {amt}
                      </button>
                    ))}
                  </div>
                </div>

                {changeGiven > 0 && (
                  <div className="flex justify-between rounded-xl bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900">
                    <span>Give Change</span>
                    <span className="font-mono">{formatMoney(changeGiven, currency)}</span>
                  </div>
                )}
                {pendingUdhaar > 0 && (
                  <div className="flex justify-between rounded-xl bg-rose-100 px-3 py-2 text-xs font-bold text-rose-900">
                    <span>Pending Udhaar (Khata)</span>
                    <span className="font-mono">{formatMoney(pendingUdhaar, currency)}</span>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="btn-tactile flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Cancel (ESC)
                </button>
                <button
                  type="button"
                  disabled={saleMutation.isPending}
                  onClick={submitCheckout}
                  className="btn-tactile flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saleMutation.isPending ? 'Saving...' : 'Complete (F8)'}
                </button>
              </div>
            </div>
          </div>
        </Modal>
      </div>

      {/* Instant Post-Sale Receipt Modal */}
      <Modal
        open={Boolean(completedSale)}
        onClose={() => setCompletedSale(null)}
        title={`Receipt & Print Layouts — ${completedSale?.bill_no || ''}`}
        maxWidth="max-w-4xl"
        printable
      >
        {completedSale && <ReceiptPrintView saleProp={completedSale} />}
      </Modal>
    </div>
  );
}

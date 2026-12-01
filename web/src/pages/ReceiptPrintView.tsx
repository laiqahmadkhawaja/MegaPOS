import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Copy, Printer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import type { Sale } from '../types';

export function ReceiptPrintView({ saleProp }: { saleProp?: Sale }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, currency } = useAuth();
  const { notify } = useToast();
  const [paper, setPaper] = useState<'58mm' | '80mm' | 'A4'>(user?.business?.paper_size || '80mm');

  const { data, isLoading } = useQuery({
    queryKey: ['sale', id],
    queryFn: () => apiRequest<{ sale: Sale }>(`/sales/${id}`),
    enabled: !saleProp && Boolean(id),
  });

  const sale = saleProp || data?.sale;
  if (isLoading || !sale) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading receipt...</div>;
  }

  const biz = user?.business;

  const copyShareText = async () => {
    const lines = [
      `*${biz?.name || 'MegaPOS'}*`,
      `Bill: ${sale.bill_no} (${sale.doc_type.toUpperCase()})`,
      `Date: ${formatDate(sale.sale_date)}`,
      `Customer: ${sale.customer_name}`,
      '---',
      ...(sale.items || []).map(
        (i) => `${i.product_name} x${i.qty} = ${formatMoney(i.line_total, currency)}`
      ),
      '---',
      `Total: ${formatMoney(sale.grand_total, currency)}`,
      `Paid: ${formatMoney(sale.amount_received, currency)}`,
      sale.pending_amount > 0 ? `Pending Udhaar: ${formatMoney(sale.pending_amount, currency)}` : '',
      biz?.thank_you_note || '',
    ]
      .filter(Boolean)
      .join('\n');

    await navigator.clipboard.writeText(lines);
    notify('Receipt summary copied for WhatsApp!', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        {!saleProp && (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {([
              { key: '58mm', label: '58mm Thermal' },
              { key: '80mm', label: '80mm Thermal' },
              { key: 'A4', label: 'A4 Invoice' },
            ] as const).map((sz) => (
              <button
                key={sz.key}
                type="button"
                onClick={() => setPaper(sz.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  paper === sz.key ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={copyShareText}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <Copy className="h-3.5 w-3.5" /> Share / Copy
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" /> Print ({paper})
          </button>
        </div>
      </div>

      {/* A4 Formal Invoice Layout */}
      {paper === 'A4' ? (
        <div className="print-only-sheet print-a4 mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-xs text-slate-800 shadow-sm">
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5">
            <div className="flex items-start gap-4">
              {biz?.logo_path && (
                <img src={biz.logo_path} alt={biz.name} className="h-16 w-16 rounded-xl border border-slate-200 object-contain p-1" />
              )}
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">{biz?.name || 'MegaPOS Shop'}</h2>
                {biz?.address && <p className="mt-1 text-xs text-slate-600">{biz.address}</p>}
                {biz?.phone && <p className="text-xs text-slate-600">Phone: {biz.phone}</p>}
              </div>
            </div>
            <div className="text-right">
              <span className="inline-block rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                {sale.doc_type === 'estimate' ? 'Quotation / Estimate' : sale.doc_type === 'booking' ? 'Rental Booking' : 'Sales Invoice'}
              </span>
              <div className="mt-2 text-sm font-bold text-slate-900">#{sale.bill_no}</div>
              <div className="text-xs text-slate-500">Date: {formatDate(sale.sale_date)}</div>
            </div>
          </div>

          <div className="my-5 grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bill To</div>
              <div className="mt-1 text-sm font-bold text-slate-900">{sale.customer_name}</div>
              {sale.customer_phone && <div className="text-xs text-slate-600">{sale.customer_phone}</div>}
              {sale.vehicle_no && <div className="text-xs font-semibold text-indigo-700">Vehicle: {sale.vehicle_no}</div>}
              {sale.rental_start_date && (
                <div className="text-xs text-slate-600">
                  Rental: {formatDate(sale.rental_start_date)} → {formatDate(sale.rental_end_date)} ({sale.book_days || 1}d)
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Payment Details</div>
              <div className="mt-1 text-xs font-semibold capitalize text-slate-800">
                Method: {sale.payment_method.replace('_', ' ')} ({sale.price_mode})
              </div>
              <div className="text-xs font-semibold uppercase text-slate-700">Status: {sale.payment_status}</div>
              {sale.sales_person && <div className="text-xs text-slate-500">Served by: {sale.sales_person}</div>}
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-200 text-xs">
            <thead>
              <tr className="bg-slate-900 text-left text-white">
                <th className="border border-slate-700 px-3 py-2">#</th>
                <th className="border border-slate-700 px-3 py-2">Item Description</th>
                <th className="border border-slate-700 px-3 py-2 text-center">Unit</th>
                <th className="border border-slate-700 px-3 py-2 text-right">Qty</th>
                <th className="border border-slate-700 px-3 py-2 text-right">Rate</th>
                <th className="border border-slate-700 px-3 py-2 text-right">Dis %</th>
                <th className="border border-slate-700 px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(sale.items || []).map((item, idx) => (
                <tr key={item.id ?? idx} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                  <td className="border border-slate-200 px-3 py-2 text-slate-500">{idx + 1}</td>
                  <td className="border border-slate-200 px-3 py-2 font-semibold text-slate-900">
                    {item.product_name}
                    {(item.serial_number || (item.warranty_months ?? 0) > 0 || item.batch_no) && (
                      <div className="mt-0.5 text-[10px] font-normal text-slate-500">
                        {item.serial_number ? `S/N: ${item.serial_number} ` : ''}
                        {(item.warranty_months ?? 0) > 0 ? `• ${item.warranty_months}m Warranty ` : ''}
                        {item.batch_no ? `• Batch: ${item.batch_no}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="border border-slate-200 px-3 py-2 text-center text-slate-600">{item.unit}</td>
                  <td className="border border-slate-200 px-3 py-2 text-right">{item.qty}</td>
                  <td className="border border-slate-200 px-3 py-2 text-right">{formatMoney(item.unit_price, currency)}</td>
                  <td className="border border-slate-200 px-3 py-2 text-right">{item.discount_percent > 0 ? `${item.discount_percent}%` : '—'}</td>
                  <td className="border border-slate-200 px-3 py-2 text-right font-bold text-slate-900">
                    {formatMoney(item.line_total, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 flex items-start justify-between gap-6">
            <div className="flex-1 space-y-2">
              {sale.note && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <span className="font-bold">Note: </span>{sale.note}
                </div>
              )}
              {biz?.qr_image_path && (
                <div className="inline-flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                  <img src={biz.qr_image_path} alt="Payment QR" className="h-20 w-20 object-contain" />
                  <div className="text-xs font-semibold text-slate-700">{biz.qr_title || 'Scan to Pay'}</div>
                </div>
              )}
            </div>

            <div className="w-64 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-semibold">{formatMoney(sale.subtotal, currency)}</span>
              </div>
              {sale.overall_discount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Overall Discount</span>
                  <span>- {formatMoney(sale.overall_discount, currency)}</span>
                </div>
              )}
              {sale.tax_amount > 0 && (
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>{formatMoney(sale.tax_amount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-extrabold text-slate-900">
                <span>Grand Total</span>
                <span>{formatMoney(sale.grand_total, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Paid</span>
                <span className="font-semibold text-emerald-700">{formatMoney(sale.amount_received, currency)}</span>
              </div>
              {sale.change_given > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Change</span>
                  <span>{formatMoney(sale.change_given, currency)}</span>
                </div>
              )}
              {sale.pending_amount > 0 && (
                <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-rose-700">
                  <span>Pending Udhaar</span>
                  <span>{formatMoney(sale.pending_amount, currency)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-10 flex items-end justify-between border-t border-slate-200 pt-4 text-[11px] text-slate-500">
            <div>
              <div className="font-semibold text-slate-700">{biz?.thank_you_note || 'Thank you for shopping with us!'}</div>
              <div>Powered by MegaPOS Cloud</div>
            </div>
            <div className="w-44 border-t border-slate-400 pt-1 text-center font-semibold text-slate-700">
              Authorized Signature
            </div>
          </div>
        </div>
      ) : (
        /* 58mm & 80mm Thermal Receipt Layouts */
        <div
          className={`print-only-sheet mx-auto rounded-2xl border border-slate-200 bg-white font-mono text-slate-900 shadow-sm ${
            paper === '58mm'
              ? 'print-58mm max-w-[235px] p-3 text-[10px]'
              : 'print-80mm max-w-[335px] p-5 text-[11px]'
          }`}
        >
          <div className="border-b border-dashed border-slate-400 pb-2.5 text-center">
            {biz?.logo_path && (
              <img src={biz.logo_path} alt={biz.name} className="mx-auto mb-1.5 h-10 w-10 object-contain" />
            )}
            <div className={`${paper === '58mm' ? 'text-xs' : 'text-sm'} font-bold uppercase`}>
              {biz?.name || 'MegaPOS Shop'}
            </div>
            {biz?.address && <div className="text-[10px] text-slate-600">{biz.address}</div>}
            {biz?.phone && <div className="text-[10px] text-slate-600">Tel: {biz.phone}</div>}
          </div>

          <div className="my-2 space-y-0.5 border-b border-dashed border-slate-400 pb-2">
            <div className="flex justify-between">
              <span>Bill#</span>
              <span className="font-bold">{sale.bill_no}</span>
            </div>
            <div className="flex justify-between">
              <span>Date</span>
              <span>{formatDate(sale.sale_date)}</span>
            </div>
            <div className="flex justify-between">
              <span>Party</span>
              <span className="font-semibold">{sale.customer_name}</span>
            </div>
            {sale.sales_person && (
              <div className="flex justify-between">
                <span>Cashier</span>
                <span>{sale.sales_person}</span>
              </div>
            )}
            {sale.vehicle_no && (
              <div className="flex justify-between">
                <span>Vehicle</span>
                <span className="font-bold">{sale.vehicle_no}</span>
              </div>
            )}
            {sale.rental_start_date && (
              <div className="flex justify-between">
                <span>Rental</span>
                <span>{formatDate(sale.rental_start_date)} → {formatDate(sale.rental_end_date)}</span>
              </div>
            )}
          </div>

          {paper === '58mm' ? (
            /* Stacked compact rows for narrow 58mm roll */
            <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-2">
              {(sale.items || []).map((item, idx) => (
                <div key={item.id ?? idx}>
                  <div className="font-semibold">{item.product_name}</div>
                  <div className="flex justify-between text-slate-700">
                    <span>
                      {item.qty} {item.unit} x {item.unit_price}
                      {item.discount_percent > 0 ? ` (-${item.discount_percent}%)` : ''}
                    </span>
                    <span className="font-bold">{item.line_total}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* 80mm 4-column thermal table */
            <table className="w-full border-b border-dashed border-slate-400 pb-2">
              <thead>
                <tr className="border-b border-slate-300 text-left">
                  <th className="py-1">Item</th>
                  <th className="py-1 text-right">Qty</th>
                  <th className="py-1 text-right">Rate</th>
                  <th className="py-1 text-right">Amt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dotted divide-slate-200">
                {(sale.items || []).map((item, idx) => (
                  <tr key={item.id ?? idx}>
                    <td className="py-1 pr-1 font-medium">
                      {item.product_name}
                      {item.discount_percent > 0 && <span className="ml-1 text-[9px]">(-{item.discount_percent}%)</span>}
                      {item.serial_number && <div className="text-[9px] text-slate-600">S/N: {item.serial_number}</div>}
                      {(item.warranty_months ?? 0) > 0 && <div className="text-[9px] text-slate-600">Warranty: {item.warranty_months}m</div>}
                    </td>
                    <td className="py-1 text-right">{item.qty}</td>
                    <td className="py-1 text-right">{item.unit_price}</td>
                    <td className="py-1 text-right font-bold">{item.line_total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="mt-2 space-y-1 border-b border-dashed border-slate-400 pb-2">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatMoney(sale.subtotal, currency)}</span>
            </div>
            {sale.overall_discount > 0 && (
              <div className="flex justify-between">
                <span>Discount</span>
                <span>-{formatMoney(sale.overall_discount, currency)}</span>
              </div>
            )}
            {sale.tax_amount > 0 && (
              <div className="flex justify-between">
                <span>Tax</span>
                <span>{formatMoney(sale.tax_amount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-300 pt-1 text-xs font-extrabold">
              <span>TOTAL</span>
              <span>{formatMoney(sale.grand_total, currency)}</span>
            </div>
            <div className="flex justify-between">
              <span>Paid ({sale.payment_method.replace('_', ' ')})</span>
              <span>{formatMoney(sale.amount_received, currency)}</span>
            </div>
            {sale.change_given > 0 && (
              <div className="flex justify-between">
                <span>Change</span>
                <span>{formatMoney(sale.change_given, currency)}</span>
              </div>
            )}
            {sale.pending_amount > 0 && (
              <div className="flex justify-between font-bold">
                <span>Pending Udhaar</span>
                <span>{formatMoney(sale.pending_amount, currency)}</span>
              </div>
            )}
          </div>

          {biz?.qr_image_path && (
            <div className="mt-2 border-b border-dashed border-slate-400 pb-2 text-center">
              {biz.qr_title && <div className="mb-1 font-semibold">{biz.qr_title}</div>}
              <img src={biz.qr_image_path} alt="Payment QR" className="mx-auto h-20 w-20 object-contain" />
            </div>
          )}

          <div className="mt-2.5 text-center text-[10px]">
            <div className="font-semibold">{biz?.thank_you_note || 'Thank you for shopping with us!'}</div>
            <div className="mt-0.5 text-slate-500">Powered by MegaPOS</div>
          </div>
        </div>
      )}
    </div>
  );
}

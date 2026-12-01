<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\CashShift;
use App\Models\Customer;
use App\Models\CustomerTransaction;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Atomic transaction service for POS sales, estimates, service jobs, rentals, and returns.
 */
class SaleService
{
    public function __construct(
        private readonly InventoryService $inventory,
        private readonly LedgerService $ledger,
    ) {}

    public function create(User $user, Branch $branch, array $payload): Sale
    {
        return DB::transaction(function () use ($user, $branch, $payload) {
            $business = $user->business;
            $docType = $payload['doc_type'] ?? 'sale';
            $priceMode = $payload['price_mode'] ?? 'retail';
            $saleDate = $payload['sale_date'] ?? now()->toDateString();

            $customer = ! empty($payload['customer_id'])
                ? Customer::query()->where('business_id', $business->id)->findOrFail($payload['customer_id'])
                : null;

            [$preparedItems, $subtotal, $totalUnits, $itemsProfit, $productTypes] = $this->prepareItems(
                $business->id,
                $payload['items'],
                $priceMode
            );

            $overallDiscount = round((float) ($payload['overall_discount'] ?? 0), 2);
            $taxRate = isset($payload['tax_rate']) ? (float) $payload['tax_rate'] : (float) $business->tax_rate;
            $taxable = max(0, $subtotal - $overallDiscount);
            $taxAmount = round($taxable * ($taxRate / 100), 2);
            $grandTotal = round($taxable + $taxAmount, 2);
            $totalProfit = round($itemsProfit - $overallDiscount, 2);

            $amountReceived = round((float) ($payload['amount_received'] ?? $grandTotal), 2);
            $changeGiven = $amountReceived > $grandTotal ? round($amountReceived - $grandTotal, 2) : 0.0;
            $appliedPaid = min($amountReceived, $grandTotal);
            $pendingAmount = round(max(0, $grandTotal - $appliedPaid), 2);

            if ($docType !== 'estimate' && $pendingAmount > 0 && ! $customer) {
                throw ValidationException::withMessages([
                    'customer_id' => ['Please select a customer for partial or Udhaar (credit) sales.'],
                ]);
            }

            $paymentStatus = $pendingAmount <= 0 ? 'paid' : ($appliedPaid > 0 ? 'partial' : 'pending');

            $prefix = match ($docType) {
                'estimate' => 'EST',
                'booking' => 'BKG',
                default => ! empty($payload['vehicle_no']) || ! empty($payload['job_status']) ? 'JOB' : 'INV',
            };

            $openShift = CashShift::query()
                ->where('branch_id', $branch->id)
                ->where('status', 'open')
                ->latest('id')
                ->first();

            $sale = Sale::create([
                'uuid' => $payload['uuid'] ?? (string) Str::uuid(),
                'business_id' => $business->id,
                'branch_id' => $branch->id,
                'customer_id' => $customer?->id,
                'created_by' => $user->id,
                'shift_id' => $openShift?->id,
                'doc_type' => $docType,
                'price_mode' => $priceMode,
                'bill_no' => $payload['bill_no'] ?? ($prefix . '-' . strtoupper(Str::random(6))),
                'customer_name' => $customer?->name ?? ($payload['customer_name'] ?? 'Walk-in Customer'),
                'customer_phone' => $customer?->phone ?? ($payload['customer_phone'] ?? null),
                'sales_person' => $payload['sales_person'] ?? $business->default_sales_person ?? $user->name,
                'vehicle_no' => $payload['vehicle_no'] ?? null,
                'assigned_staff' => $payload['assigned_staff'] ?? null,
                'job_status' => $payload['job_status'] ?? null,
                'total_items' => count($preparedItems),
                'total_units' => $totalUnits,
                'subtotal' => $subtotal,
                'overall_discount' => $overallDiscount,
                'tax_amount' => $taxAmount,
                'grand_total' => $grandTotal,
                'amount_received' => $amountReceived,
                'change_given' => $changeGiven,
                'pending_amount' => $pendingAmount,
                'total_profit' => $totalProfit,
                'payment_method' => $payload['payment_method'] ?? 'cash',
                'payment_status' => $paymentStatus,
                'sale_date' => $saleDate,
                'rental_start_date' => $payload['rental_start_date'] ?? null,
                'rental_end_date' => $payload['rental_end_date'] ?? null,
                'book_days' => $payload['book_days'] ?? null,
                'rental_id_number' => $payload['rental_id_number'] ?? null,
                'security_deposit' => round((float) ($payload['security_deposit'] ?? 0), 2),
                'rental_status' => $docType === 'booking' ? ($payload['rental_status'] ?? 'active') : null,
                'converted_from_id' => $payload['converted_from_id'] ?? null,
                'note' => $payload['note'] ?? null,
            ]);

            foreach ($preparedItems as $item) {
                $sale->items()->create($item);

                $isService = ($productTypes[$item['product_id'] ?? 0] ?? 'product') === 'service';
                if ($docType !== 'estimate' && ! $isService && ! empty($item['product_id'])) {
                    $this->inventory->adjustStock(
                        productId: $item['product_id'],
                        businessId: $business->id,
                        branchId: $branch->id,
                        qtyDelta: -$item['qty'],
                        movementType: 'sale',
                        unitCost: $item['unit_cost'],
                        referenceType: 'sale',
                        referenceId: $sale->id,
                        note: "Sale {$sale->bill_no}",
                        userId: $user->id,
                        allowNegative: (bool) $business->allow_negative_stock,
                    );
                }
            }

            if ($docType !== 'estimate' && $customer && $pendingAmount > 0) {
                $this->ledger->recordTransaction('customer', [
                    'business_id' => $business->id,
                    'branch_id' => $branch->id,
                    'customer_id' => $customer->id,
                    'sale_id' => $sale->id,
                    'type' => 'sale_due',
                    'amount' => $pendingAmount,
                    'payment_method' => $sale->payment_method,
                    'note' => "Pending balance from {$sale->bill_no}",
                    'transaction_date' => $saleDate,
                    'created_by' => $user->id,
                ]);
            }

            return $sale->load(['items', 'customer', 'branch']);
        });
    }

    public function processReturn(User $user, Sale $sale, array $payload): SaleReturn
    {
        if ($sale->doc_type === 'estimate') {
            throw ValidationException::withMessages(['sale' => ['Estimates cannot be returned.']]);
        }

        return DB::transaction(function () use ($user, $sale, $payload) {
            $sale->loadMissing('items');
            $saleItemsById = $sale->items->keyBy('id');

            $returnLines = [];
            $totalRefund = 0.0;

            foreach ($payload['items'] as $reqItem) {
                /** @var SaleItem|null $saleItem */
                $saleItem = $saleItemsById->get((int) $reqItem['sale_item_id']);
                if (! $saleItem) {
                    throw ValidationException::withMessages(['items' => ['Invalid sale item selected for return.']]);
                }

                $returnQty = round((float) $reqItem['qty'], 3);
                $remainingReturnable = round((float) $saleItem->qty - (float) $saleItem->returned_qty, 3);
                if ($returnQty <= 0 || $returnQty > $remainingReturnable) {
                    throw ValidationException::withMessages([
                        'items' => ["Return quantity for {$saleItem->product_name} exceeds returnable quantity ({$remainingReturnable})."],
                    ]);
                }

                $unitEffective = $saleItem->qty > 0 ? round((float) $saleItem->line_total / (float) $saleItem->qty, 2) : (float) $saleItem->unit_price;
                $lineRefund = round($returnQty * $unitEffective, 2);
                $totalRefund += $lineRefund;

                $saleItem->increment('returned_qty', $returnQty);

                if ($saleItem->product_id) {
                    $product = Product::query()->where('business_id', $sale->business_id)->find($saleItem->product_id);
                    if ($product && $product->item_type !== 'service') {
                        $this->inventory->adjustStock(
                            productId: $product->id,
                            businessId: $sale->business_id,
                            branchId: $sale->branch_id,
                            qtyDelta: $returnQty,
                            movementType: 'return',
                            unitCost: (float) $saleItem->unit_cost,
                            referenceType: 'sale_return',
                            referenceId: $sale->id,
                            note: "Return from {$sale->bill_no}",
                            userId: $user->id,
                            allowNegative: true,
                        );
                    }
                }

                $returnLines[] = [
                    'sale_item_id' => $saleItem->id,
                    'product_id' => $saleItem->product_id,
                    'product_name' => $saleItem->product_name,
                    'qty' => $returnQty,
                    'unit_price' => $unitEffective,
                    'line_refund' => $lineRefund,
                ];
            }

            $refundMethod = $payload['refund_method'] ?? 'cash';
            if ($refundMethod === 'khata_adjustment' && ! $sale->customer_id) {
                throw ValidationException::withMessages([
                    'refund_method' => ['Khata adjustment requires a named customer on the original sale.'],
                ]);
            }

            $saleReturn = SaleReturn::create([
                'business_id' => $sale->business_id,
                'branch_id' => $sale->branch_id,
                'sale_id' => $sale->id,
                'customer_id' => $sale->customer_id,
                'created_by' => $user->id,
                'return_no' => 'RET-' . strtoupper(Str::random(6)),
                'total_refund' => round($totalRefund, 2),
                'refund_method' => $refundMethod,
                'reason' => $payload['reason'] ?? null,
                'return_date' => $payload['return_date'] ?? now()->toDateString(),
            ]);

            foreach ($returnLines as $line) {
                $saleReturn->items()->create($line);
            }

            if ($refundMethod === 'khata_adjustment' && $sale->customer_id) {
                $this->ledger->recordTransaction('customer', [
                    'business_id' => $sale->business_id,
                    'branch_id' => $sale->branch_id,
                    'customer_id' => $sale->customer_id,
                    'sale_id' => $sale->id,
                    'type' => 'adjustment',
                    'amount' => -round($totalRefund, 2),
                    'payment_method' => 'khata_adjustment',
                    'note' => "Return Credit {$saleReturn->return_no} ({$sale->bill_no})",
                    'transaction_date' => $saleReturn->return_date,
                    'created_by' => $user->id,
                ]);
            }

            return $saleReturn->load(['items', 'sale', 'customer']);
        });
    }

    public function convertEstimateToSale(User $user, Sale $estimate, array $overrides = []): Sale
    {
        if ($estimate->doc_type !== 'estimate') {
            throw ValidationException::withMessages([
                'doc_type' => ['Only estimates can be converted into a sale.'],
            ]);
        }

        $estimate->loadMissing('items');
        $branch = Branch::query()->where('business_id', $user->business_id)->findOrFail($estimate->branch_id);

        return $this->create($user, $branch, [
            'doc_type' => 'sale',
            'price_mode' => $estimate->price_mode,
            'customer_id' => $overrides['customer_id'] ?? $estimate->customer_id,
            'customer_name' => $estimate->customer_name,
            'customer_phone' => $estimate->customer_phone,
            'sales_person' => $estimate->sales_person,
            'vehicle_no' => $estimate->vehicle_no,
            'assigned_staff' => $estimate->assigned_staff,
            'overall_discount' => $overrides['overall_discount'] ?? $estimate->overall_discount,
            'amount_received' => $overrides['amount_received'] ?? $estimate->grand_total,
            'payment_method' => $overrides['payment_method'] ?? $estimate->payment_method,
            'sale_date' => now()->toDateString(),
            'converted_from_id' => $estimate->id,
            'note' => $overrides['note'] ?? $estimate->note,
            'items' => $estimate->items->map(fn ($item) => [
                'product_id' => $item->product_id,
                'product_name' => $item->product_name,
                'barcode' => $item->barcode,
                'serial_number' => $item->serial_number,
                'warranty_months' => $item->warranty_months,
                'batch_no' => $item->batch_no,
                'unit' => $item->unit,
                'qty' => $item->qty,
                'unit_price' => $item->unit_price,
                'discount_percent' => $item->discount_percent,
            ])->all(),
        ]);
    }

    public function void(User $user, Sale $sale): void
    {
        DB::transaction(function () use ($user, $sale) {
            $sale->loadMissing('items');

            if ($sale->doc_type !== 'estimate') {
                foreach ($sale->items as $item) {
                    if ($item->product_id) {
                        $product = Product::query()->where('business_id', $sale->business_id)->find($item->product_id);
                        if ($product && $product->item_type !== 'service') {
                            $this->inventory->adjustStock(
                                productId: $item->product_id,
                                businessId: $sale->business_id,
                                branchId: $sale->branch_id,
                                qtyDelta: max(0, (float) $item->qty - (float) $item->returned_qty),
                                movementType: 'void',
                                unitCost: (float) $item->unit_cost,
                                referenceType: 'sale_void',
                                referenceId: $sale->id,
                                note: "Voided {$sale->bill_no}",
                                userId: $user->id,
                                allowNegative: true,
                            );
                        }
                    }
                }

                CustomerTransaction::query()
                    ->where('business_id', $sale->business_id)
                    ->where('sale_id', $sale->id)
                    ->delete();
            }

            $sale->delete();
        });
    }

    /** @return array{0: list<array>, 1: float, 2: float, 3: float, 4: array<int, string>} */
    private function prepareItems(int $businessId, array $rawItems, string $priceMode): array
    {
        $productIds = collect($rawItems)->pluck('product_id')->filter()->unique()->values();
        $products = Product::query()
            ->where('business_id', $businessId)
            ->whereIn('id', $productIds)
            ->get()
            ->keyBy('id');

        $prepared = [];
        $subtotal = 0.0;
        $totalUnits = 0.0;
        $itemsProfit = 0.0;
        $productTypes = [];

        foreach ($rawItems as $raw) {
            $product = ! empty($raw['product_id']) ? $products->get((int) $raw['product_id']) : null;
            if ($product) {
                $productTypes[$product->id] = $product->item_type ?? 'product';
            }

            $qty = round((float) $raw['qty'], 3);
            $defaultPrice = $product
                ? ($priceMode === 'wholesale' ? (float) $product->wholesale_price : (float) $product->sale_price)
                : 0.0;
            $unitPrice = round((float) ($raw['unit_price'] ?? $defaultPrice), 2);
            $unitCost = round((float) ($product?->purchase_price ?? ($raw['unit_cost'] ?? 0)), 2);
            $discountPercent = round((float) ($raw['discount_percent'] ?? $product?->default_discount_percent ?? 0), 2);

            $gross = $qty * $unitPrice;
            $lineTotal = round($gross - ($gross * ($discountPercent / 100)), 2);
            $lineProfit = round($lineTotal - ($qty * $unitCost), 2);

            $subtotal += $lineTotal;
            $totalUnits += $qty;
            $itemsProfit += $lineProfit;

            $prepared[] = [
                'product_id' => $product?->id,
                'product_name' => $product?->name ?? ($raw['product_name'] ?? 'Custom Item'),
                'barcode' => $product?->barcode ?? ($raw['barcode'] ?? null),
                'serial_number' => $raw['serial_number'] ?? null,
                'warranty_months' => (int) ($raw['warranty_months'] ?? $product?->warranty_months ?? 0),
                'batch_no' => $raw['batch_no'] ?? $product?->batch_no ?? null,
                'unit' => $product?->unit ?? ($raw['unit'] ?? 'Pcs'),
                'qty' => $qty,
                'unit_cost' => $unitCost,
                'unit_price' => $unitPrice,
                'discount_percent' => $discountPercent,
                'line_total' => $lineTotal,
                'line_profit' => $lineProfit,
            ];
        }

        return [$prepared, round($subtotal, 2), round($totalUnits, 3), round($itemsProfit, 2), $productTypes];
    }
}

<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Supplier;
use App\Models\SupplierTransaction;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Atomic transaction service for supplier purchases, restocking, and purchase estimates.
 */
class PurchaseService
{
    public function __construct(
        private readonly InventoryService $inventory,
        private readonly LedgerService $ledger,
    ) {}

    public function create(User $user, Branch $branch, array $payload): Purchase
    {
        return DB::transaction(function () use ($user, $branch, $payload) {
            $businessId = $user->business_id;
            $docType = $payload['doc_type'] ?? 'purchase';
            $purchaseDate = $payload['purchase_date'] ?? now()->toDateString();

            $supplier = ! empty($payload['supplier_id'])
                ? Supplier::query()->where('business_id', $businessId)->findOrFail($payload['supplier_id'])
                : null;

            $productIds = collect($payload['items'])->pluck('product_id')->filter()->unique()->values();
            $products = Product::query()
                ->where('business_id', $businessId)
                ->whereIn('id', $productIds)
                ->get()
                ->keyBy('id');

            $prepared = [];
            $subtotal = 0.0;
            $totalUnits = 0.0;

            foreach ($payload['items'] as $raw) {
                $product = ! empty($raw['product_id']) ? $products->get((int) $raw['product_id']) : null;
                $qty = round((float) $raw['qty'], 3);
                $unitCost = round((float) ($raw['unit_cost'] ?? $product?->purchase_price ?? 0), 2);
                $discountPercent = round((float) ($raw['discount_percent'] ?? 0), 2);
                $gross = $qty * $unitCost;
                $lineTotal = round($gross - ($gross * ($discountPercent / 100)), 2);

                $subtotal += $lineTotal;
                $totalUnits += $qty;

                $prepared[] = [
                    'product_id' => $product?->id,
                    'product_name' => $product?->name ?? ($raw['product_name'] ?? 'Stock Item'),
                    'barcode' => $product?->barcode ?? ($raw['barcode'] ?? null),
                    'unit' => $product?->unit ?? ($raw['unit'] ?? 'Pcs'),
                    'qty' => $qty,
                    'unit_cost' => $unitCost,
                    'discount_percent' => $discountPercent,
                    'line_total' => $lineTotal,
                ];
            }

            $overallDiscount = round((float) ($payload['overall_discount'] ?? 0), 2);
            $grandTotal = round(max(0, $subtotal - $overallDiscount), 2);
            $amountPaid = round((float) ($payload['amount_paid'] ?? $grandTotal), 2);
            $appliedPaid = min($amountPaid, $grandTotal);
            $pendingAmount = round(max(0, $grandTotal - $appliedPaid), 2);

            if ($docType !== 'estimate' && $pendingAmount > 0 && ! $supplier) {
                throw ValidationException::withMessages([
                    'supplier_id' => ['Please select a supplier for partial or credit purchases.'],
                ]);
            }

            $paymentStatus = $pendingAmount <= 0 ? 'paid' : ($appliedPaid > 0 ? 'partial' : 'pending');
            $prefix = $docType === 'estimate' ? 'PEST' : 'PUR';

            $purchase = Purchase::create([
                'uuid' => $payload['uuid'] ?? (string) Str::uuid(),
                'business_id' => $businessId,
                'branch_id' => $branch->id,
                'supplier_id' => $supplier?->id,
                'created_by' => $user->id,
                'doc_type' => $docType,
                'bill_no' => $payload['bill_no'] ?? ($prefix . '-' . strtoupper(Str::random(6))),
                'supplier_name' => $supplier?->name ?? ($payload['supplier_name'] ?? 'Walk-in Supplier'),
                'supplier_phone' => $supplier?->phone ?? ($payload['supplier_phone'] ?? null),
                'total_items' => count($prepared),
                'total_units' => round($totalUnits, 3),
                'subtotal' => round($subtotal, 2),
                'overall_discount' => $overallDiscount,
                'grand_total' => $grandTotal,
                'amount_paid' => $appliedPaid,
                'pending_amount' => $pendingAmount,
                'payment_method' => $payload['payment_method'] ?? 'cash',
                'payment_status' => $paymentStatus,
                'purchase_date' => $purchaseDate,
                'converted_from_id' => $payload['converted_from_id'] ?? null,
                'note' => $payload['note'] ?? null,
            ]);

            foreach ($prepared as $item) {
                $purchase->items()->create($item);

                if ($docType !== 'estimate' && ! empty($item['product_id'])) {
                    Product::query()->where('id', $item['product_id'])->update([
                        'purchase_price' => $item['unit_cost'],
                    ]);

                    $this->inventory->adjustStock(
                        productId: $item['product_id'],
                        businessId: $businessId,
                        branchId: $branch->id,
                        qtyDelta: $item['qty'],
                        movementType: 'purchase',
                        unitCost: $item['unit_cost'],
                        referenceType: 'purchase',
                        referenceId: $purchase->id,
                        note: "Purchase {$purchase->bill_no}",
                        userId: $user->id,
                        allowNegative: true,
                    );
                }
            }

            if ($docType !== 'estimate' && $supplier && $pendingAmount > 0) {
                $this->ledger->recordTransaction('supplier', [
                    'business_id' => $businessId,
                    'branch_id' => $branch->id,
                    'supplier_id' => $supplier->id,
                    'purchase_id' => $purchase->id,
                    'type' => 'purchase_due',
                    'amount' => $pendingAmount,
                    'payment_method' => $purchase->payment_method,
                    'note' => "Pending payable from {$purchase->bill_no}",
                    'transaction_date' => $purchaseDate,
                    'created_by' => $user->id,
                ]);
            }

            return $purchase->load(['items', 'supplier', 'branch']);
        });
    }

    public function void(User $user, Purchase $purchase): void
    {
        DB::transaction(function () use ($user, $purchase) {
            $purchase->loadMissing('items');

            if ($purchase->doc_type !== 'estimate') {
                foreach ($purchase->items as $item) {
                    if ($item->product_id) {
                        $this->inventory->adjustStock(
                            productId: $item->product_id,
                            businessId: $purchase->business_id,
                            branchId: $purchase->branch_id,
                            qtyDelta: -(float) $item->qty,
                            movementType: 'void',
                            unitCost: (float) $item->unit_cost,
                            referenceType: 'purchase_void',
                            referenceId: $purchase->id,
                            note: "Voided {$purchase->bill_no}",
                            userId: $user->id,
                            allowNegative: true,
                        );
                    }
                }

                SupplierTransaction::query()
                    ->where('business_id', $purchase->business_id)
                    ->where('purchase_id', $purchase->id)
                    ->delete();
            }

            $purchase->delete();
        });
    }
}

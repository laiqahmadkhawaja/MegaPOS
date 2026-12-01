<?php

namespace App\Services;

use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Validation\ValidationException;

/**
 * Handles locked stock updates and immutable StockMovement ledger logging.
 */
class InventoryService
{
    public function adjustStock(
        int $productId,
        int $businessId,
        int $branchId,
        float $qtyDelta,
        string $movementType,
        ?float $unitCost = null,
        ?string $referenceType = null,
        ?int $referenceId = null,
        ?string $note = null,
        ?int $userId = null,
        bool $allowNegative = false
    ): StockMovement {
        /** @var Product $product */
        $product = Product::query()
            ->where('business_id', $businessId)
            ->lockForUpdate()
            ->findOrFail($productId);

        $before = (float) $product->stock_qty;
        $after = round($before + $qtyDelta, 3);

        if (! $allowNegative && $after < 0) {
            throw ValidationException::withMessages([
                'items' => ["Insufficient stock for {$product->name}. Available: {$before}"],
            ]);
        }

        $product->update(['stock_qty' => $after]);

        return StockMovement::create([
            'business_id' => $businessId,
            'branch_id' => $branchId,
            'product_id' => $product->id,
            'movement_type' => $movementType,
            'qty_delta' => $qtyDelta,
            'stock_before' => $before,
            'stock_after' => $after,
            'unit_cost' => $unitCost ?? (float) $product->purchase_price,
            'reference_type' => $referenceType,
            'reference_id' => $referenceId,
            'note' => $note,
            'created_by' => $userId,
        ]);
    }
}

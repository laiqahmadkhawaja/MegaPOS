<?php

namespace App\Support;

use App\Models\Product;
use App\Models\Sale;
use App\Models\User;

/**
 * Centralizes response serialization and cost-price/profit redaction by permission.
 */
final class ApiSerializer
{
    public static function product(Product $product, User $user): array
    {
        $data = $product->toArray();
        if (! $user->hasPermission(Permission::VIEW_COST_PRICE)) {
            unset($data['purchase_price']);
        }
        return $data;
    }

    public static function sale(Sale $sale, User $user): array
    {
        $data = $sale->toArray();
        if (! $user->hasPermission(Permission::VIEW_COST_PRICE)) {
            unset($data['total_profit']);
            if (isset($data['items']) && is_array($data['items'])) {
                $data['items'] = array_map(function (array $item): array {
                    unset($item['unit_cost'], $item['line_profit']);
                    return $item;
                }, $data['items']);
            }
        }
        return $data;
    }
}

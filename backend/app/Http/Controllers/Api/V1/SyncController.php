<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\Supplier;
use App\Services\PurchaseService;
use App\Services\SaleService;
use App\Support\TenantContext;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Incremental pull/push endpoints enabling future React Native/Flutter offline SQLite sync.
 */
class SyncController extends Controller
{
    public function pull(Request $request): JsonResponse
    {
        $since = $request->query('since')
            ? Carbon::parse($request->query('since'))
            : Carbon::createFromTimestamp(0);

        $changes = [
            'categories' => ProductCategory::withTrashed()->where('updated_at', '>=', $since)->get(),
            'products' => Product::withTrashed()->where('updated_at', '>=', $since)->get(),
            'customers' => Customer::withTrashed()->where('updated_at', '>=', $since)->get(),
            'suppliers' => Supplier::withTrashed()->where('updated_at', '>=', $since)->get(),
            'sales' => Sale::withTrashed()->with('items')->where('updated_at', '>=', $since)->get(),
            'purchases' => Purchase::withTrashed()->with('items')->where('updated_at', '>=', $since)->get(),
            'expense_categories' => ExpenseCategory::withTrashed()->where('updated_at', '>=', $since)->get(),
            'expenses' => Expense::withTrashed()->where('updated_at', '>=', $since)->get(),
        ];

        return response()->json([
            'server_time' => now()->toIso8601String(),
            'changes' => $changes,
        ]);
    }

    public function push(Request $request, SaleService $saleService, PurchaseService $purchaseService): JsonResponse
    {
        $validated = $request->validate([
            'sales' => ['sometimes', 'array'],
            'purchases' => ['sometimes', 'array'],
        ]);

        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $syncedSales = [];
        foreach ($validated['sales'] ?? [] as $salePayload) {
            if (! empty($salePayload['uuid'])) {
                $existing = Sale::withTrashed()->where('uuid', $salePayload['uuid'])->first();
                if ($existing) {
                    $syncedSales[] = ['uuid' => $existing->uuid, 'id' => $existing->id, 'status' => 'already_synced'];
                    continue;
                }
            }
            $created = $saleService->create($user, $branch, $salePayload);
            $syncedSales[] = ['uuid' => $created->uuid, 'id' => $created->id, 'status' => 'synced'];
        }

        $syncedPurchases = [];
        foreach ($validated['purchases'] ?? [] as $purchasePayload) {
            if (! empty($purchasePayload['uuid'])) {
                $existing = Purchase::withTrashed()->where('uuid', $purchasePayload['uuid'])->first();
                if ($existing) {
                    $syncedPurchases[] = ['uuid' => $existing->uuid, 'id' => $existing->id, 'status' => 'already_synced'];
                    continue;
                }
            }
            $created = $purchaseService->create($user, $branch, $purchasePayload);
            $syncedPurchases[] = ['uuid' => $created->uuid, 'id' => $created->id, 'status' => 'synced'];
        }

        return response()->json([
            'server_time' => now()->toIso8601String(),
            'sales' => $syncedSales,
            'purchases' => $syncedPurchases,
        ]);
    }
}

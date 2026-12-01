<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Purchase;
use App\Services\PurchaseService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Manages supplier purchases, restocking bills, and purchase estimates.
 */
class PurchaseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $branch = TenantContext::resolveBranch($request, $request->user());

        $query = Purchase::query()
            ->where('branch_id', $branch->id)
            ->with(['items', 'supplier:id,name,phone']);

        if ($docType = $request->query('doc_type')) {
            $query->where('doc_type', $docType);
        }
        if ($from = $request->query('from')) {
            $query->whereDate('purchase_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $query->whereDate('purchase_date', '<=', $to);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('bill_no', 'like', "%{$search}%")
                    ->orWhere('supplier_name', 'like', "%{$search}%");
            });
        }

        $purchases = $query->latest('id')->get();

        return response()->json([
            'purchases' => $purchases,
            'summary' => [
                'total_purchase' => round($purchases->sum('grand_total'), 2),
                'total_paid' => round($purchases->sum('amount_paid'), 2),
                'total_pending' => round($purchases->sum('pending_amount'), 2),
                'total_units' => round($purchases->sum('total_units'), 3),
            ],
        ]);
    }

    public function store(Request $request, PurchaseService $service): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $validated = $request->validate([
            'uuid' => ['nullable', 'uuid'],
            'doc_type' => ['sometimes', 'in:purchase,estimate'],
            'supplier_id' => ['nullable', 'integer'],
            'supplier_name' => ['nullable', 'string', 'max:120'],
            'supplier_phone' => ['nullable', 'string', 'max:50'],
            'overall_discount' => ['nullable', 'numeric', 'min:0'],
            'amount_paid' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'string', 'max:40'],
            'purchase_date' => ['nullable', 'date'],
            'note' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['nullable', 'integer'],
            'items.*.product_name' => ['nullable', 'string', 'max:150'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0'],
            'items.*.discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ]);

        $purchase = $service->create($user, $branch, $validated);
        return response()->json(['purchase' => $purchase], 201);
    }

    public function show(Purchase $purchase): JsonResponse
    {
        return response()->json(['purchase' => $purchase->load(['items', 'supplier', 'branch'])]);
    }

    public function destroy(Request $request, Purchase $purchase, PurchaseService $service): JsonResponse
    {
        $service->void($request->user(), $purchase);
        return response()->json(['message' => 'Purchase voided and stock reversed.']);
    }
}

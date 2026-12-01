<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Services\SaleService;
use App\Support\ApiSerializer;
use App\Support\Permission;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Manages POS sales, estimates, workshop jobs, rental bookings, and sale returns.
 */
class SaleController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $query = Sale::query()
            ->where('branch_id', $branch->id)
            ->with(['items', 'customer:id,name,phone']);

        if ($docType = $request->query('doc_type')) {
            $query->where('doc_type', $docType);
        }
        if ($status = $request->query('payment_status')) {
            $query->where('payment_status', $status);
        }
        if ($request->boolean('has_job')) {
            $query->whereNotNull('job_status');
        }
        if ($from = $request->query('from')) {
            $query->whereDate('sale_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $query->whereDate('sale_date', '<=', $to);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('bill_no', 'like', "%{$search}%")
                    ->orWhere('customer_name', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhere('vehicle_no', 'like', "%{$search}%");
            });
        }

        $sales = $query->latest('id')->get();
        $canViewCost = $user->hasPermission(Permission::VIEW_COST_PRICE);

        return response()->json([
            'sales' => $sales->map(fn (Sale $s) => ApiSerializer::sale($s, $user)),
            'summary' => [
                'total_sales' => round($sales->sum('grand_total'), 2),
                'total_paid' => round($sales->sum(fn ($s) => max(0, $s->grand_total - $s->pending_amount)), 2),
                'total_pending' => round($sales->sum('pending_amount'), 2),
                'total_units' => round($sales->sum('total_units'), 3),
                'total_profit' => $canViewCost ? round($sales->sum('total_profit'), 2) : null,
            ],
        ]);
    }

    public function store(Request $request, SaleService $service): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $validated = $request->validate([
            'uuid' => ['nullable', 'uuid'],
            'doc_type' => ['sometimes', 'in:sale,estimate,booking'],
            'price_mode' => ['sometimes', 'in:retail,wholesale'],
            'customer_id' => ['nullable', 'integer'],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:50'],
            'sales_person' => ['nullable', 'string', 'max:120'],
            'vehicle_no' => ['nullable', 'string', 'max:64'],
            'assigned_staff' => ['nullable', 'string', 'max:100'],
            'job_status' => ['nullable', 'in:pending,in_progress,ready,completed'],
            'overall_discount' => ['nullable', 'numeric', 'min:0'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'amount_received' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'string', 'max:40'],
            'sale_date' => ['nullable', 'date'],
            'rental_start_date' => ['nullable', 'date'],
            'rental_end_date' => ['nullable', 'date'],
            'book_days' => ['nullable', 'integer', 'min:1'],
            'rental_id_number' => ['nullable', 'string', 'max:64'],
            'security_deposit' => ['nullable', 'numeric', 'min:0'],
            'rental_status' => ['nullable', 'in:booked,active,returned'],
            'note' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['nullable', 'integer'],
            'items.*.product_name' => ['nullable', 'string', 'max:150'],
            'items.*.serial_number' => ['nullable', 'string', 'max:100'],
            'items.*.warranty_months' => ['nullable', 'integer', 'min:0', 'max:120'],
            'items.*.batch_no' => ['nullable', 'string', 'max:64'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ]);

        if (! empty($validated['overall_discount']) && ! $user->hasPermission(Permission::APPLY_DISCOUNT)) {
            return response()->json(['message' => 'You do not have permission to apply discounts.'], 403);
        }

        $sale = $service->create($user, $branch, $validated);
        return response()->json(['sale' => ApiSerializer::sale($sale, $user)], 201);
    }

    public function show(Request $request, Sale $sale): JsonResponse
    {
        $sale->load(['items', 'customer', 'branch', 'returns.items']);
        return response()->json(['sale' => ApiSerializer::sale($sale, $request->user())]);
    }

    public function updateStatus(Request $request, Sale $sale): JsonResponse
    {
        $validated = $request->validate([
            'job_status' => ['nullable', 'in:pending,in_progress,ready,completed'],
            'rental_status' => ['nullable', 'in:booked,active,returned'],
        ]);

        if (isset($validated['rental_status']) && $validated['rental_status'] === 'returned' && ! $sale->returned_at) {
            $validated['returned_at'] = now();
        }

        $sale->update($validated);
        return response()->json(['sale' => ApiSerializer::sale($sale->fresh(['items', 'customer', 'branch']), $request->user())]);
    }

    public function convertEstimate(Request $request, Sale $sale, SaleService $service): JsonResponse
    {
        $validated = $request->validate([
            'amount_received' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'string', 'max:40'],
            'customer_id' => ['nullable', 'integer'],
            'overall_discount' => ['nullable', 'numeric', 'min:0'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $converted = $service->convertEstimateToSale($request->user(), $sale, $validated);
        return response()->json(['sale' => ApiSerializer::sale($converted, $request->user())], 201);
    }

    public function returns(Request $request): JsonResponse
    {
        $branch = TenantContext::resolveBranch($request, $request->user());
        $returns = SaleReturn::query()
            ->where('branch_id', $branch->id)
            ->with(['items', 'sale:id,bill_no', 'customer:id,name'])
            ->latest('id')
            ->get();

        return response()->json([
            'returns' => $returns,
            'total_refund' => round($returns->sum('total_refund'), 2),
        ]);
    }

    public function storeReturn(Request $request, Sale $sale, SaleService $service): JsonResponse
    {
        $validated = $request->validate([
            'refund_method' => ['required', 'in:cash,bank_transfer,khata_adjustment'],
            'reason' => ['nullable', 'string', 'max:255'],
            'return_date' => ['nullable', 'date'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.sale_item_id' => ['required', 'integer'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
        ]);

        $saleReturn = $service->processReturn($request->user(), $sale, $validated);
        return response()->json(['sale_return' => $saleReturn], 201);
    }

    public function destroy(Request $request, Sale $sale, SaleService $service): JsonResponse
    {
        $service->void($request->user(), $sale);
        return response()->json(['message' => 'Sale voided and stock restored.']);
    }
}

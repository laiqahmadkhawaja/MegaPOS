<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CashShift;
use App\Models\Expense;
use App\Models\ManualProfit;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Services\LedgerService;
use App\Support\Permission;
use App\Support\TenantContext;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Provides real-time KPI buckets, chart series, stock valuation, shift, and industry operational alerts.
 */
class DashboardController extends Controller
{
    public function summary(Request $request, LedgerService $ledger): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);
        $canViewCost = $user->hasPermission(Permission::VIEW_COST_PRICE);
        $today = Carbon::today();

        $buckets = [
            'today' => [$today->toDateString(), $today->toDateString()],
            'yesterday' => [$today->copy()->subDay()->toDateString(), $today->copy()->subDay()->toDateString()],
            'last_7_days' => [$today->copy()->subDays(6)->toDateString(), $today->toDateString()],
            'this_month' => [$today->copy()->startOfMonth()->toDateString(), $today->toDateString()],
            'this_year' => [$today->copy()->startOfYear()->toDateString(), $today->toDateString()],
        ];

        $periodStats = [];
        foreach ($buckets as $key => [$from, $to]) {
            $row = Sale::query()
                ->where('branch_id', $branch->id)
                ->whereIn('doc_type', ['sale', 'booking'])
                ->whereBetween('sale_date', [$from, $to])
                ->selectRaw('COUNT(*) as transactions, COALESCE(SUM(grand_total), 0) as total_sales, COALESCE(SUM(total_units), 0) as total_units, COALESCE(SUM(total_profit), 0) as total_profit')
                ->first();

            $salesAmt = round((float) $row->total_sales, 2);
            $profitAmt = round((float) $row->total_profit, 2);
            $periodStats[$key] = [
                'transactions' => (int) $row->transactions,
                'total_sales' => $salesAmt,
                'total_units' => round((float) $row->total_units, 3),
                'total_profit' => $canViewCost ? $profitAmt : null,
                'profit_margin' => ($canViewCost && $salesAmt > 0) ? round(($profitAmt / $salesAmt) * 100, 1) : null,
            ];
        }

        $products = Product::query()->where('branch_id', $branch->id)->where('is_active', true)->get();
        $stockPurchaseValue = 0.0;
        $stockSaleValue = 0.0;
        $stockWholesaleValue = 0.0;
        $inStock = 0;
        $outOfStock = 0;
        $lowStockCount = 0;
        $expiredCount = 0;
        $expiringSoonCount = 0;
        $soonLimit = $today->copy()->addDays(30);

        foreach ($products as $p) {
            if ($p->item_type === 'service') {
                continue;
            }
            $qty = max(0, (float) $p->stock_qty);
            $stockPurchaseValue += $qty * (float) $p->purchase_price;
            $stockSaleValue += $qty * (float) $p->sale_price;
            $stockWholesaleValue += $qty * (float) $p->wholesale_price;

            if ($p->stock_qty <= 0) {
                $outOfStock++;
            } else {
                $inStock++;
                if ($p->stock_qty <= $p->low_stock_alert) {
                    $lowStockCount++;
                }
            }
            if ($p->expiry_date) {
                $exp = Carbon::parse($p->expiry_date);
                if ($exp->lt($today)) {
                    $expiredCount++;
                } elseif ($exp->lte($soonLimit)) {
                    $expiringSoonCount++;
                }
            }
        }

        $customerBalances = $ledger->balancesForBusiness('customer', $user->business_id);
        $supplierBalances = $ledger->balancesForBusiness('supplier', $user->business_id);
        $customersToGet = round(collect($customerBalances)->sum(fn ($b) => max(0, $b['balance'])), 2);
        $suppliersToGive = round(collect($supplierBalances)->sum(fn ($b) => max(0, $b['balance'])), 2);

        $totalExpenses = round((float) Expense::query()->where('branch_id', $branch->id)->sum('amount'), 2);
        $totalManualProfits = round((float) ManualProfit::query()->where('branch_id', $branch->id)->sum('amount'), 2);
        $totalReturns = round((float) SaleReturn::query()->where('branch_id', $branch->id)->sum('total_refund'), 2);

        $pendingJobsCount = Sale::query()
            ->where('branch_id', $branch->id)
            ->whereIn('job_status', ['pending', 'in_progress', 'ready'])
            ->count();

        $activeRentalsCount = Sale::query()
            ->where('branch_id', $branch->id)
            ->where('doc_type', 'booking')
            ->whereIn('rental_status', ['booked', 'active'])
            ->count();

        $openShift = CashShift::query()
            ->where('branch_id', $branch->id)
            ->where('status', 'open')
            ->latest('id')
            ->first(['id', 'opening_cash', 'expected_cash', 'opened_at']);

        // 7-day trend chart
        $chartFrom = $today->copy()->subDays(6)->toDateString();
        $dailySales = Sale::query()
            ->where('branch_id', $branch->id)
            ->whereIn('doc_type', ['sale', 'booking'])
            ->where('sale_date', '>=', $chartFrom)
            ->selectRaw('sale_date, COALESCE(SUM(grand_total), 0) as sales, COALESCE(SUM(total_profit), 0) as profit')
            ->groupBy('sale_date')
            ->get()
            ->keyBy(fn ($r) => Carbon::parse($r->sale_date)->toDateString());

        $chartSeries = [];
        for ($i = 6; $i >= 0; $i--) {
            $d = $today->copy()->subDays($i);
            $key = $d->toDateString();
            $entry = $dailySales->get($key);
            $chartSeries[] = [
                'date' => $key,
                'label' => $d->format('D'),
                'sales' => round((float) ($entry->sales ?? 0), 2),
                'profit' => $canViewCost ? round((float) ($entry->profit ?? 0), 2) : null,
            ];
        }

        $recentSales = Sale::query()
            ->where('branch_id', $branch->id)
            ->whereIn('doc_type', ['sale', 'booking'])
            ->latest('id')
            ->limit(6)
            ->get(['id', 'bill_no', 'customer_name', 'grand_total', 'payment_status', 'payment_method', 'sale_date', 'vehicle_no', 'created_at']);

        $lowStockItems = Product::query()
            ->where('branch_id', $branch->id)
            ->where('is_active', true)
            ->where('item_type', 'product')
            ->whereColumn('stock_qty', '<=', 'low_stock_alert')
            ->orderBy('stock_qty')
            ->limit(8)
            ->get(['id', 'name', 'barcode', 'stock_qty', 'low_stock_alert', 'unit']);

        return response()->json([
            'branch' => $branch,
            'can_view_cost' => $canViewCost,
            'periods' => $periodStats,
            'kpis' => [
                'customers_to_get' => $customersToGet,
                'suppliers_to_give' => $suppliersToGive,
                'total_expenses' => $totalExpenses,
                'total_manual_profits' => $canViewCost ? $totalManualProfits : null,
                'total_returns' => $totalReturns,
                'stock_purchase_value' => $canViewCost ? round($stockPurchaseValue, 2) : null,
                'stock_sale_value' => round($stockSaleValue, 2),
                'stock_wholesale_value' => round($stockWholesaleValue, 2),
                'expected_retail_profit' => $canViewCost ? round($stockSaleValue - $stockPurchaseValue, 2) : null,
                'expected_wholesale_profit' => $canViewCost ? round($stockWholesaleValue - $stockPurchaseValue, 2) : null,
                'total_products' => $products->count(),
                'in_stock_products' => $inStock,
                'out_of_stock_products' => $outOfStock,
                'low_stock_products' => $lowStockCount,
                'expired_products' => $expiredCount,
                'expiring_soon_products' => $expiringSoonCount,
                'pending_jobs_count' => $pendingJobsCount,
                'active_rentals_count' => $activeRentalsCount,
            ],
            'open_shift' => $openShift,
            'chart' => $chartSeries,
            'recent_sales' => $recentSales,
            'low_stock_items' => $lowStockItems,
        ]);
    }
}

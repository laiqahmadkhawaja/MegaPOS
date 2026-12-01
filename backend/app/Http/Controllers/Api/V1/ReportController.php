<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\ManualProfit;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use App\Support\Permission;
use App\Support\TenantContext;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Generates business reports: Top Selling, Stock Valuation, Expiry/Batch Alerts, and Profit & Loss.
 */
class ReportController extends Controller
{
    public function topSelling(Request $request): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);
        $canViewCost = $user->hasPermission(Permission::VIEW_COST_PRICE);

        $query = SaleItem::query()
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->where('sales.business_id', $user->business_id)
            ->where('sales.branch_id', $branch->id)
            ->whereNull('sales.deleted_at')
            ->whereIn('sales.doc_type', ['sale', 'booking']);

        if ($from = $request->query('from')) {
            $query->whereDate('sales.sale_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $query->whereDate('sales.sale_date', '<=', $to);
        }

        $rows = $query
            ->groupBy('sale_items.product_id', 'sale_items.product_name')
            ->selectRaw('sale_items.product_id, sale_items.product_name, SUM(sale_items.qty - sale_items.returned_qty) as units_sold, SUM(sale_items.line_total) as total_revenue, SUM(sale_items.line_profit) as total_profit, COUNT(DISTINCT sales.id) as bill_count')
            ->orderByDesc('units_sold')
            ->limit(50)
            ->get()
            ->map(function ($r) use ($canViewCost) {
                $units = round((float) $r->units_sold, 3);
                $rev = round((float) $r->total_revenue, 2);
                return [
                    'product_id' => $r->product_id,
                    'product_name' => $r->product_name,
                    'units_sold' => $units,
                    'total_revenue' => $rev,
                    'avg_price' => $units > 0 ? round($rev / $units, 2) : 0.0,
                    'bill_count' => (int) $r->bill_count,
                    'total_profit' => $canViewCost ? round((float) $r->total_profit, 2) : null,
                ];
            });

        return response()->json(['top_selling' => $rows]);
    }

    public function stockValuation(Request $request): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);
        $canViewCost = $user->hasPermission(Permission::VIEW_COST_PRICE);

        $products = Product::query()
            ->where('branch_id', $branch->id)
            ->where('is_active', true)
            ->where('item_type', 'product')
            ->with('category:id,name')
            ->orderBy('name')
            ->get();

        $totalCost = 0.0;
        $totalRetail = 0.0;
        $totalWholesale = 0.0;

        $items = $products->map(function (Product $p) use ($canViewCost, &$totalCost, &$totalRetail, &$totalWholesale) {
            $qty = max(0, (float) $p->stock_qty);
            $costVal = round($qty * (float) $p->purchase_price, 2);
            $retailVal = round($qty * (float) $p->sale_price, 2);
            $wholesaleVal = round($qty * (float) $p->wholesale_price, 2);

            $totalCost += $costVal;
            $totalRetail += $retailVal;
            $totalWholesale += $wholesaleVal;

            return [
                'id' => $p->id,
                'name' => $p->name,
                'category' => $p->category?->name,
                'barcode' => $p->barcode,
                'batch_no' => $p->batch_no,
                'rack_location' => $p->rack_location,
                'unit' => $p->unit,
                'stock_qty' => (float) $p->stock_qty,
                'low_stock_alert' => (float) $p->low_stock_alert,
                'expiry_date' => $p->expiry_date?->format('Y-m-d'),
                'purchase_value' => $canViewCost ? $costVal : null,
                'sale_value' => $retailVal,
                'wholesale_value' => $wholesaleVal,
                'expected_profit' => $canViewCost ? round($retailVal - $costVal, 2) : null,
            ];
        });

        return response()->json([
            'summary' => [
                'purchase_value' => $canViewCost ? round($totalCost, 2) : null,
                'sale_value' => round($totalRetail, 2),
                'wholesale_value' => round($totalWholesale, 2),
                'expected_profit' => $canViewCost ? round($totalRetail - $totalCost, 2) : null,
            ],
            'items' => $items,
        ]);
    }

    public function expiry(Request $request): JsonResponse
    {
        $branch = TenantContext::resolveBranch($request, $request->user());
        $days = max(1, min(365, (int) $request->query('days', 30)));
        $today = Carbon::today();
        $cutoff = $today->copy()->addDays($days)->toDateString();

        $items = Product::query()
            ->where('branch_id', $branch->id)
            ->where('is_active', true)
            ->whereNotNull('expiry_date')
            ->where('expiry_date', '<=', $cutoff)
            ->orderBy('expiry_date')
            ->get(['id', 'name', 'brand', 'batch_no', 'rack_location', 'stock_qty', 'unit', 'expiry_date', 'sale_price']);

        return response()->json([
            'days' => $days,
            'expired' => $items->filter(fn ($p) => Carbon::parse($p->expiry_date)->lt($today))->values(),
            'expiring_soon' => $items->filter(fn ($p) => Carbon::parse($p->expiry_date)->gte($today))->values(),
        ]);
    }

    public function profitLoss(Request $request): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);
        $canViewCost = $user->hasPermission(Permission::VIEW_COST_PRICE);

        $from = $request->query('from', now()->startOfMonth()->toDateString());
        $to = $request->query('to', now()->toDateString());

        $sales = Sale::query()
            ->where('branch_id', $branch->id)
            ->whereIn('doc_type', ['sale', 'booking'])
            ->whereBetween('sale_date', [$from, $to])
            ->selectRaw('COALESCE(SUM(grand_total), 0) as revenue, COALESCE(SUM(total_profit), 0) as gross_profit, COALESCE(SUM(overall_discount), 0) as discounts, COUNT(*) as bills')
            ->first();

        $returns = SaleReturn::query()
            ->where('branch_id', $branch->id)
            ->whereBetween('return_date', [$from, $to])
            ->sum('total_refund');

        $purchases = Purchase::query()
            ->where('branch_id', $branch->id)
            ->where('doc_type', 'purchase')
            ->whereBetween('purchase_date', [$from, $to])
            ->sum('grand_total');

        $expenses = Expense::query()
            ->where('branch_id', $branch->id)
            ->whereBetween('expense_date', [$from, $to])
            ->sum('amount');

        $manualProfits = ManualProfit::query()
            ->where('branch_id', $branch->id)
            ->whereBetween('profit_date', [$from, $to])
            ->sum('amount');

        $grossProfit = round((float) $sales->gross_profit, 2);
        $netRevenue = round((float) $sales->revenue - (float) $returns, 2);
        $netProfit = round($grossProfit + (float) $manualProfits - (float) $expenses - (float) $returns, 2);

        return response()->json([
            'range' => compact('from', 'to'),
            'bills_count' => (int) $sales->bills,
            'total_revenue' => round((float) $sales->revenue, 2),
            'total_returns' => round((float) $returns, 2),
            'net_revenue' => $netRevenue,
            'total_discounts' => round((float) $sales->discounts, 2),
            'total_purchases' => round((float) $purchases, 2),
            'total_expenses' => round((float) $expenses, 2),
            'manual_profits' => $canViewCost ? round((float) $manualProfits, 2) : null,
            'gross_profit' => $canViewCost ? $grossProfit : null,
            'net_profit' => $canViewCost ? $netProfit : null,
        ]);
    }
}

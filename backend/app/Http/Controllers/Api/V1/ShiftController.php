<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CashShift;
use App\Models\Expense;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Manages cash drawer shifts (Open Register, live cash sales/refunds/expenses, Close Shift).
 */
class ShiftController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $branch = TenantContext::resolveBranch($request, $request->user());
        $shifts = CashShift::query()
            ->where('branch_id', $branch->id)
            ->with('user:id,name')
            ->latest('id')
            ->limit(30)
            ->get();

        return response()->json(['shifts' => $shifts]);
    }

    public function current(Request $request): JsonResponse
    {
        $branch = TenantContext::resolveBranch($request, $request->user());
        $shift = CashShift::query()
            ->where('branch_id', $branch->id)
            ->where('status', 'open')
            ->with('user:id,name')
            ->latest('id')
            ->first();

        if (! $shift) {
            return response()->json(['shift' => null]);
        }

        return response()->json(['shift' => $this->refreshShiftTotals($shift)]);
    }

    public function open(Request $request): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $existing = CashShift::query()
            ->where('branch_id', $branch->id)
            ->where('status', 'open')
            ->first();

        if ($existing) {
            return response()->json(['message' => 'A cash shift is already open on this branch.', 'shift' => $existing], 422);
        }

        $validated = $request->validate([
            'opening_cash' => ['required', 'numeric', 'min:0'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $opening = round((float) $validated['opening_cash'], 2);
        $shift = CashShift::create([
            'uuid' => (string) Str::uuid(),
            'business_id' => $user->business_id,
            'branch_id' => $branch->id,
            'user_id' => $user->id,
            'status' => 'open',
            'opening_cash' => $opening,
            'expected_cash' => $opening,
            'opened_at' => now(),
            'note' => $validated['note'] ?? null,
        ]);

        return response()->json(['shift' => $shift->load('user:id,name')], 201);
    }

    public function close(Request $request, CashShift $shift): JsonResponse
    {
        if ($shift->status === 'closed') {
            return response()->json(['message' => 'This shift is already closed.'], 422);
        }

        $validated = $request->validate([
            'actual_cash' => ['required', 'numeric', 'min:0'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $shift = $this->refreshShiftTotals($shift);
        $actual = round((float) $validated['actual_cash'], 2);
        $variance = round($actual - (float) $shift->expected_cash, 2);

        $shift->update([
            'status' => 'closed',
            'actual_cash' => $actual,
            'variance' => $variance,
            'closed_at' => now(),
            'note' => $validated['note'] ?? $shift->note,
        ]);

        return response()->json(['shift' => $shift->fresh('user:id,name')]);
    }

    private function refreshShiftTotals(CashShift $shift): CashShift
    {
        $cashSales = round((float) Sale::query()
            ->where('shift_id', $shift->id)
            ->whereIn('doc_type', ['sale', 'booking'])
            ->where('payment_method', 'cash')
            ->selectRaw('COALESCE(SUM(CASE WHEN amount_received < grand_total THEN amount_received ELSE grand_total END), 0) as paid')
            ->value('paid'), 2);

        $cashRefunds = round((float) SaleReturn::query()
            ->where('branch_id', $shift->branch_id)
            ->where('refund_method', 'cash')
            ->where('created_at', '>=', $shift->opened_at)
            ->sum('total_refund'), 2);

        $cashExpenses = round((float) Expense::query()
            ->where('branch_id', $shift->branch_id)
            ->where('created_at', '>=', $shift->opened_at)
            ->sum('amount'), 2);

        $expected = round((float) $shift->opening_cash + $cashSales - $cashRefunds - $cashExpenses, 2);

        $shift->update([
            'cash_sales' => $cashSales,
            'cash_refunds' => $cashRefunds,
            'cash_expenses' => $cashExpenses,
            'expected_cash' => $expected,
        ]);

        return $shift->fresh('user:id,name');
    }
}

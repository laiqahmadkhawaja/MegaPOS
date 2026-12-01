<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\ManualProfit;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Manages expense categories, expenses, and manual profit entries.
 */
class FinanceController extends Controller
{
    public function expenseCategories(): JsonResponse
    {
        return response()->json([
            'categories' => ExpenseCategory::query()->orderBy('name')->get(),
        ]);
    }

    public function storeExpenseCategory(Request $request): JsonResponse
    {
        $validated = $request->validate(['name' => ['required', 'string', 'max:100']]);
        $cat = ExpenseCategory::create($validated + ['is_active' => true]);
        return response()->json(['category' => $cat], 201);
    }

    public function expenses(Request $request): JsonResponse
    {
        $branch = TenantContext::resolveBranch($request, $request->user());
        $query = Expense::query()->where('branch_id', $branch->id)->with('category:id,name');

        if ($from = $request->query('from')) {
            $query->whereDate('expense_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $query->whereDate('expense_date', '<=', $to);
        }

        $items = $query->orderByDesc('expense_date')->orderByDesc('id')->get();
        return response()->json([
            'expenses' => $items,
            'total' => round($items->sum('amount'), 2),
        ]);
    }

    public function storeExpense(Request $request): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $validated = $request->validate([
            'expense_category_id' => ['nullable', 'integer'],
            'title' => ['required', 'string', 'max:150'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'expense_date' => ['nullable', 'date'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        if (! empty($validated['expense_category_id'])) {
            ExpenseCategory::query()->where('business_id', $user->business_id)->findOrFail($validated['expense_category_id']);
        }

        $expense = Expense::create([
            'branch_id' => $branch->id,
            'expense_category_id' => $validated['expense_category_id'] ?? null,
            'title' => $validated['title'],
            'amount' => round((float) $validated['amount'], 2),
            'expense_date' => $validated['expense_date'] ?? now()->toDateString(),
            'note' => $validated['note'] ?? null,
            'created_by' => $user->id,
        ]);

        return response()->json(['expense' => $expense->load('category:id,name')], 201);
    }

    public function deleteExpense(Expense $expense): JsonResponse
    {
        $expense->delete();
        return response()->json(['message' => 'Expense deleted.']);
    }

    public function manualProfits(Request $request): JsonResponse
    {
        $branch = TenantContext::resolveBranch($request, $request->user());
        $query = ManualProfit::query()->where('branch_id', $branch->id);

        if ($from = $request->query('from')) {
            $query->whereDate('profit_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $query->whereDate('profit_date', '<=', $to);
        }

        $items = $query->orderByDesc('profit_date')->orderByDesc('id')->get();
        return response()->json([
            'manual_profits' => $items,
            'total' => round($items->sum('amount'), 2),
        ]);
    }

    public function storeManualProfit(Request $request): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:150'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'profit_date' => ['nullable', 'date'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $entry = ManualProfit::create([
            'branch_id' => $branch->id,
            'title' => $validated['title'],
            'amount' => round((float) $validated['amount'], 2),
            'profit_date' => $validated['profit_date'] ?? now()->toDateString(),
            'note' => $validated['note'] ?? null,
            'created_by' => $user->id,
        ]);

        return response()->json(['manual_profit' => $entry], 201);
    }

    public function deleteManualProfit(ManualProfit $manualProfit): JsonResponse
    {
        $manualProfit->delete();
        return response()->json(['message' => 'Manual profit deleted.']);
    }
}

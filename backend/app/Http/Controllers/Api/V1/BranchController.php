<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Services\PlanQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Multi-branch CRUD scoped to the tenant business and plan branch quota.
 */
class BranchController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'branches' => Branch::query()->orderByDesc('is_default')->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request, PlanQuotaService $quota): JsonResponse
    {
        $quota->ensureCanCreate($request->user()->business, 'branch');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'code' => ['nullable', 'string', 'max:30'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'is_default' => ['sometimes', 'boolean'],
        ]);

        if (! empty($validated['is_default'])) {
            Branch::query()->update(['is_default' => false]);
        }

        $branch = Branch::create($validated + ['is_active' => true]);
        return response()->json(['branch' => $branch], 201);
    }

    public function update(Request $request, Branch $branch): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'code' => ['nullable', 'string', 'max:30'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (! empty($validated['is_default'])) {
            Branch::query()->where('id', '!=', $branch->id)->update(['is_default' => false]);
        }

        $branch->update($validated);
        return response()->json(['branch' => $branch]);
    }

    public function destroy(Branch $branch): JsonResponse
    {
        if ($branch->is_default) {
            return response()->json(['message' => 'Cannot delete the default branch.'], 422);
        }
        $branch->delete();
        return response()->json(['message' => 'Branch removed.']);
    }
}

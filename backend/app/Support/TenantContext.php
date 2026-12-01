<?php

namespace App\Support;

use App\Models\Branch;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * Resolves the active business and branch scope for an authenticated request.
 */
final class TenantContext
{
    public static function businessId(?User $user = null): ?int
    {
        $user ??= auth()->user();
        return $user?->business_id ? (int) $user->business_id : null;
    }

    public static function resolveBranch(Request $request, User $user): Branch
    {
        $requestedBranchId = $request->header('X-Branch-Id') ?? $request->input('branch_id');

        if ($requestedBranchId) {
            $branch = Branch::query()
                ->where('business_id', $user->business_id)
                ->where('is_active', true)
                ->find($requestedBranchId);
            if ($branch) {
                return $branch;
            }
        }

        if ($user->branch_id) {
            $branch = Branch::query()
                ->where('business_id', $user->business_id)
                ->where('is_active', true)
                ->find($user->branch_id);
            if ($branch) {
                return $branch;
            }
        }

        return Branch::query()
            ->where('business_id', $user->business_id)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->firstOrFail();
    }
}

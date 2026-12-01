<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Plan;
use App\Models\Sale;
use App\Models\Subscription;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * SaaS Super Admin console endpoints for managing tenants, plans, and subscriptions.
 */
class SuperAdminController extends Controller
{
    public function overview(): JsonResponse
    {
        return response()->json([
            'total_businesses' => Business::query()->count(),
            'active_businesses' => Business::query()->where('is_active', true)->count(),
            'active_subscriptions' => Subscription::query()->whereIn('status', ['trial', 'active'])->count(),
            'total_platform_sales' => round((float) Sale::withoutGlobalScope('business')->whereIn('doc_type', ['sale', 'booking'])->sum('grand_total'), 2),
        ]);
    }

    public function plans(): JsonResponse
    {
        return response()->json([
            'plans' => Plan::query()->orderBy('price_monthly')->get(),
        ]);
    }

    public function businesses(): JsonResponse
    {
        $businesses = Business::query()
            ->with(['activeSubscription.plan'])
            ->withCount(['branches', 'users'])
            ->latest('id')
            ->get();

        return response()->json(['businesses' => $businesses]);
    }

    public function updateBusinessStatus(Request $request, Business $business): JsonResponse
    {
        $validated = $request->validate(['is_active' => ['required', 'boolean']]);
        $business->update(['is_active' => $validated['is_active']]);
        return response()->json(['business' => $business->fresh('activeSubscription.plan')]);
    }

    public function assignSubscription(Request $request, Business $business): JsonResponse
    {
        $validated = $request->validate([
            'plan_id' => ['required', 'exists:plans,id'],
            'status' => ['required', 'in:trial,active,past_due,suspended'],
            'days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $sub = Subscription::create([
            'business_id' => $business->id,
            'plan_id' => $validated['plan_id'],
            'status' => $validated['status'],
            'starts_at' => now(),
            'ends_at' => now()->addDays($validated['days'] ?? 30),
            'notes' => $validated['notes'] ?? 'Updated by SaaS Super Admin',
        ]);

        return response()->json(['subscription' => $sub->load('plan')]);
    }
}

<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Business;
use App\Models\Product;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Enforces SaaS subscription plan quotas on branches, staff, and products.
 */
class PlanQuotaService
{
    public function ensureCanCreate(Business $business, string $resource): void
    {
        $subscription = $business->activeSubscription()->with('plan')->first();
        $plan = $subscription?->plan;
        if (! $plan) {
            return;
        }

        [$currentCount, $limit, $label] = match ($resource) {
            'branch' => [
                Branch::withoutGlobalScope('business')->where('business_id', $business->id)->count(),
                $plan->max_branches,
                'branches',
            ],
            'staff' => [
                User::where('business_id', $business->id)->count(),
                $plan->max_staff,
                'staff users',
            ],
            'product' => [
                Product::withoutGlobalScope('business')->where('business_id', $business->id)->count(),
                $plan->max_products,
                'products',
            ],
            default => [0, PHP_INT_MAX, $resource],
        };

        if ($currentCount >= $limit) {
            throw ValidationException::withMessages([
                'plan' => ["Your {$plan->name} plan limit of {$limit} {$label} has been reached. Upgrade your plan to add more."],
            ]);
        }
    }
}

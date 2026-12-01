<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Business;
use App\Models\ExpenseCategory;
use App\Models\Plan;
use App\Models\ProductCategory;
use App\Models\Subscription;
use App\Models\User;
use App\Support\IndustryPreset;
use App\Support\Permission;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Atomically provisions a new SaaS tenant business, default branch, subscription, and owner.
 */
class OnboardingService
{
    public function registerTenant(array $data): array
    {
        return DB::transaction(function () use ($data) {
            $slugBase = Str::slug($data['business_name']) ?: 'shop';
            $slug = $slugBase . '-' . Str::lower(Str::random(5));
            $businessType = $data['business_type'] ?? 'general_mart';

            $business = Business::create([
                'name' => $data['business_name'],
                'slug' => $slug,
                'business_type' => $businessType,
                'feature_flags' => IndustryPreset::defaultFlags($businessType),
                'phone' => $data['phone'] ?? null,
                'address' => $data['address'] ?? null,
                'currency_symbol' => $data['currency_symbol'] ?? 'Rs',
                'currency_code' => $data['currency_code'] ?? 'PKR',
                'default_sales_person' => $data['owner_name'],
            ]);

            $branch = Branch::create([
                'business_id' => $business->id,
                'name' => $data['branch_name'] ?? 'Main Branch',
                'code' => 'MAIN',
                'phone' => $data['phone'] ?? null,
                'address' => $data['address'] ?? null,
                'is_default' => true,
                'is_active' => true,
            ]);

            $starterPlan = Plan::query()->where('slug', 'starter')->first()
                ?? Plan::create([
                    'slug' => 'starter',
                    'name' => 'Starter',
                    'price_monthly' => 0,
                    'currency' => 'PKR',
                    'max_branches' => 1,
                    'max_staff' => 3,
                    'max_products' => 500,
                    'features' => ['enable_estimates' => true, 'enable_rental' => true, 'enable_bulk_import' => true],
                    'is_active' => true,
                ]);

            Subscription::create([
                'business_id' => $business->id,
                'plan_id' => $starterPlan->id,
                'status' => 'trial',
                'starts_at' => now(),
                'ends_at' => now()->addDays(14),
                'notes' => '14-day free trial',
            ]);

            $user = User::create([
                'business_id' => $business->id,
                'branch_id' => $branch->id,
                'name' => $data['owner_name'],
                'email' => $data['email'],
                'phone' => $data['phone'] ?? null,
                'password' => $data['password'],
                'role' => 'owner',
                'permissions' => Permission::all(),
                'is_active' => true,
            ]);

            ProductCategory::create([
                'business_id' => $business->id,
                'name' => 'General',
            ]);

            ExpenseCategory::create([
                'business_id' => $business->id,
                'name' => 'Shop Expense',
            ]);

            return compact('business', 'branch', 'user');
        });
    }
}

<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\Business;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Plan;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Supplier;
use App\Models\User;
use App\Services\InventoryService;
use App\Services\OnboardingService;
use App\Services\PurchaseService;
use App\Services\SaleService;
use App\Support\Permission;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $plans = [
            [
                'slug' => 'starter',
                'name' => 'Starter',
                'price_monthly' => 0,
                'currency' => 'PKR',
                'max_branches' => 1,
                'max_staff' => 3,
                'max_products' => 500,
                'features' => ['enable_estimates' => true, 'enable_rental' => true, 'enable_bulk_import' => true],
            ],
            [
                'slug' => 'growth',
                'name' => 'Growth',
                'price_monthly' => 2500,
                'currency' => 'PKR',
                'max_branches' => 3,
                'max_staff' => 12,
                'max_products' => 5000,
                'features' => ['enable_estimates' => true, 'enable_rental' => true, 'enable_bulk_import' => true],
            ],
            [
                'slug' => 'pro',
                'name' => 'Pro Enterprise',
                'price_monthly' => 6000,
                'currency' => 'PKR',
                'max_branches' => 20,
                'max_staff' => 100,
                'max_products' => 50000,
                'features' => ['enable_estimates' => true, 'enable_rental' => true, 'enable_bulk_import' => true],
            ],
        ];

        foreach ($plans as $plan) {
            Plan::query()->updateOrCreate(['slug' => $plan['slug']], $plan + ['is_active' => true]);
        }

        // Seed SaaS Super Admin
        User::query()->updateOrCreate(
            ['email' => 'admin@megapos.pk'],
            [
                'name' => 'MegaPOS Platform Admin',
                'password' => 'Admin@12345',
                'role' => 'owner',
                'permissions' => Permission::all(),
                'is_super_admin' => true,
                'is_active' => true,
            ]
        );

        // Ensure Demo Shop exists and has multi-business showcase items
        $existingDemo = User::query()->where('email', 'demo@megapos.pk')->first();
        if ($existingDemo && $existingDemo->business) {
            $demoBiz = $existingDemo->business;
            $demoBiz->update([
                'business_type' => 'all_in_one',
                'feature_flags' => \App\Support\IndustryPreset::defaultFlags('all_in_one'),
            ]);
            $demoBranch = Branch::withoutGlobalScope('business')->where('business_id', $demoBiz->id)->first();
            $cat = ProductCategory::withoutGlobalScope('business')->firstOrCreate([
                'business_id' => $demoBiz->id,
                'name' => 'Services & Electronics',
            ]);
            if ($demoBranch) {
                Product::withoutGlobalScope('business')->firstOrCreate(
                    ['business_id' => $demoBiz->id, 'name' => 'Full Car Wash & Detailing'],
                    [
                        'branch_id' => $demoBranch->id,
                        'category_id' => $cat->id,
                        'item_type' => 'service',
                        'brand' => 'AutoCare',
                        'purchase_price' => 0,
                        'sale_price' => 1500,
                        'wholesale_price' => 1200,
                        'unit' => 'Service',
                        'stock_qty' => 0,
                    ]
                );
                Product::withoutGlobalScope('business')->firstOrCreate(
                    ['business_id' => $demoBiz->id, 'name' => 'Amoxil 500mg Capsule Strip'],
                    [
                        'branch_id' => $demoBranch->id,
                        'category_id' => $cat->id,
                        'item_type' => 'product',
                        'brand' => 'GSK',
                        'variant_spec' => '10 Capsules',
                        'rack_location' => 'M-04',
                        'batch_no' => 'AMX-26',
                        'expiry_date' => now()->addDays(14)->toDateString(),
                        'purchase_price' => 180,
                        'sale_price' => 230,
                        'wholesale_price' => 210,
                        'unit' => 'Strip',
                        'stock_qty' => 25,
                    ]
                );
                Product::withoutGlobalScope('business')->firstOrCreate(
                    ['business_id' => $demoBiz->id, 'name' => 'Wireless Barcode Scanner 2D'],
                    [
                        'branch_id' => $demoBranch->id,
                        'category_id' => $cat->id,
                        'item_type' => 'product',
                        'brand' => 'ZebraPro',
                        'variant_spec' => 'USB + Bluetooth',
                        'warranty_months' => 12,
                        'track_serial' => true,
                        'purchase_price' => 5200,
                        'sale_price' => 6800,
                        'wholesale_price' => 6200,
                        'unit' => 'Pcs',
                        'stock_qty' => 8,
                    ]
                );
            }
            return;
        }

        /** @var OnboardingService $onboarding */
        $onboarding = app(OnboardingService::class);
        $tenant = $onboarding->registerTenant([
            'business_name' => 'Lahore Super Mart',
            'branch_name' => 'Main Gulberg Branch',
            'owner_name' => 'Usman Tariq',
            'email' => 'demo@megapos.pk',
            'phone' => '0300-1234567',
            'address' => 'Main Boulevard, Gulberg III, Lahore',
            'password' => 'Demo@12345',
        ]);

        /** @var Business $business */
        $business = $tenant['business'];
        /** @var Branch $branch */
        $branch = $tenant['branch'];
        /** @var User $owner */
        $owner = $tenant['user'];

        // Add a Cashier staff member to showcase RBAC & cost-price protection
        User::create([
            'business_id' => $business->id,
            'branch_id' => $branch->id,
            'name' => 'Ali Cashier',
            'email' => 'cashier@megapos.pk',
            'phone' => '0321-7654321',
            'password' => 'Cashier@12345',
            'role' => 'cashier',
            'permissions' => Permission::defaultsForRole('cashier'),
            'is_active' => true,
        ]);

        // Authenticate owner temporarily so BelongsToBusiness auto-scopes seamlessly
        auth()->login($owner);

        $beverages = ProductCategory::create(['name' => 'Beverages']);
        $snacks = ProductCategory::create(['name' => 'Snacks & Fries']);
        $groceries = ProductCategory::create(['name' => 'Groceries']);

        /** @var InventoryService $inventory */
        $inventory = app(InventoryService::class);
        $catalog = [
            [$snacks->id, 'Crispy Masala Fries Pack', '896100100101', 180, 250, 220, 'Pack', 45, 10],
            [$beverages->id, 'Cola Next 1.5L Bottle', '896100100102', 145, 180, 165, 'Bottle', 60, 12],
            [$beverages->id, 'Mineral Water 500ml (Carton)', '896100100103', 480, 620, 560, 'Carton', 18, 5],
            [$groceries->id, 'Basmati Super Kernel Rice 5kg', '896100100104', 1450, 1750, 1620, 'Bag', 25, 6],
            [$groceries->id, 'Cooking Oil Pouch 1L', '896100100105', 490, 560, 535, 'Pouch', 4, 8],
            [$snacks->id, 'Roasted Peanuts Jar 400g', '896100100106', 320, 450, 390, 'Jar', 0, 5],
        ];

        $products = [];
        foreach ($catalog as [$catId, $name, $barcode, $cost, $retail, $wholesale, $unit, $qty, $alert]) {
            $p = Product::create([
                'business_id' => $business->id,
                'branch_id' => $branch->id,
                'category_id' => $catId,
                'name' => $name,
                'barcode' => $barcode,
                'purchase_price' => $cost,
                'sale_price' => $retail,
                'wholesale_price' => $wholesale,
                'unit' => $unit,
                'stock_qty' => 0,
                'low_stock_alert' => $alert,
            ]);
            if ($qty > 0) {
                $inventory->adjustStock($p->id, $business->id, $branch->id, $qty, 'opening', $cost, 'Opening demo stock', null, null, $owner->id, true);
            }
            $products[] = $p->fresh();
        }

        $cust1 = Customer::create(['name' => 'Bilal Traders', 'phone' => '0301-9988776', 'address' => 'Model Town, Lahore', 'opening_balance' => 1500]);
        $cust2 = Customer::create(['name' => 'Ayesha Khan', 'phone' => '0333-4455667', 'address' => 'DHA Phase 5, Lahore', 'opening_balance' => 0]);
        $supp1 = Supplier::create(['name' => 'Al-Fatah Wholesale Distributors', 'phone' => '0300-8877665', 'address' => 'Akbari Mandi, Lahore', 'opening_balance' => 5000]);

        /** @var SaleService $saleService */
        $saleService = app(SaleService::class);
        $saleService->create($owner, $branch, [
            'customer_id' => $cust1->id,
            'price_mode' => 'wholesale',
            'amount_received' => 3000,
            'payment_method' => 'cash',
            'sale_date' => now()->toDateString(),
            'items' => [
                ['product_id' => $products[2]->id, 'qty' => 4],
                ['product_id' => $products[3]->id, 'qty' => 2],
            ],
        ]);

        $saleService->create($owner, $branch, [
            'customer_id' => $cust2->id,
            'price_mode' => 'retail',
            'amount_received' => 1200,
            'payment_method' => 'bank_transfer',
            'sale_date' => now()->subDay()->toDateString(),
            'items' => [
                ['product_id' => $products[0]->id, 'qty' => 3],
                ['product_id' => $products[1]->id, 'qty' => 2],
            ],
        ]);

        // Seed an Estimate
        $saleService->create($owner, $branch, [
            'doc_type' => 'estimate',
            'customer_id' => $cust1->id,
            'price_mode' => 'wholesale',
            'sale_date' => now()->toDateString(),
            'note' => 'Monthly quotation for Bilal Traders',
            'items' => [
                ['product_id' => $products[3]->id, 'qty' => 5],
            ],
        ]);

        /** @var PurchaseService $purchaseService */
        $purchaseService = app(PurchaseService::class);
        $purchaseService->create($owner, $branch, [
            'supplier_id' => $supp1->id,
            'amount_paid' => 5000,
            'payment_method' => 'bank_transfer',
            'purchase_date' => now()->subDays(2)->toDateString(),
            'items' => [
                ['product_id' => $products[1]->id, 'qty' => 20, 'unit_cost' => 145],
                ['product_id' => $products[0]->id, 'qty' => 20, 'unit_cost' => 180],
            ],
        ]);

        $expCat = ExpenseCategory::query()->where('business_id', $business->id)->first();
        Expense::create([
            'branch_id' => $branch->id,
            'expense_category_id' => $expCat?->id,
            'title' => 'Electricity Bill & Generator Fuel',
            'amount' => 4500,
            'expense_date' => now()->toDateString(),
            'created_by' => $owner->id,
        ]);

        auth()->logout();
    }
}

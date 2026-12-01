<?php

namespace Tests\Feature;

use App\Models\Plan;
use App\Models\User;
use App\Support\Permission;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SaasTenancyTest extends TestCase
{
    use RefreshDatabase;

    public function test_saas_onboarding_and_strict_tenant_isolation(): void
    {
        $resA = $this->postJson('/api/v1/auth/register', [
            'business_name' => 'Alpha Mart',
            'owner_name' => 'Owner A',
            'email' => 'alpha@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ]);
        $resA->assertCreated();
        $tokenA = $resA->json('token');

        $resB = $this->postJson('/api/v1/auth/register', [
            'business_name' => 'Beta Store',
            'owner_name' => 'Owner B',
            'email' => 'beta@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ]);
        $resB->assertCreated();
        $tokenB = $resB->json('token');

        // Tenant A creates a product
        $prodRes = $this->withToken($tokenA)->postJson('/api/v1/products', [
            'name' => 'Alpha Exclusive Sugar',
            'purchase_price' => 120,
            'sale_price' => 150,
            'wholesale_price' => 140,
            'stock_qty' => 20,
        ]);
        $prodRes->assertCreated();
        $productIdA = $prodRes->json('product.id');

        // Tenant B cannot see Tenant A's product in list or by direct ID
        $this->withToken($tokenB)->getJson('/api/v1/products')
            ->assertOk()
            ->assertJsonCount(0, 'products');

        $this->withToken($tokenB)->getJson("/api/v1/products/{$productIdA}")
            ->assertNotFound();

        $this->withToken($tokenB)->deleteJson("/api/v1/products/{$productIdA}")
            ->assertNotFound();
    }

    public function test_starter_plan_enforces_branch_quota(): void
    {
        $res = $this->postJson('/api/v1/auth/register', [
            'business_name' => 'Quota Shop',
            'owner_name' => 'Owner Q',
            'email' => 'quota@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ]);
        $token = $res->json('token');

        // Starter plan allows 1 branch (Main Branch already created on register)
        $this->withToken($token)->postJson('/api/v1/branches', [
            'name' => 'Second Branch',
        ])->assertStatus(422)->assertJsonValidationErrors(['plan']);
    }

    public function test_super_admin_can_suspend_tenant_and_regular_user_cannot_access_admin(): void
    {
        Plan::create([
            'slug' => 'pro',
            'name' => 'Pro',
            'price_monthly' => 6000,
            'currency' => 'PKR',
            'max_branches' => 10,
            'max_staff' => 50,
            'max_products' => 10000,
        ]);

        $shopRes = $this->postJson('/api/v1/auth/register', [
            'business_name' => 'Gamma Shop',
            'owner_name' => 'Owner G',
            'email' => 'gamma@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ]);
        $shopToken = $shopRes->json('token');
        $businessId = $shopRes->json('user.business_id');

        // Non-super-admin blocked from /admin
        $this->withToken($shopToken)->getJson('/api/v1/admin/overview')->assertForbidden();

        $admin = User::create([
            'name' => 'Super Admin',
            'email' => 'super@megapos.pk',
            'password' => 'Admin@12345',
            'role' => 'owner',
            'permissions' => Permission::all(),
            'is_super_admin' => true,
            'is_active' => true,
        ]);
        $adminToken = $admin->createToken('admin')->plainTextToken;

        $this->withToken($adminToken)->getJson('/api/v1/admin/overview')
            ->assertOk()
            ->assertJsonPath('total_businesses', 1);

        // Suspend Gamma Shop
        $this->withToken($adminToken)->patchJson("/api/v1/admin/businesses/{$businessId}/status", [
            'is_active' => false,
        ])->assertOk();

        // Gamma Shop is now blocked
        $this->withToken($shopToken)->getJson('/api/v1/products')->assertForbidden();
    }
}

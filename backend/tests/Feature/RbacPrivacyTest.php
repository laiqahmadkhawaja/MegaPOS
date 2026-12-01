<?php

namespace Tests\Feature;

use App\Support\Permission;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RbacPrivacyTest extends TestCase
{
    use RefreshDatabase;

    public function test_cashier_cannot_see_cost_price_or_perform_restricted_actions(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'business_name' => 'Privacy Mart',
            'owner_name' => 'Owner P',
            'email' => 'ownerp@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ]);
        $ownerToken = $reg->json('token');

        $prod = $this->withToken($ownerToken)->postJson('/api/v1/products', [
            'name' => 'Tea Pack',
            'purchase_price' => 200,
            'sale_price' => 260,
            'wholesale_price' => 240,
            'stock_qty' => 30,
        ])->assertCreated()->json('product');

        // Create cashier staff
        $this->withToken($ownerToken)->postJson('/api/v1/staff', [
            'name' => 'Cashier One',
            'email' => 'cashier1@example.com',
            'password' => 'Secret123',
            'role' => 'cashier',
            'permissions' => Permission::defaultsForRole('cashier'),
        ])->assertCreated();

        $cashierLogin = $this->postJson('/api/v1/auth/login', [
            'email' => 'cashier1@example.com',
            'password' => 'Secret123',
        ])->assertOk();
        $cashierToken = $cashierLogin->json('token');

        // Cashier sees product list WITHOUT purchase_price
        $productsRes = $this->withToken($cashierToken)->getJson('/api/v1/products')->assertOk();
        $this->assertArrayNotHasKey('purchase_price', $productsRes->json('products.0'));

        // Cashier can create a sale, but profit is hidden from response
        $saleRes = $this->withToken($cashierToken)->postJson('/api/v1/sales', [
            'items' => [
                ['product_id' => $prod['id'], 'qty' => 2],
            ],
            'amount_received' => 520,
        ])->assertCreated();
        $this->assertArrayNotHasKey('total_profit', $saleRes->json('sale'));

        // Cashier cannot void sale, create products, or view staff
        $saleId = $saleRes->json('sale.id');
        $this->withToken($cashierToken)->deleteJson("/api/v1/sales/{$saleId}")->assertForbidden();
        $this->withToken($cashierToken)->postJson('/api/v1/products', [
            'name' => 'Blocked',
            'purchase_price' => 10,
            'sale_price' => 20,
        ])->assertForbidden();
        $this->withToken($cashierToken)->getJson('/api/v1/staff')->assertForbidden();
    }
}

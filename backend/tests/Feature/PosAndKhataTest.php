<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PosAndKhataTest extends TestCase
{
    use RefreshDatabase;

    public function test_pos_sale_estimate_void_purchase_khata_and_sync_idempotency(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'business_name' => 'Khata Pos Store',
            'owner_name' => 'Owner K',
            'email' => 'khatapos@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ]);
        $token = $reg->json('token');

        $product = $this->withToken($token)->postJson('/api/v1/products', [
            'name' => 'Basmati Rice 5kg',
            'purchase_price' => 1000,
            'sale_price' => 1300,
            'wholesale_price' => 1200,
            'stock_qty' => 20,
        ])->assertCreated()->json('product');

        $customer = $this->withToken($token)->postJson('/api/v1/customers', [
            'name' => 'Hamza Store',
            'phone' => '03001112233',
            'opening_balance' => 500,
        ])->assertCreated()->json('party');

        $supplier = $this->withToken($token)->postJson('/api/v1/suppliers', [
            'name' => 'Mandi Supplier',
            'phone' => '03119998877',
            'opening_balance' => 0,
        ])->assertCreated()->json('party');

        // 1. Estimate should NOT touch stock
        $est = $this->withToken($token)->postJson('/api/v1/sales', [
            'doc_type' => 'estimate',
            'price_mode' => 'wholesale',
            'customer_id' => $customer['id'],
            'items' => [['product_id' => $product['id'], 'qty' => 5]],
        ])->assertCreated()->json('sale');

        $this->withToken($token)->getJson("/api/v1/products/{$product['id']}")
            ->assertJsonPath('product.stock_qty', 20);

        // 2. Convert estimate to real wholesale sale with partial payment (6000 total, 2000 paid -> 4000 pending)
        $converted = $this->withToken($token)->postJson("/api/v1/sales/{$est['id']}/convert-estimate", [
            'amount_received' => 2000,
            'payment_method' => 'cash',
        ])->assertCreated()->json('sale');

        $this->assertEquals(6000, $converted['grand_total']);
        $this->assertEquals(4000, $converted['pending_amount']);
        $this->assertEquals(1000, $converted['total_profit']); // (1200 - 1000) * 5

        // Stock decremented 20 -> 15
        $this->withToken($token)->getJson("/api/v1/products/{$product['id']}")
            ->assertJsonPath('product.stock_qty', 15);

        // Customer Khata balance = 500 opening + 4000 sale_due = 4500
        $this->withToken($token)->getJson("/api/v1/customers/{$customer['id']}/ledger")
            ->assertOk()
            ->assertJsonPath('party.balance', 4500);

        // Record customer payment of 1500 -> balance becomes 3000
        $this->withToken($token)->postJson("/api/v1/customers/{$customer['id']}/transactions", [
            'type' => 'payment_in',
            'amount' => 1500,
            'note' => 'Cash recovery',
        ])->assertCreated()->assertJsonPath('summary.balance', 3000);

        // 3. Purchase 10 units at new cost 1050, pay 4000 of 10500 -> 6500 payable
        $this->withToken($token)->postJson('/api/v1/purchases', [
            'supplier_id' => $supplier['id'],
            'amount_paid' => 4000,
            'items' => [['product_id' => $product['id'], 'qty' => 10, 'unit_cost' => 1050]],
        ])->assertCreated();

        $this->withToken($token)->getJson("/api/v1/products/{$product['id']}")
            ->assertJsonPath('product.stock_qty', 25)
            ->assertJsonPath('product.purchase_price', 1050);

        $this->withToken($token)->getJson("/api/v1/suppliers/{$supplier['id']}/ledger")
            ->assertOk()
            ->assertJsonPath('party.balance', 6500);

        // 4. Void the converted sale -> stock restores 25 -> 30
        $this->withToken($token)->deleteJson("/api/v1/sales/{$converted['id']}")->assertOk();
        $this->withToken($token)->getJson("/api/v1/products/{$product['id']}")
            ->assertJsonPath('product.stock_qty', 30);

        // 5. Offline Sync Push Idempotency
        $syncUuid = (string) Str::uuid();
        $syncPayload = [
            'sales' => [[
                'uuid' => $syncUuid,
                'amount_received' => 1300,
                'items' => [['product_id' => $product['id'], 'qty' => 1]],
            ]],
        ];
        $this->withToken($token)->postJson('/api/v1/sync/push', $syncPayload)
            ->assertOk()
            ->assertJsonPath('sales.0.status', 'synced');
        $this->withToken($token)->postJson('/api/v1/sync/push', $syncPayload)
            ->assertOk()
            ->assertJsonPath('sales.0.status', 'already_synced');
    }
}

<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReportsAndDashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_dashboard_expenses_manual_profits_and_reports_endpoints(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'business_name' => 'Reports Store',
            'owner_name' => 'Owner R',
            'email' => 'reports@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ])->assertCreated();
        $token = $reg->json('token');

        $prod = $this->withToken($token)->postJson('/api/v1/products', [
            'name' => 'Coffee Jar',
            'purchase_price' => 500,
            'sale_price' => 750,
            'wholesale_price' => 680,
            'stock_qty' => 10,
            'low_stock_alert' => 3,
        ])->assertCreated()->json('product');

        $this->withToken($token)->postJson('/api/v1/sales', [
            'amount_received' => 1500,
            'items' => [['product_id' => $prod['id'], 'qty' => 2]],
        ])->assertCreated();

        $this->withToken($token)->postJson('/api/v1/expenses', [
            'title' => 'Shop Rent',
            'amount' => 300,
        ])->assertCreated();

        $this->withToken($token)->postJson('/api/v1/manual-profits', [
            'title' => 'Delivery Fee',
            'amount' => 150,
        ])->assertCreated();

        $this->withToken($token)->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('periods.today.total_sales', 1500)
            ->assertJsonPath('periods.today.total_profit', 500)
            ->assertJsonPath('kpis.total_expenses', 300)
            ->assertJsonPath('kpis.stock_purchase_value', 4000);

        $this->withToken($token)->getJson('/api/v1/reports/top-selling')
            ->assertOk()
            ->assertJsonPath('top_selling.0.units_sold', 2);

        $this->withToken($token)->getJson('/api/v1/reports/stock-valuation')
            ->assertOk()
            ->assertJsonPath('summary.sale_value', 6000);

        $this->withToken($token)->getJson('/api/v1/reports/profit-loss')
            ->assertOk()
            ->assertJsonPath('gross_profit', 500)
            ->assertJsonPath('net_profit', 350); // 500 gross + 150 manual - 300 expense
    }
}

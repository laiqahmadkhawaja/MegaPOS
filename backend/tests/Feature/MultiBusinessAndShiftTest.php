<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MultiBusinessAndShiftTest extends TestCase
{
    use RefreshDatabase;

    public function test_services_serials_shifts_returns_jobs_rentals_and_expiry_reports(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'business_name' => 'All-In-One Super Hub',
            'business_type' => 'all_in_one',
            'owner_name' => 'Owner Hub',
            'email' => 'hub@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ])->assertCreated();
        $token = $reg->json('token');

        // 1. Open Cash Shift with 1000
        $shift = $this->withToken($token)->postJson('/api/v1/shifts/open', [
            'opening_cash' => 1000,
        ])->assertCreated()->json('shift');

        // 2. Create Service item (Car Wash) + Electronics Serial item + Medical Expiring item
        $wash = $this->withToken($token)->postJson('/api/v1/products', [
            'item_type' => 'service',
            'name' => 'Full Car Wash & Polish',
            'purchase_price' => 0,
            'sale_price' => 1500,
            'unit' => 'Service',
        ])->assertCreated()->json('product');

        $phone = $this->withToken($token)->postJson('/api/v1/products', [
            'item_type' => 'product',
            'name' => 'Smartphone X',
            'brand' => 'TechBrand',
            'variant_spec' => '128GB Black',
            'purchase_price' => 40000,
            'sale_price' => 45000,
            'stock_qty' => 5,
            'warranty_months' => 12,
            'track_serial' => true,
        ])->assertCreated()->json('product');

        $med = $this->withToken($token)->postJson('/api/v1/products', [
            'item_type' => 'product',
            'name' => 'Amoxil 500mg',
            'batch_no' => 'B-2026-09',
            'rack_location' => 'R-A4',
            'purchase_price' => 100,
            'sale_price' => 140,
            'stock_qty' => 10,
            'expiry_date' => now()->addDays(10)->toDateString(),
        ])->assertCreated()->json('product');

        // 3. Create Workshop Job Sale (Service + Product with Serial)
        $jobSale = $this->withToken($token)->postJson('/api/v1/sales', [
            'vehicle_no' => 'LEA-2026',
            'assigned_staff' => 'Ustad Bilal',
            'job_status' => 'pending',
            'amount_received' => 46500,
            'payment_method' => 'cash',
            'items' => [
                ['product_id' => $wash['id'], 'qty' => 1],
                ['product_id' => $phone['id'], 'qty' => 1, 'serial_number' => 'IMEI-99887766'],
            ],
        ])->assertCreated()->json('sale');

        $this->assertEquals('IMEI-99887766', $jobSale['items'][1]['serial_number']);
        $this->assertEquals(12, $jobSale['items'][1]['warranty_months']);

        // Update Job Status
        $this->withToken($token)->patchJson("/api/v1/sales/{$jobSale['id']}/status", [
            'job_status' => 'ready',
        ])->assertOk()->assertJsonPath('sale.job_status', 'ready');

        // 4. Rental Booking
        $rental = $this->withToken($token)->postJson('/api/v1/sales', [
            'doc_type' => 'booking',
            'rental_start_date' => now()->toDateString(),
            'rental_end_date' => now()->addDays(2)->toDateString(),
            'book_days' => 3,
            'rental_id_number' => '35202-1234567-1',
            'security_deposit' => 5000,
            'rental_status' => 'active',
            'amount_received' => 1500,
            'items' => [['product_id' => $wash['id'], 'qty' => 1]],
        ])->assertCreated()->json('sale');

        $this->withToken($token)->patchJson("/api/v1/sales/{$rental['id']}/status", [
            'rental_status' => 'returned',
        ])->assertOk()->assertJsonPath('sale.rental_status', 'returned');

        // 5. Return Smartphone X via cash refund -> stock restores 4 -> 5
        $saleItemId = $jobSale['items'][1]['id'];
        $this->withToken($token)->postJson("/api/v1/sales/{$jobSale['id']}/return", [
            'refund_method' => 'cash',
            'reason' => 'Customer exchanged model',
            'items' => [['sale_item_id' => $saleItemId, 'qty' => 1]],
        ])->assertCreated()->assertJsonPath('sale_return.total_refund', 45000);

        $this->withToken($token)->getJson("/api/v1/products/{$phone['id']}")
            ->assertJsonPath('product.stock_qty', 5);

        // 6. Check current shift math: 1000 open + 46500 + 1500 cash sales - 45000 cash refund = 4000 expected
        $this->withToken($token)->getJson('/api/v1/shifts/current')
            ->assertOk()
            ->assertJsonPath('shift.expected_cash', 4000);

        $this->withToken($token)->postJson("/api/v1/shifts/{$shift['id']}/close", [
            'actual_cash' => 3950,
        ])->assertOk()->assertJsonPath('shift.variance', -50);

        // 7. Expiry report includes Amoxil 500mg
        $this->withToken($token)->getJson('/api/v1/reports/expiry?days=30')
            ->assertOk()
            ->assertJsonCount(1, 'expiring_soon')
            ->assertJsonPath('expiring_soon.0.id', $med['id']);
    }
}

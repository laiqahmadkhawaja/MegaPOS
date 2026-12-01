<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('businesses', function (Blueprint $table) {
            $table->string('business_type', 40)->default('general_mart')->after('slug');
            $table->json('feature_flags')->nullable()->after('receipt_labels');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->enum('item_type', ['product', 'service'])->default('product')->after('category_id');
            $table->string('brand', 80)->nullable()->after('name');
            $table->string('variant_spec', 120)->nullable()->after('brand');
            $table->string('rack_location', 64)->nullable()->after('variant_spec');
            $table->string('batch_no', 64)->nullable()->after('barcode');
            $table->unsignedSmallInteger('warranty_months')->default(0)->after('expiry_date');
            $table->boolean('track_serial')->default(false)->after('warranty_months');
            $table->decimal('default_discount_percent', 5, 2)->default(0)->after('wholesale_price');
        });

        Schema::create('cash_shifts', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('business_id')->constrained('businesses')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->enum('status', ['open', 'closed'])->default('open');
            $table->decimal('opening_cash', 14, 2)->default(0);
            $table->decimal('cash_sales', 14, 2)->default(0);
            $table->decimal('cash_refunds', 14, 2)->default(0);
            $table->decimal('cash_expenses', 14, 2)->default(0);
            $table->decimal('expected_cash', 14, 2)->default(0);
            $table->decimal('actual_cash', 14, 2)->nullable();
            $table->decimal('variance', 14, 2)->nullable();
            $table->timestamp('opened_at');
            $table->timestamp('closed_at')->nullable();
            $table->string('note')->nullable();
            $table->timestamps();
            $table->index(['business_id', 'branch_id', 'status']);
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->foreignId('shift_id')->nullable()->after('created_by')->constrained('cash_shifts')->nullOnDelete();
            $table->string('vehicle_no', 64)->nullable()->after('sales_person');
            $table->string('assigned_staff', 100)->nullable()->after('vehicle_no');
            $table->enum('job_status', ['pending', 'in_progress', 'ready', 'completed'])->nullable()->after('assigned_staff');
            $table->string('rental_id_number', 64)->nullable()->after('book_days');
            $table->decimal('security_deposit', 14, 2)->default(0)->after('rental_id_number');
            $table->enum('rental_status', ['booked', 'active', 'returned'])->nullable()->after('security_deposit');
            $table->timestamp('returned_at')->nullable()->after('rental_status');
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->string('serial_number', 100)->nullable()->after('barcode');
            $table->unsignedSmallInteger('warranty_months')->default(0)->after('serial_number');
            $table->string('batch_no', 64)->nullable()->after('warranty_months');
            $table->decimal('returned_qty', 12, 3)->default(0)->after('qty');
        });

        Schema::create('sale_returns', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('business_id')->constrained('businesses')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('sale_id')->constrained('sales')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('return_no', 40);
            $table->decimal('total_refund', 14, 2)->default(0);
            $table->enum('refund_method', ['cash', 'bank_transfer', 'khata_adjustment'])->default('cash');
            $table->string('reason')->nullable();
            $table->date('return_date');
            $table->timestamps();
            $table->softDeletes();
            $table->unique(['business_id', 'return_no']);
        });

        Schema::create('sale_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sale_return_id')->constrained('sale_returns')->cascadeOnDelete();
            $table->foreignId('sale_item_id')->constrained('sale_items')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('product_name');
            $table->decimal('qty', 12, 3);
            $table->decimal('unit_price', 14, 2);
            $table->decimal('line_refund', 14, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_return_items');
        Schema::dropIfExists('sale_returns');

        Schema::table('sale_items', function (Blueprint $table) {
            $table->dropColumn(['serial_number', 'warranty_months', 'batch_no', 'returned_qty']);
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->dropConstrainedForeignId('shift_id');
            $table->dropColumn([
                'vehicle_no',
                'assigned_staff',
                'job_status',
                'rental_id_number',
                'security_deposit',
                'rental_status',
                'returned_at',
            ]);
        });

        Schema::dropIfExists('cash_shifts');

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn([
                'item_type',
                'brand',
                'variant_spec',
                'rack_location',
                'batch_no',
                'warranty_months',
                'track_serial',
                'default_discount_percent',
            ]);
        });

        Schema::table('businesses', function (Blueprint $table) {
            $table->dropColumn(['business_type', 'feature_flags']);
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('business_id')->constrained('businesses')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->enum('doc_type', ['sale', 'estimate', 'booking'])->default('sale');
            $table->enum('price_mode', ['retail', 'wholesale'])->default('retail');
            $table->string('bill_no', 40);
            $table->string('customer_name')->default('Walk-in Customer');
            $table->string('customer_phone', 50)->nullable();
            $table->string('sales_person')->nullable();
            $table->unsignedInteger('total_items')->default(0);
            $table->decimal('total_units', 12, 3)->default(0);
            $table->decimal('subtotal', 14, 2)->default(0);
            $table->decimal('overall_discount', 14, 2)->default(0);
            $table->decimal('tax_amount', 14, 2)->default(0);
            $table->decimal('grand_total', 14, 2)->default(0);
            $table->decimal('amount_received', 14, 2)->default(0);
            $table->decimal('change_given', 14, 2)->default(0);
            $table->decimal('pending_amount', 14, 2)->default(0);
            $table->decimal('total_profit', 14, 2)->default(0);
            $table->string('payment_method', 40)->default('cash');
            $table->enum('payment_status', ['paid', 'partial', 'pending'])->default('paid');
            $table->date('sale_date');
            $table->date('rental_start_date')->nullable();
            $table->date('rental_end_date')->nullable();
            $table->unsignedInteger('book_days')->nullable();
            $table->unsignedBigInteger('converted_from_id')->nullable();
            $table->text('note')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['business_id', 'branch_id', 'doc_type', 'sale_date'], 'sales_biz_br_type_date_idx');
            $table->unique(['business_id', 'bill_no']);
        });

        Schema::create('sale_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sale_id')->constrained('sales')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('product_name');
            $table->string('barcode', 64)->nullable();
            $table->string('unit', 32)->default('Pcs');
            $table->decimal('qty', 12, 3);
            $table->decimal('unit_cost', 14, 2)->default(0);
            $table->decimal('unit_price', 14, 2);
            $table->decimal('discount_percent', 5, 2)->default(0);
            $table->decimal('line_total', 14, 2);
            $table->decimal('line_profit', 14, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('purchases', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('business_id')->constrained('businesses')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->enum('doc_type', ['purchase', 'estimate'])->default('purchase');
            $table->string('bill_no', 40);
            $table->string('supplier_name')->default('Walk-in Supplier');
            $table->string('supplier_phone', 50)->nullable();
            $table->unsignedInteger('total_items')->default(0);
            $table->decimal('total_units', 12, 3)->default(0);
            $table->decimal('subtotal', 14, 2)->default(0);
            $table->decimal('overall_discount', 14, 2)->default(0);
            $table->decimal('grand_total', 14, 2)->default(0);
            $table->decimal('amount_paid', 14, 2)->default(0);
            $table->decimal('pending_amount', 14, 2)->default(0);
            $table->string('payment_method', 40)->default('cash');
            $table->enum('payment_status', ['paid', 'partial', 'pending'])->default('paid');
            $table->date('purchase_date');
            $table->unsignedBigInteger('converted_from_id')->nullable();
            $table->text('note')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['business_id', 'branch_id', 'doc_type', 'purchase_date'], 'purch_biz_br_type_date_idx');
            $table->unique(['business_id', 'bill_no']);
        });

        Schema::create('purchase_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_id')->constrained('purchases')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('product_name');
            $table->string('barcode', 64)->nullable();
            $table->string('unit', 32)->default('Pcs');
            $table->decimal('qty', 12, 3);
            $table->decimal('unit_cost', 14, 2);
            $table->decimal('discount_percent', 5, 2)->default(0);
            $table->decimal('line_total', 14, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_items');
        Schema::dropIfExists('purchases');
        Schema::dropIfExists('sale_items');
        Schema::dropIfExists('sales');
    }
};

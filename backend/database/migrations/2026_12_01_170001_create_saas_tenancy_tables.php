<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('name');
            $table->decimal('price_monthly', 12, 2)->default(0);
            $table->string('currency', 10)->default('PKR');
            $table->unsignedInteger('max_branches')->default(1);
            $table->unsignedInteger('max_staff')->default(3);
            $table->unsignedInteger('max_products')->default(500);
            $table->json('features')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('businesses', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('phone', 50)->nullable();
            $table->string('address')->nullable();
            $table->string('currency_symbol', 16)->default('Rs');
            $table->string('currency_code', 10)->default('PKR');
            $table->decimal('tax_rate', 5, 2)->default(0);
            $table->enum('paper_size', ['58mm', '80mm', 'A4'])->default('80mm');
            $table->string('logo_path')->nullable();
            $table->string('qr_title')->nullable();
            $table->string('qr_image_path')->nullable();
            $table->string('thank_you_note')->default('Thank you for shopping with us!');
            $table->string('default_sales_person')->nullable();
            $table->json('receipt_labels')->nullable();
            $table->boolean('allow_negative_stock')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained('businesses')->cascadeOnDelete();
            $table->foreignId('plan_id')->constrained('plans');
            $table->enum('status', ['trial', 'active', 'past_due', 'suspended'])->default('trial');
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->string('notes')->nullable();
            $table->timestamps();
            $table->index(['business_id', 'status']);
        });

        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('business_id')->constrained('businesses')->cascadeOnDelete();
            $table->string('name');
            $table->string('code', 30)->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('address')->nullable();
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();
            $table->index(['business_id', 'is_active']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->uuid('uuid')->nullable()->unique()->after('id');
            $table->foreignId('business_id')->nullable()->after('uuid')->constrained('businesses')->nullOnDelete();
            $table->foreignId('branch_id')->nullable()->after('business_id')->constrained('branches')->nullOnDelete();
            $table->string('phone', 50)->nullable()->after('email');
            $table->enum('role', ['owner', 'manager', 'cashier'])->default('owner')->after('password');
            $table->json('permissions')->nullable()->after('role');
            $table->boolean('is_super_admin')->default(false)->after('permissions');
            $table->boolean('is_active')->default(true)->after('is_super_admin');
            $table->softDeletes();
            $table->index(['business_id', 'role']);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('branch_id');
            $table->dropConstrainedForeignId('business_id');
            $table->dropColumn(['uuid', 'phone', 'role', 'permissions', 'is_super_admin', 'is_active', 'deleted_at']);
        });
        Schema::dropIfExists('branches');
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('businesses');
        Schema::dropIfExists('plans');
    }
};

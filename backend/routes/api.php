<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BranchController;
use App\Http\Controllers\Api\V1\BusinessSettingsController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\FinanceController;
use App\Http\Controllers\Api\V1\PartyController;
use App\Http\Controllers\Api\V1\ProductCategoryController;
use App\Http\Controllers\Api\V1\ProductController;
use App\Http\Controllers\Api\V1\PurchaseController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\SaleController;
use App\Http\Controllers\Api\V1\ShiftController;
use App\Http\Controllers\Api\V1\StaffController;
use App\Http\Controllers\Api\V1\SuperAdminController;
use App\Http\Controllers\Api\V1\SyncController;
use App\Support\IndustryPreset;
use App\Support\Permission;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', fn () => response()->json(['status' => 'ok', 'app' => 'MegaPOS SaaS API']));
    Route::get('/presets', fn () => response()->json(['presets' => IndustryPreset::PRESETS]));

    // Public auth & SaaS onboarding
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/login', [AuthController::class, 'login']);

    Route::middleware(['auth:sanctum', 'active.business'])->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);

        Route::get('/dashboard/summary', [DashboardController::class, 'summary']);

        // Cash Drawer Shifts
        Route::get('/shifts', [ShiftController::class, 'index']);
        Route::get('/shifts/current', [ShiftController::class, 'current']);
        Route::post('/shifts/open', [ShiftController::class, 'open']);
        Route::post('/shifts/{shift}/close', [ShiftController::class, 'close']);

        // Business Settings & Branches
        Route::get('/business-settings', [BusinessSettingsController::class, 'show']);
        Route::post('/business-settings', [BusinessSettingsController::class, 'update'])
            ->middleware('perm:' . Permission::MANAGE_SETTINGS);

        Route::get('/branches', [BranchController::class, 'index']);
        Route::post('/branches', [BranchController::class, 'store'])->middleware('perm:' . Permission::MANAGE_SETTINGS);
        Route::put('/branches/{branch}', [BranchController::class, 'update'])->middleware('perm:' . Permission::MANAGE_SETTINGS);
        Route::delete('/branches/{branch}', [BranchController::class, 'destroy'])->middleware('perm:' . Permission::MANAGE_SETTINGS);

        // Staff RBAC
        Route::get('/staff', [StaffController::class, 'index'])->middleware('perm:' . Permission::MANAGE_STAFF);
        Route::post('/staff', [StaffController::class, 'store'])->middleware('perm:' . Permission::MANAGE_STAFF);
        Route::put('/staff/{staff}', [StaffController::class, 'update'])->middleware('perm:' . Permission::MANAGE_STAFF);
        Route::delete('/staff/{staff}', [StaffController::class, 'destroy'])->middleware('perm:' . Permission::MANAGE_STAFF);

        // Product Categories & Catalog
        Route::get('/categories', [ProductCategoryController::class, 'index']);
        Route::post('/categories', [ProductCategoryController::class, 'store'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);
        Route::put('/categories/{category}', [ProductCategoryController::class, 'update'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);
        Route::delete('/categories/{category}', [ProductCategoryController::class, 'destroy'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);

        Route::get('/products', [ProductController::class, 'index']);
        Route::get('/products/{product}', [ProductController::class, 'show']);
        Route::get('/products/{product}/movements', [ProductController::class, 'movements']);
        Route::post('/products', [ProductController::class, 'store'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);
        Route::post('/products/bulk-import', [ProductController::class, 'bulkImport'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);
        Route::put('/products/{product}', [ProductController::class, 'update'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);
        Route::post('/products/{product}', [ProductController::class, 'update'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);
        Route::delete('/products/{product}', [ProductController::class, 'destroy'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);
        Route::post('/products/{product}/adjust-stock', [ProductController::class, 'adjustStock'])->middleware('perm:' . Permission::MANAGE_PRODUCTS);

        // Sales, Estimates, Workshop Jobs, Rentals & Returns
        Route::get('/sales', [SaleController::class, 'index']);
        Route::post('/sales', [SaleController::class, 'store']);
        Route::get('/sales/{sale}', [SaleController::class, 'show']);
        Route::patch('/sales/{sale}/status', [SaleController::class, 'updateStatus']);
        Route::post('/sales/{sale}/convert-estimate', [SaleController::class, 'convertEstimate']);
        Route::post('/sales/{sale}/return', [SaleController::class, 'storeReturn']);
        Route::delete('/sales/{sale}', [SaleController::class, 'destroy'])->middleware('perm:' . Permission::VOID_SALE);

        Route::get('/returns', [SaleController::class, 'returns']);

        // Purchases & Purchase Estimates
        Route::get('/purchases', [PurchaseController::class, 'index']);
        Route::post('/purchases', [PurchaseController::class, 'store'])->middleware('perm:' . Permission::MANAGE_PURCHASES);
        Route::get('/purchases/{purchase}', [PurchaseController::class, 'show']);
        Route::delete('/purchases/{purchase}', [PurchaseController::class, 'destroy'])->middleware('perm:' . Permission::MANAGE_PURCHASES);

        // Customers, Suppliers & Khata Ledgers
        foreach (['customers' => 'customer', 'suppliers' => 'supplier'] as $uri => $kind) {
            Route::get("/{$uri}", [PartyController::class, 'index'])->defaults('kind', $kind);
            Route::post("/{$uri}", [PartyController::class, 'store'])->defaults('kind', $kind);
            Route::put("/{$uri}/{id}", [PartyController::class, 'update'])->defaults('kind', $kind);
            Route::delete("/{$uri}/{id}", [PartyController::class, 'destroy'])->defaults('kind', $kind);
            Route::get("/{$uri}/{id}/ledger", [PartyController::class, 'ledger'])->defaults('kind', $kind);
            Route::post("/{$uri}/{id}/transactions", [PartyController::class, 'addTransaction'])
                ->defaults('kind', $kind)
                ->middleware('perm:' . Permission::MANAGE_KHATA);
        }

        // Expenses & Manual Profits
        Route::get('/expense-categories', [FinanceController::class, 'expenseCategories']);
        Route::post('/expense-categories', [FinanceController::class, 'storeExpenseCategory'])->middleware('perm:' . Permission::MANAGE_EXPENSES);
        Route::get('/expenses', [FinanceController::class, 'expenses']);
        Route::post('/expenses', [FinanceController::class, 'storeExpense'])->middleware('perm:' . Permission::MANAGE_EXPENSES);
        Route::delete('/expenses/{expense}', [FinanceController::class, 'deleteExpense'])->middleware('perm:' . Permission::MANAGE_EXPENSES);

        Route::get('/manual-profits', [FinanceController::class, 'manualProfits']);
        Route::post('/manual-profits', [FinanceController::class, 'storeManualProfit'])->middleware('perm:' . Permission::MANAGE_EXPENSES);
        Route::delete('/manual-profits/{manualProfit}', [FinanceController::class, 'deleteManualProfit'])->middleware('perm:' . Permission::MANAGE_EXPENSES);

        // Reports
        Route::middleware('perm:' . Permission::VIEW_REPORTS)->prefix('reports')->group(function () {
            Route::get('/top-selling', [ReportController::class, 'topSelling']);
            Route::get('/stock-valuation', [ReportController::class, 'stockValuation']);
            Route::get('/expiry', [ReportController::class, 'expiry']);
            Route::get('/profit-loss', [ReportController::class, 'profitLoss']);
        });

        // Mobile Offline-First Sync Contract
        Route::get('/sync/pull', [SyncController::class, 'pull']);
        Route::post('/sync/push', [SyncController::class, 'push']);

        // SaaS Super Admin Console
        Route::middleware('super.admin')->prefix('admin')->group(function () {
            Route::get('/overview', [SuperAdminController::class, 'overview']);
            Route::get('/plans', [SuperAdminController::class, 'plans']);
            Route::get('/businesses', [SuperAdminController::class, 'businesses']);
            Route::patch('/businesses/{business}/status', [SuperAdminController::class, 'updateBusinessStatus']);
            Route::post('/businesses/{business}/subscription', [SuperAdminController::class, 'assignSubscription']);
        });
    });
});

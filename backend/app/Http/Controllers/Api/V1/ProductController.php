<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Services\InventoryService;
use App\Services\PlanQuotaService;
use App\Support\ApiSerializer;
use App\Support\TenantContext;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Manages products, services, batches/expiry, serial/warranty, stock adjustments, and bulk import.
 */
class ProductController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $query = Product::query()
            ->where('branch_id', $branch->id)
            ->with('category:id,name');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%")
                    ->orWhere('variant_spec', 'like', "%{$search}%")
                    ->orWhere('barcode', 'like', "%{$search}%")
                    ->orWhere('batch_no', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        if ($categoryId = $request->query('category_id')) {
            $query->where('category_id', $categoryId);
        }

        if ($itemType = $request->query('item_type')) {
            $query->where('item_type', $itemType);
        }

        if ($status = $request->query('stock_status')) {
            $today = Carbon::today()->toDateString();
            $soon = Carbon::today()->addDays(30)->toDateString();
            match ($status) {
                'in_stock' => $query->where('item_type', 'product')->where('stock_qty', '>', 0),
                'low_stock' => $query->where('item_type', 'product')->where('stock_qty', '>', 0)->whereColumn('stock_qty', '<=', 'low_stock_alert'),
                'out_of_stock' => $query->where('item_type', 'product')->where('stock_qty', '<=', 0),
                'expiring_soon' => $query->whereNotNull('expiry_date')->whereBetween('expiry_date', [$today, $soon]),
                'expired' => $query->whereNotNull('expiry_date')->where('expiry_date', '<', $today),
                default => null,
            };
        }

        $products = $query->orderBy('name')->get()->map(fn (Product $p) => ApiSerializer::product($p, $user));

        return response()->json(['products' => $products]);
    }

    public function store(Request $request, PlanQuotaService $quota, InventoryService $inventory): JsonResponse
    {
        $user = $request->user();
        $quota->ensureCanCreate($user->business, 'product');
        $branch = TenantContext::resolveBranch($request, $user);

        $validated = $this->validateProduct($request);
        if (! empty($validated['category_id'])) {
            ProductCategory::query()->where('business_id', $user->business_id)->findOrFail($validated['category_id']);
        }

        if (empty($validated['barcode'])) {
            $validated['barcode'] = (string) random_int(100000000000, 999999999999);
        }

        $product = DB::transaction(function () use ($request, $user, $branch, $validated, $inventory) {
            $imagePath = $request->hasFile('image')
                ? '/storage/' . $request->file('image')->store("tenants/{$user->business_id}/products", 'public')
                : null;

            $initialStock = (float) ($validated['stock_qty'] ?? 0);
            $itemType = $validated['item_type'] ?? 'product';
            unset($validated['image']);

            $product = Product::create(array_merge($validated, [
                'branch_id' => $branch->id,
                'item_type' => $itemType,
                'stock_qty' => 0,
                'image_path' => $imagePath,
            ]));

            if ($itemType === 'product' && $initialStock != 0.0) {
                $inventory->adjustStock(
                    productId: $product->id,
                    businessId: $user->business_id,
                    branchId: $branch->id,
                    qtyDelta: $initialStock,
                    movementType: 'opening',
                    unitCost: (float) $product->purchase_price,
                    note: 'Opening stock',
                    userId: $user->id,
                    allowNegative: true,
                );
            }

            return $product->fresh('category:id,name');
        });

        return response()->json(['product' => ApiSerializer::product($product, $user)], 201);
    }

    public function show(Request $request, Product $product): JsonResponse
    {
        $product->load('category:id,name');
        return response()->json(['product' => ApiSerializer::product($product, $request->user())]);
    }

    public function update(Request $request, Product $product): JsonResponse
    {
        $user = $request->user();
        $validated = $this->validateProduct($request, isUpdate: true);

        if (! empty($validated['category_id'])) {
            ProductCategory::query()->where('business_id', $user->business_id)->findOrFail($validated['category_id']);
        }

        if ($request->hasFile('image')) {
            $validated['image_path'] = '/storage/' . $request->file('image')->store("tenants/{$user->business_id}/products", 'public');
        }
        unset($validated['image'], $validated['stock_qty']);

        $product->update($validated);
        return response()->json(['product' => ApiSerializer::product($product->fresh('category:id,name'), $user)]);
    }

    public function destroy(Product $product): JsonResponse
    {
        $product->delete();
        return response()->json(['message' => 'Product deleted.']);
    }

    public function adjustStock(Request $request, Product $product, InventoryService $inventory): JsonResponse
    {
        $validated = $request->validate([
            'qty_delta' => ['required', 'numeric', 'not_in:0'],
            'movement_type' => ['sometimes', 'in:adjustment,return,opening'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $user = $request->user();
        $movement = DB::transaction(fn () => $inventory->adjustStock(
            productId: $product->id,
            businessId: $user->business_id,
            branchId: $product->branch_id,
            qtyDelta: (float) $validated['qty_delta'],
            movementType: $validated['movement_type'] ?? 'adjustment',
            unitCost: (float) $product->purchase_price,
            note: $validated['note'] ?? 'Manual stock adjustment',
            userId: $user->id,
            allowNegative: (bool) $user->business->allow_negative_stock,
        ));

        return response()->json([
            'product' => ApiSerializer::product($product->fresh('category:id,name'), $user),
            'movement' => $movement,
        ]);
    }

    public function movements(Product $product): JsonResponse
    {
        $movements = $product->movements()->with('creator:id,name')->limit(100)->get();
        return response()->json(['product' => $product, 'movements' => $movements]);
    }

    public function bulkImport(Request $request, InventoryService $inventory): JsonResponse
    {
        $validated = $request->validate([
            'products' => ['required', 'array', 'min:1', 'max:200'],
            'products.*.name' => ['required', 'string', 'max:150'],
            'products.*.category_name' => ['nullable', 'string', 'max:100'],
            'products.*.brand' => ['nullable', 'string', 'max:80'],
            'products.*.variant_spec' => ['nullable', 'string', 'max:120'],
            'products.*.purchase_price' => ['required', 'numeric', 'min:0'],
            'products.*.sale_price' => ['required', 'numeric', 'min:0'],
            'products.*.wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'products.*.unit' => ['nullable', 'string', 'max:32'],
            'products.*.barcode' => ['nullable', 'string', 'max:64'],
            'products.*.stock_qty' => ['nullable', 'numeric', 'min:0'],
            'products.*.low_stock_alert' => ['nullable', 'numeric', 'min:0'],
        ]);

        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);

        $created = DB::transaction(function () use ($validated, $user, $branch, $inventory) {
            $count = 0;
            foreach ($validated['products'] as $row) {
                $catId = null;
                if (! empty($row['category_name'])) {
                    $cat = ProductCategory::query()->firstOrCreate(
                        ['business_id' => $user->business_id, 'name' => trim($row['category_name'])],
                        ['is_active' => true]
                    );
                    $catId = $cat->id;
                }

                $product = Product::create([
                    'branch_id' => $branch->id,
                    'category_id' => $catId,
                    'name' => $row['name'],
                    'brand' => $row['brand'] ?? null,
                    'variant_spec' => $row['variant_spec'] ?? null,
                    'barcode' => $row['barcode'] ?: (string) random_int(100000000000, 999999999999),
                    'purchase_price' => $row['purchase_price'],
                    'sale_price' => $row['sale_price'],
                    'wholesale_price' => $row['wholesale_price'] ?? $row['sale_price'],
                    'unit' => $row['unit'] ?? 'Pcs',
                    'stock_qty' => 0,
                    'low_stock_alert' => $row['low_stock_alert'] ?? 5,
                ]);

                $qty = (float) ($row['stock_qty'] ?? 0);
                if ($qty > 0) {
                    $inventory->adjustStock(
                        productId: $product->id,
                        businessId: $user->business_id,
                        branchId: $branch->id,
                        qtyDelta: $qty,
                        movementType: 'opening',
                        unitCost: (float) $product->purchase_price,
                        note: 'Bulk import opening stock',
                        userId: $user->id,
                        allowNegative: true,
                    );
                }
                $count++;
            }
            return $count;
        });

        return response()->json(['imported' => $created], 201);
    }

    private function validateProduct(Request $request, bool $isUpdate = false): array
    {
        $req = $isUpdate ? 'sometimes' : 'required';
        return $request->validate([
            'category_id' => ['nullable', 'integer'],
            'item_type' => ['sometimes', 'in:product,service'],
            'name' => [$req, 'string', 'max:150'],
            'brand' => ['nullable', 'string', 'max:80'],
            'variant_spec' => ['nullable', 'string', 'max:120'],
            'rack_location' => ['nullable', 'string', 'max:64'],
            'sku' => ['nullable', 'string', 'max:64'],
            'barcode' => ['nullable', 'string', 'max:64'],
            'batch_no' => ['nullable', 'string', 'max:64'],
            'purchase_price' => [$req, 'numeric', 'min:0'],
            'sale_price' => [$req, 'numeric', 'min:0'],
            'wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'default_discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'unit' => ['nullable', 'string', 'max:32'],
            'stock_qty' => ['nullable', 'numeric'],
            'low_stock_alert' => ['nullable', 'numeric', 'min:0'],
            'expiry_date' => ['nullable', 'date'],
            'warranty_months' => ['nullable', 'integer', 'min:0', 'max:120'],
            'track_serial' => ['sometimes', 'boolean'],
            'is_rental' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);
    }
}

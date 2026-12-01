<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Branch-level product or service item supporting batch/expiry, serial/warranty, and variants.
 */
class Product extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $fillable = [
        'uuid',
        'business_id',
        'branch_id',
        'category_id',
        'item_type',
        'name',
        'brand',
        'variant_spec',
        'rack_location',
        'sku',
        'barcode',
        'batch_no',
        'purchase_price',
        'sale_price',
        'wholesale_price',
        'default_discount_percent',
        'unit',
        'stock_qty',
        'low_stock_alert',
        'expiry_date',
        'warranty_months',
        'track_serial',
        'is_rental',
        'image_path',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'purchase_price' => 'float',
            'sale_price' => 'float',
            'wholesale_price' => 'float',
            'default_discount_percent' => 'float',
            'stock_qty' => 'float',
            'low_stock_alert' => 'float',
            'expiry_date' => 'date:Y-m-d',
            'warranty_months' => 'integer',
            'track_serial' => 'boolean',
            'is_rental' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ProductCategory::class, 'category_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class)->latest('id');
    }
}

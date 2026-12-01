<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Normalized line item for a sale, estimate, job card, or booking.
 */
class SaleItem extends Model
{
    protected $fillable = [
        'sale_id',
        'product_id',
        'product_name',
        'barcode',
        'serial_number',
        'warranty_months',
        'batch_no',
        'unit',
        'qty',
        'returned_qty',
        'unit_cost',
        'unit_price',
        'discount_percent',
        'line_total',
        'line_profit',
    ];

    protected function casts(): array
    {
        return [
            'qty' => 'float',
            'returned_qty' => 'float',
            'warranty_months' => 'integer',
            'unit_cost' => 'float',
            'unit_price' => 'float',
            'discount_percent' => 'float',
            'line_total' => 'float',
            'line_profit' => 'float',
        ];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}

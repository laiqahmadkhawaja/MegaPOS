<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Returned line item belonging to a SaleReturn.
 */
class SaleReturnItem extends Model
{
    protected $fillable = [
        'sale_return_id',
        'sale_item_id',
        'product_id',
        'product_name',
        'qty',
        'unit_price',
        'line_refund',
    ];

    protected function casts(): array
    {
        return [
            'qty' => 'float',
            'unit_price' => 'float',
            'line_refund' => 'float',
        ];
    }

    public function saleReturn(): BelongsTo
    {
        return $this->belongsTo(SaleReturn::class);
    }
}

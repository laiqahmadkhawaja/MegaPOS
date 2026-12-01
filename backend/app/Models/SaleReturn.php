<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Sales return / credit note restoring inventory and adjusting cash or Khata.
 */
class SaleReturn extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $fillable = [
        'uuid',
        'business_id',
        'branch_id',
        'sale_id',
        'customer_id',
        'created_by',
        'return_no',
        'total_refund',
        'refund_method',
        'reason',
        'return_date',
    ];

    protected function casts(): array
    {
        return [
            'total_refund' => 'float',
            'return_date' => 'date:Y-m-d',
        ];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleReturnItem::class);
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Supplier stock purchase or purchase estimate document.
 */
class Purchase extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $fillable = [
        'uuid',
        'business_id',
        'branch_id',
        'supplier_id',
        'created_by',
        'doc_type',
        'bill_no',
        'supplier_name',
        'supplier_phone',
        'total_items',
        'total_units',
        'subtotal',
        'overall_discount',
        'grand_total',
        'amount_paid',
        'pending_amount',
        'payment_method',
        'payment_status',
        'purchase_date',
        'converted_from_id',
        'note',
    ];

    protected function casts(): array
    {
        return [
            'total_items' => 'integer',
            'total_units' => 'float',
            'subtotal' => 'float',
            'overall_discount' => 'float',
            'grand_total' => 'float',
            'amount_paid' => 'float',
            'pending_amount' => 'float',
            'purchase_date' => 'date:Y-m-d',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(PurchaseItem::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}

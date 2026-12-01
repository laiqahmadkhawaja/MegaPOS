<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Sale, customer estimate, workshop job, or rental booking document.
 */
class Sale extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $fillable = [
        'uuid',
        'business_id',
        'branch_id',
        'customer_id',
        'created_by',
        'shift_id',
        'doc_type',
        'price_mode',
        'bill_no',
        'customer_name',
        'customer_phone',
        'sales_person',
        'vehicle_no',
        'assigned_staff',
        'job_status',
        'total_items',
        'total_units',
        'subtotal',
        'overall_discount',
        'tax_amount',
        'grand_total',
        'amount_received',
        'change_given',
        'pending_amount',
        'total_profit',
        'payment_method',
        'payment_status',
        'sale_date',
        'rental_start_date',
        'rental_end_date',
        'book_days',
        'rental_id_number',
        'security_deposit',
        'rental_status',
        'returned_at',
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
            'tax_amount' => 'float',
            'grand_total' => 'float',
            'amount_received' => 'float',
            'change_given' => 'float',
            'pending_amount' => 'float',
            'total_profit' => 'float',
            'security_deposit' => 'float',
            'sale_date' => 'date:Y-m-d',
            'rental_start_date' => 'date:Y-m-d',
            'rental_end_date' => 'date:Y-m-d',
            'returned_at' => 'datetime',
            'book_days' => 'integer',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SaleReturn::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}

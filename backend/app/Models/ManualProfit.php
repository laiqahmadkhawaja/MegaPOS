<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Non-POS manual profit record (e.g., commission or service income).
 */
class ManualProfit extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $fillable = [
        'uuid',
        'business_id',
        'branch_id',
        'title',
        'amount',
        'profit_date',
        'note',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
            'profit_date' => 'date:Y-m-d',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Cash drawer shift tracking opening cash, sales, expenses, and closing reconciliation.
 */
class CashShift extends Model
{
    use BelongsToBusiness;

    protected $fillable = [
        'uuid',
        'business_id',
        'branch_id',
        'user_id',
        'status',
        'opening_cash',
        'cash_sales',
        'cash_refunds',
        'cash_expenses',
        'expected_cash',
        'actual_cash',
        'variance',
        'opened_at',
        'closed_at',
        'note',
    ];

    protected function casts(): array
    {
        return [
            'opening_cash' => 'float',
            'cash_sales' => 'float',
            'cash_refunds' => 'float',
            'cash_expenses' => 'float',
            'expected_cash' => 'float',
            'actual_cash' => 'float',
            'variance' => 'float',
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}

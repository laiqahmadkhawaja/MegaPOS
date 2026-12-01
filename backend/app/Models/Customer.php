<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Customer directory entry with Khata opening balance and transaction history.
 */
class Customer extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $fillable = [
        'uuid',
        'business_id',
        'name',
        'phone',
        'address',
        'opening_balance',
        'image_path',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'opening_balance' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(CustomerTransaction::class)->orderByDesc('transaction_date')->orderByDesc('id');
    }

    public function sales(): HasMany
    {
        return $this->hasMany(Sale::class);
    }
}

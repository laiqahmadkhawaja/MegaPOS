<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * SaaS subscription plan defining tenant quotas and feature flags.
 */
class Plan extends Model
{
    protected $fillable = [
        'slug',
        'name',
        'price_monthly',
        'currency',
        'max_branches',
        'max_staff',
        'max_products',
        'features',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'price_monthly' => 'float',
            'max_branches' => 'integer',
            'max_staff' => 'integer',
            'max_products' => 'integer',
            'features' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }
}

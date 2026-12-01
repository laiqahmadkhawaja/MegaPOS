<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Automatically assigns UUID + business_id and isolates queries to the active tenant.
 */
trait BelongsToBusiness
{
    protected static function bootBelongsToBusiness(): void
    {
        static::creating(function (Model $model): void {
            if (empty($model->uuid)) {
                $model->uuid = (string) Str::uuid();
            }
            if (empty($model->business_id) && auth()->check() && auth()->user()?->business_id) {
                $model->business_id = auth()->user()->business_id;
            }
        });

        static::addGlobalScope('business', function (Builder $builder): void {
            if (auth()->check() && auth()->user()?->business_id) {
                $builder->where(
                    $builder->getModel()->getTable() . '.business_id',
                    auth()->user()->business_id
                );
            }
        });
    }
}

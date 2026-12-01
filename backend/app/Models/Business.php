<?php

namespace App\Models;

use App\Support\IndustryPreset;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * Represents a SaaS tenant shop/business.
 */
class Business extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'name',
        'slug',
        'business_type',
        'phone',
        'address',
        'currency_symbol',
        'currency_code',
        'tax_rate',
        'paper_size',
        'logo_path',
        'qr_title',
        'qr_image_path',
        'thank_you_note',
        'default_sales_person',
        'receipt_labels',
        'feature_flags',
        'allow_negative_stock',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'tax_rate' => 'float',
            'receipt_labels' => 'array',
            'feature_flags' => 'array',
            'allow_negative_stock' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Business $business): void {
            if (empty($business->uuid)) {
                $business->uuid = (string) Str::uuid();
            }
            if (empty($business->business_type)) {
                $business->business_type = 'general_mart';
            }
            if (empty($business->feature_flags)) {
                $business->feature_flags = IndustryPreset::defaultFlags($business->business_type);
            }
        });
    }

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function activeSubscription(): HasOne
    {
        return $this->hasOne(Subscription::class)->latestOfMany();
    }
}

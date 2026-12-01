<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Support\IndustryPreset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Manages tenant business profile, industry presets, feature flags, receipt settings, and branding.
 */
class BusinessSettingsController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $business = Business::query()
            ->with('activeSubscription.plan')
            ->findOrFail($request->user()->business_id);

        return response()->json([
            'business' => $business,
            'presets' => IndustryPreset::PRESETS,
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $business = Business::query()->findOrFail($request->user()->business_id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'business_type' => ['sometimes', 'string', 'max:40'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'currency_symbol' => ['sometimes', 'string', 'max:16'],
            'currency_code' => ['sometimes', 'string', 'max:10'],
            'tax_rate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'paper_size' => ['sometimes', 'in:58mm,80mm,A4'],
            'qr_title' => ['nullable', 'string', 'max:120'],
            'thank_you_note' => ['nullable', 'string', 'max:255'],
            'default_sales_person' => ['nullable', 'string', 'max:120'],
            'allow_negative_stock' => ['sometimes', 'boolean'],
            'receipt_labels' => ['nullable', 'array'],
            'feature_flags' => ['nullable'],
            'logo' => ['nullable', 'image', 'max:2048'],
            'qr_image' => ['nullable', 'image', 'max:2048'],
        ]);

        if (isset($validated['feature_flags']) && is_string($validated['feature_flags'])) {
            $decoded = json_decode($validated['feature_flags'], true);
            $validated['feature_flags'] = is_array($decoded) ? $decoded : null;
        }

        if ($request->hasFile('logo')) {
            $validated['logo_path'] = '/storage/' . $request->file('logo')->store("tenants/{$business->id}/branding", 'public');
        }
        if ($request->hasFile('qr_image')) {
            $validated['qr_image_path'] = '/storage/' . $request->file('qr_image')->store("tenants/{$business->id}/branding", 'public');
        }

        unset($validated['logo'], $validated['qr_image']);
        $business->update($validated);

        return response()->json([
            'business' => $business->fresh('activeSubscription.plan'),
            'presets' => IndustryPreset::PRESETS,
        ]);
    }
}

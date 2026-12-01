<?php

namespace App\Support;

/**
 * Industry presets configuring smart modules and units for every local business vertical.
 */
final class IndustryPreset
{
    public const PRESETS = [
        'general_mart' => [
            'label' => 'Mart / Kiryana / General Store',
            'units' => ['Pcs', 'Kg', 'Gram', 'Pack', 'Carton', 'Dozen', 'Litre'],
            'flags' => [
                'batch_expiry' => true,
                'serial_warranty' => false,
                'service_jobs' => false,
                'rental_bookings' => false,
                'variants_specs' => false,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
        'bakery' => [
            'label' => 'Bakery, Sweets & Confectionery',
            'units' => ['Kg', 'Gram', 'Pound', 'Box', 'Tray', 'Pcs', 'Dozen'],
            'flags' => [
                'batch_expiry' => true,
                'serial_warranty' => false,
                'service_jobs' => false,
                'rental_bookings' => false,
                'variants_specs' => true,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
        'medical' => [
            'label' => 'Medical Store / Pharmacy',
            'units' => ['Strip', 'Box', 'Bottle', 'Tablet', 'Tube', 'Vial', 'Pcs'],
            'flags' => [
                'batch_expiry' => true,
                'serial_warranty' => false,
                'service_jobs' => false,
                'rental_bookings' => false,
                'variants_specs' => true,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
        'hardware_paint' => [
            'label' => 'Hardware, Paint, Sanitary & Electric',
            'units' => ['Pcs', 'Gallon', 'Litre', 'Meter', 'Feet', 'Sqft', 'Kg', 'Box'],
            'flags' => [
                'batch_expiry' => false,
                'serial_warranty' => true,
                'service_jobs' => false,
                'rental_bookings' => false,
                'variants_specs' => true,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
        'electronics' => [
            'label' => 'Electronics, Mobile & Appliances',
            'units' => ['Pcs', 'Set', 'Box'],
            'flags' => [
                'batch_expiry' => false,
                'serial_warranty' => true,
                'service_jobs' => true,
                'rental_bookings' => false,
                'variants_specs' => true,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
        'car_wash_workshop' => [
            'label' => 'Car Wash, Auto Workshop & Service',
            'units' => ['Service', 'Job', 'Pcs', 'Litre', 'Set'],
            'flags' => [
                'batch_expiry' => false,
                'serial_warranty' => true,
                'service_jobs' => true,
                'rental_bookings' => false,
                'variants_specs' => true,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
        'rental' => [
            'label' => 'Rent a Car & Equipment Rental',
            'units' => ['Day', 'Hour', 'Trip', 'Event', 'Pcs'],
            'flags' => [
                'batch_expiry' => false,
                'serial_warranty' => false,
                'service_jobs' => true,
                'rental_bookings' => true,
                'variants_specs' => true,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
        'stationery' => [
            'label' => 'Stationery, Book Shop & Printing',
            'units' => ['Pcs', 'Pack', 'Dozen', 'Ream', 'Set', 'Box'],
            'flags' => [
                'batch_expiry' => false,
                'serial_warranty' => false,
                'service_jobs' => true,
                'rental_bookings' => false,
                'variants_specs' => true,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
        'all_in_one' => [
            'label' => 'All-in-One Multi-Business Suite',
            'units' => ['Pcs', 'Kg', 'Litre', 'Meter', 'Box', 'Service', 'Day'],
            'flags' => [
                'batch_expiry' => true,
                'serial_warranty' => true,
                'service_jobs' => true,
                'rental_bookings' => true,
                'variants_specs' => true,
                'shift_register' => true,
                'hold_bills' => true,
                'returns' => true,
            ],
        ],
    ];

    public static function defaultFlags(string $type): array
    {
        return self::PRESETS[$type]['flags'] ?? self::PRESETS['general_mart']['flags'];
    }
}

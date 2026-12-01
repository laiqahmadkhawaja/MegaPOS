<?php

namespace App\Support;

/**
 * Canonical role and granular permission definitions for tenant staff RBAC.
 */
final class Permission
{
    public const VIEW_COST_PRICE = 'view_cost_price';
    public const EDIT_SALE_PRICE = 'edit_sale_price';
    public const APPLY_DISCOUNT = 'apply_discount';
    public const VOID_SALE = 'void_sale';
    public const MANAGE_PRODUCTS = 'manage_products';
    public const MANAGE_PURCHASES = 'manage_purchases';
    public const MANAGE_KHATA = 'manage_khata';
    public const MANAGE_EXPENSES = 'manage_expenses';
    public const VIEW_REPORTS = 'view_reports';
    public const MANAGE_STAFF = 'manage_staff';
    public const MANAGE_SETTINGS = 'manage_settings';

    /** @return list<string> */
    public static function all(): array
    {
        return [
            self::VIEW_COST_PRICE,
            self::EDIT_SALE_PRICE,
            self::APPLY_DISCOUNT,
            self::VOID_SALE,
            self::MANAGE_PRODUCTS,
            self::MANAGE_PURCHASES,
            self::MANAGE_KHATA,
            self::MANAGE_EXPENSES,
            self::VIEW_REPORTS,
            self::MANAGE_STAFF,
            self::MANAGE_SETTINGS,
        ];
    }

    /** @return list<string> */
    public static function defaultsForRole(string $role): array
    {
        return match ($role) {
            'owner' => self::all(),
            'manager' => [
                self::VIEW_COST_PRICE,
                self::EDIT_SALE_PRICE,
                self::APPLY_DISCOUNT,
                self::VOID_SALE,
                self::MANAGE_PRODUCTS,
                self::MANAGE_PURCHASES,
                self::MANAGE_KHATA,
                self::MANAGE_EXPENSES,
                self::VIEW_REPORTS,
            ],
            default => [
                self::APPLY_DISCOUNT,
                self::MANAGE_KHATA,
            ],
        };
    }
}

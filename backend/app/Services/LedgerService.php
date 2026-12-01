<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\CustomerTransaction;
use App\Models\Supplier;
use App\Models\SupplierTransaction;
use Illuminate\Support\Facades\DB;

/**
 * Uniform Khata/Udhaar ledger calculator and transaction recorder for customers and suppliers.
 */
class LedgerService
{
    private const PARTY_MAP = [
        'customer' => [
            'model' => Customer::class,
            'txModel' => CustomerTransaction::class,
            'fk' => 'customer_id',
            'dueTypes' => ['sale_due', 'manual_due'],
            'paidTypes' => ['payment_in'],
        ],
        'supplier' => [
            'model' => Supplier::class,
            'txModel' => SupplierTransaction::class,
            'fk' => 'supplier_id',
            'dueTypes' => ['purchase_due', 'manual_due'],
            'paidTypes' => ['payment_out'],
        ],
    ];

    public function recordTransaction(string $partyKind, array $attributes)
    {
        $cfg = self::PARTY_MAP[$partyKind];
        return $cfg['txModel']::create($attributes);
    }

    /**
     * Returns net balance map keyed by party id: opening + dues - payments + adjustments.
     *
     * @return array<int, array{total_due: float, total_paid: float, balance: float}>
     */
    public function balancesForBusiness(string $partyKind, int $businessId): array
    {
        $cfg = self::PARTY_MAP[$partyKind];
        $parties = $cfg['model']::query()->where('business_id', $businessId)->get(['id', 'opening_balance']);
        $fk = $cfg['fk'];

        $txSums = $cfg['txModel']::query()
            ->where('business_id', $businessId)
            ->select($fk, 'type', DB::raw('SUM(amount) as total'))
            ->groupBy($fk, 'type')
            ->get();

        $grouped = [];
        foreach ($txSums as $row) {
            $grouped[(int) $row->{$fk}][$row->type] = (float) $row->total;
        }

        $result = [];
        foreach ($parties as $party) {
            $types = $grouped[$party->id] ?? [];
            $dues = (float) $party->opening_balance;
            foreach ($cfg['dueTypes'] as $dueType) {
                $dues += $types[$dueType] ?? 0;
            }
            $paid = 0.0;
            foreach ($cfg['paidTypes'] as $paidType) {
                $paid += $types[$paidType] ?? 0;
            }
            $adjustment = $types['adjustment'] ?? 0.0;

            $result[$party->id] = [
                'total_due' => round($dues, 2),
                'total_paid' => round($paid, 2),
                'balance' => round($dues - $paid + $adjustment, 2),
            ];
        }

        return $result;
    }

    public function balanceForParty(string $partyKind, int $businessId, int $partyId): array
    {
        return $this->balancesForBusiness($partyKind, $businessId)[$partyId] ?? [
            'total_due' => 0.0,
            'total_paid' => 0.0,
            'balance' => 0.0,
        ];
    }
}

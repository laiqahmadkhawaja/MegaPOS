<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Supplier;
use App\Services\LedgerService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Uniform CRUD and Khata ledger controller for both Customers and Suppliers.
 */
class PartyController extends Controller
{
    private const MODEL_MAP = [
        'customer' => [
            'model' => Customer::class,
            'fk' => 'customer_id',
            'txTypes' => ['payment_in', 'manual_due', 'adjustment'],
            'defaultTxType' => 'payment_in',
        ],
        'supplier' => [
            'model' => Supplier::class,
            'fk' => 'supplier_id',
            'txTypes' => ['payment_out', 'manual_due', 'adjustment'],
            'defaultTxType' => 'payment_out',
        ],
    ];

    public function index(Request $request, LedgerService $ledger): JsonResponse
    {
        $kind = (string) $request->route('kind');
        $cfg = $this->config($kind);
        $user = $request->user();
        $balances = $ledger->balancesForBusiness($kind, $user->business_id);

        $query = $cfg['model']::query()->orderBy('name');
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        $items = $query->get()->map(function ($party) use ($balances) {
            $stats = $balances[$party->id] ?? ['total_due' => 0.0, 'total_paid' => 0.0, 'balance' => 0.0];
            return array_merge($party->toArray(), $stats);
        });

        return response()->json([
            'parties' => $items,
            'total_balance' => round($items->sum(fn ($p) => max(0, $p['balance'])), 2),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $cfg = $this->config((string) $request->route('kind'));
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'opening_balance' => ['nullable', 'numeric'],
        ]);

        $party = $cfg['model']::create($validated + ['opening_balance' => $validated['opening_balance'] ?? 0]);
        return response()->json(['party' => $party], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $cfg = $this->config((string) $request->route('kind'));
        $party = $cfg['model']::query()->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'opening_balance' => ['nullable', 'numeric'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $party->update($validated);
        return response()->json(['party' => $party]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $kind = (string) $request->route('kind');
        $cfg = $this->config($kind);
        $party = $cfg['model']::query()->findOrFail($id);
        $party->delete();
        return response()->json(['message' => ucfirst($kind) . ' removed.']);
    }

    public function ledger(Request $request, int $id, LedgerService $ledger): JsonResponse
    {
        $kind = (string) $request->route('kind');
        $cfg = $this->config($kind);
        $party = $cfg['model']::query()->findOrFail($id);

        $txQuery = $party->transactions();
        if ($from = $request->query('from')) {
            $txQuery->whereDate('transaction_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $txQuery->whereDate('transaction_date', '<=', $to);
        }

        $stats = $ledger->balanceForParty($kind, $request->user()->business_id, $party->id);

        return response()->json([
            'party' => array_merge($party->toArray(), $stats),
            'transactions' => $txQuery->get(),
        ]);
    }

    public function addTransaction(Request $request, int $id, LedgerService $ledger): JsonResponse
    {
        $kind = (string) $request->route('kind');
        $cfg = $this->config($kind);
        $user = $request->user();
        $branch = TenantContext::resolveBranch($request, $user);
        $party = $cfg['model']::query()->findOrFail($id);

        $validated = $request->validate([
            'type' => ['sometimes', 'in:' . implode(',', $cfg['txTypes'])],
            'amount' => ['required', 'numeric', 'not_in:0'],
            'payment_method' => ['nullable', 'string', 'max:40'],
            'note' => ['nullable', 'string', 'max:255'],
            'transaction_date' => ['nullable', 'date'],
            'attachment' => ['nullable', 'image', 'max:3072'],
        ]);

        $attachmentPath = $request->hasFile('attachment')
            ? '/storage/' . $request->file('attachment')->store("tenants/{$user->business_id}/khata", 'public')
            : null;

        $tx = $ledger->recordTransaction($kind, [
            'business_id' => $user->business_id,
            'branch_id' => $branch->id,
            $cfg['fk'] => $party->id,
            'type' => $validated['type'] ?? $cfg['defaultTxType'],
            'amount' => round((float) $validated['amount'], 2),
            'payment_method' => $validated['payment_method'] ?? 'cash',
            'note' => $validated['note'] ?? null,
            'attachment_path' => $attachmentPath,
            'transaction_date' => $validated['transaction_date'] ?? now()->toDateString(),
            'created_by' => $user->id,
        ]);

        return response()->json([
            'transaction' => $tx,
            'summary' => $ledger->balanceForParty($kind, $user->business_id, $party->id),
        ], 201);
    }

    private function config(string $kind): array
    {
        abort_unless(isset(self::MODEL_MAP[$kind]), 404);
        return self::MODEL_MAP[$kind];
    }
}

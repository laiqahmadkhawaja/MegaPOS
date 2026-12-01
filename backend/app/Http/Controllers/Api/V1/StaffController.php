<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\User;
use App\Services\PlanQuotaService;
use App\Support\Permission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Tenant staff and role/permission management.
 */
class StaffController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $staff = User::query()
            ->where('business_id', $request->user()->business_id)
            ->with('branch:id,name')
            ->orderBy('name')
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'phone' => $u->phone,
                'role' => $u->role,
                'branch_id' => $u->branch_id,
                'branch' => $u->branch,
                'permissions' => $u->resolvedPermissions(),
                'is_active' => $u->is_active,
            ]);

        return response()->json(['staff' => $staff, 'available_permissions' => Permission::all()]);
    }

    public function store(Request $request, PlanQuotaService $quota): JsonResponse
    {
        $user = $request->user();
        $quota->ensureCanCreate($user->business, 'staff');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:50'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['required', Rule::in(['owner', 'manager', 'cashier'])],
            'branch_id' => ['nullable', 'integer'],
            'permissions' => ['nullable', 'array'],
        ]);

        if (! empty($validated['branch_id'])) {
            Branch::query()->where('business_id', $user->business_id)->findOrFail($validated['branch_id']);
        }

        $member = User::create([
            'business_id' => $user->business_id,
            'branch_id' => $validated['branch_id'] ?? $user->branch_id,
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'password' => $validated['password'],
            'role' => $validated['role'],
            'permissions' => $validated['permissions'] ?? Permission::defaultsForRole($validated['role']),
            'is_active' => true,
        ]);

        return response()->json(['staff_member' => $member->load('branch:id,name')], 201);
    }

    public function update(Request $request, int $staff): JsonResponse
    {
        $user = $request->user();
        $member = User::query()->where('business_id', $user->business_id)->findOrFail($staff);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:50'],
            'password' => ['nullable', 'string', 'min:6'],
            'role' => ['sometimes', Rule::in(['owner', 'manager', 'cashier'])],
            'branch_id' => ['nullable', 'integer'],
            'permissions' => ['nullable', 'array'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (! empty($validated['branch_id'])) {
            Branch::query()->where('business_id', $user->business_id)->findOrFail($validated['branch_id']);
        }
        if (empty($validated['password'])) {
            unset($validated['password']);
        }

        $member->update($validated);
        return response()->json(['staff_member' => $member->fresh('branch:id,name')]);
    }

    public function destroy(Request $request, int $staff): JsonResponse
    {
        if ($request->user()->id === $staff) {
            return response()->json(['message' => 'You cannot remove your own account.'], 422);
        }
        $member = User::query()->where('business_id', $request->user()->business_id)->findOrFail($staff);
        $member->delete();
        return response()->json(['message' => 'Staff member removed.']);
    }
}

<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\User;
use App\Services\OnboardingService;
use App\Support\Permission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Handles SaaS tenant registration, login, token issuance, and session profile.
 */
class AuthController extends Controller
{
    public function register(Request $request, OnboardingService $onboarding): JsonResponse
    {
        $validated = $request->validate([
            'business_name' => ['required', 'string', 'max:120'],
            'branch_name' => ['nullable', 'string', 'max:120'],
            'owner_name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
            'currency_symbol' => ['nullable', 'string', 'max:16'],
            'currency_code' => ['nullable', 'string', 'max:10'],
        ]);

        $result = $onboarding->registerTenant($validated);
        /** @var User $user */
        $user = $result['user'];
        $token = $user->createToken('web-portal')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => $this->serializeAuthUser($user->fresh(['business.activeSubscription.plan', 'branch'])),
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:80'],
        ]);

        $user = User::query()->where('email', $validated['email'])->first();

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Invalid email or password.'],
            ]);
        }

        if (! $user->is_active) {
            throw ValidationException::withMessages([
                'email' => ['Your staff account has been deactivated.'],
            ]);
        }

        if (! $user->is_super_admin && (! $user->business || ! $user->business->is_active)) {
            throw ValidationException::withMessages([
                'email' => ['This business account is currently inactive.'],
            ]);
        }

        $token = $user->createToken($validated['device_name'] ?? 'web-portal')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => $this->serializeAuthUser($user->load(['business.activeSubscription.plan', 'branch'])),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user()->load(['business.activeSubscription.plan', 'branch']);
        return response()->json([
            'user' => $this->serializeAuthUser($user),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();
        return response()->json(['message' => 'Logged out successfully.']);
    }

    private function serializeAuthUser(User $user): array
    {
        $branches = $user->business_id
            ? Branch::query()->where('business_id', $user->business_id)->where('is_active', true)->orderByDesc('is_default')->get()
            : collect();

        return [
            'id' => $user->id,
            'uuid' => $user->uuid,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'role' => $user->role,
            'is_super_admin' => (bool) $user->is_super_admin,
            'permissions' => $user->resolvedPermissions(),
            'all_permissions' => Permission::all(),
            'business_id' => $user->business_id,
            'branch_id' => $user->branch_id,
            'business' => $user->business,
            'branches' => $branches,
        ];
    }
}

<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks requests from deactivated users or suspended tenant businesses.
 */
class EnsureActiveBusiness
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        if (! $user->is_active) {
            return response()->json(['message' => 'Your staff account is deactivated.'], 403);
        }

        if ($user->is_super_admin) {
            return $next($request);
        }

        $business = $user->business;
        if (! $business || ! $business->is_active) {
            return response()->json(['message' => 'Your business account is suspended or inactive.'], 403);
        }

        $subscription = $business->activeSubscription;
        if ($subscription && $subscription->status === 'suspended') {
            return response()->json(['message' => 'Subscription suspended. Please contact support.'], 402);
        }

        return $next($request);
    }
}

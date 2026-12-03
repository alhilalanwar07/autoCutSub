<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRegistrationEnabled
{
    /**
     * Block registration routes when ALLOW_REGISTRATION is disabled.
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('autocutsub.allow_registration')) {
            abort(403, 'Pendaftaran akun baru saat ini dinonaktifkan.');
        }

        return $next($request);
    }
}

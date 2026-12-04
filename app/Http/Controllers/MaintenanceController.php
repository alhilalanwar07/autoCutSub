<?php

namespace App\Http\Controllers;

use Illuminate\Cache\RateLimiter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Throwable;

class MaintenanceController extends Controller
{
    /**
     * Run pending Laravel database migrations safely over HTTP when SSH is unavailable.
     */
    public function migrate(Request $request): JsonResponse
    {
        if ($denied = $this->authorizeAndThrottle($request)) {
            return $denied;
        }

        try {
            $exitCode = Artisan::call('migrate', ['--force' => true]);
            $output = trim((string) Artisan::output());

            if ($exitCode !== 0) {
                return $this->jsonResponse([
                    'ok' => false,
                    'exit_code' => $exitCode,
                    'output' => $output,
                    'message' => 'Perintah migrasi selesai dengan kode status non-nol.',
                    'ran_at' => now()->toIso8601String(),
                ], 500);
            }

            return $this->jsonResponse([
                'ok' => true,
                'exit_code' => $exitCode,
                'output' => $output,
                'ran_at' => now()->toIso8601String(),
            ]);
        } catch (Throwable $e) {
            return $this->jsonResponse([
                'ok' => false,
                'message' => 'Gagal menjalankan migrasi: '.$e->getMessage(),
                'ran_at' => now()->toIso8601String(),
            ], 500);
        }
    }

    /**
     * Return current Laravel migration status table for verification.
     */
    public function migrateStatus(Request $request): JsonResponse
    {
        if ($denied = $this->authorizeAndThrottle($request)) {
            return $denied;
        }

        try {
            $exitCode = Artisan::call('migrate:status');
            $output = trim((string) Artisan::output());

            if ($exitCode !== 0) {
                return $this->jsonResponse([
                    'ok' => false,
                    'exit_code' => $exitCode,
                    'output' => $output,
                    'message' => 'Gagal memeriksa status migrasi.',
                    'checked_at' => now()->toIso8601String(),
                ], 500);
            }

            return $this->jsonResponse([
                'ok' => true,
                'exit_code' => $exitCode,
                'output' => $output,
                'checked_at' => now()->toIso8601String(),
            ]);
        } catch (Throwable $e) {
            return $this->jsonResponse([
                'ok' => false,
                'message' => 'Gagal membaca status migrasi: '.$e->getMessage(),
                'checked_at' => now()->toIso8601String(),
            ], 500);
        }
    }

    private function authorizeAndThrottle(Request $request): ?JsonResponse
    {
        $storeName = app()->runningUnitTests() ? 'array' : 'file';
        $limiter = new RateLimiter(Cache::store($storeName));
        $key = 'maintenance_migrate:'.sha1((string) $request->ip());
        $maxAttempts = max(1, (int) config('autocutsub.maintenance.rate_limit_per_minute', 10));

        if ($limiter->tooManyAttempts($key, $maxAttempts)) {
            return $this->jsonResponse([
                'ok' => false,
                'message' => 'Terlalu banyak permintaan migrasi. Coba lagi dalam 1 menit.',
            ], 429);
        }

        $limiter->hit($key, 60);

        $expected = trim((string) config('autocutsub.maintenance.migrate_token', ''));
        if ($expected === '') {
            return $this->jsonResponse([
                'ok' => false,
                'message' => 'Route migrasi nonaktif. Atur MIGRATE_ROUTE_TOKEN pada berkas .env terlebih dahulu.',
            ], 403);
        }

        $provided = $request->header('X-Migrate-Token')
            ?? $request->query('token')
            ?? $request->input('token');

        if (! is_string($provided) || $provided === '' || ! hash_equals($expected, $provided)) {
            return $this->jsonResponse([
                'ok' => false,
                'message' => 'Token migrasi tidak valid.',
            ], 403);
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function jsonResponse(array $payload, int $status = 200): JsonResponse
    {
        return response()
            ->json($payload, $status)
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate')
            ->header('X-Robots-Tag', 'noindex, nofollow');
    }
}

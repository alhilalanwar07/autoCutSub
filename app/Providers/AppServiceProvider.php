<?php

namespace App\Providers;

use App\Models\Project;
use App\Models\SubtitleStylePreset;
use App\Policies\ProjectPolicy;
use App\Policies\SubtitleStylePresetPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Project::class, ProjectPolicy::class);
        Gate::policy(SubtitleStylePreset::class, SubtitleStylePresetPolicy::class);

        RateLimiter::for('transcribe', function (Request $request) {
            return Limit::perMinute((int) config('autocutsub.transcribe.rate_limit_per_minute', 15))
                ->by((string) ($request->user()?->id ?: $request->ip()));
        });

        RateLimiter::for('clip_discover', function (Request $request) {
            return Limit::perMinute((int) config('autocutsub.clip_discover.rate_limit_per_minute', 10))
                ->by((string) ($request->user()?->id ?: $request->ip()));
        });
    }
}

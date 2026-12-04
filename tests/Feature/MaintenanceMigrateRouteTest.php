<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class MaintenanceMigrateRouteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::store('array')->flush();
        config(['autocutsub.maintenance.rate_limit_per_minute' => 10]);
    }

    public function test_migrate_route_is_disabled_with_403_when_token_is_not_configured(): void
    {
        config(['autocutsub.maintenance.migrate_token' => '']);

        $this->getJson('/maintenance/migrate')
            ->assertStatus(403)
            ->assertJsonPath('ok', false);

        $this->postJson('/maintenance/migrate')
            ->assertStatus(403)
            ->assertJsonPath('ok', false);

        $this->getJson('/maintenance/migrate/status')
            ->assertStatus(403)
            ->assertJsonPath('ok', false);
    }

    public function test_migrate_route_rejects_missing_or_wrong_token_with_403(): void
    {
        config(['autocutsub.maintenance.migrate_token' => 'secret-migrate-token-123']);

        $this->getJson('/maintenance/migrate')
            ->assertStatus(403)
            ->assertJsonPath('ok', false);

        $this->getJson('/maintenance/migrate?token=wrong-token')
            ->assertStatus(403)
            ->assertJsonPath('ok', false);

        $this->postJson('/maintenance/migrate', [], ['X-Migrate-Token' => 'wrong-token'])
            ->assertStatus(403)
            ->assertJsonPath('ok', false);
    }

    public function test_migrate_route_executes_pending_migrations_via_get_query_token_and_post_header(): void
    {
        config(['autocutsub.maintenance.migrate_token' => 'secret-migrate-token-123']);

        $this->getJson('/maintenance/migrate?token=secret-migrate-token-123')
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertJsonPath('ok', true)
            ->assertJsonPath('exit_code', 0);

        $this->postJson('/maintenance/migrate', [], ['X-Migrate-Token' => 'secret-migrate-token-123'])
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertJsonPath('ok', true)
            ->assertJsonPath('exit_code', 0);
    }

    public function test_migrate_status_route_returns_migration_list_when_authorized(): void
    {
        config(['autocutsub.maintenance.migrate_token' => 'secret-migrate-token-123']);

        $response = $this->getJson('/maintenance/migrate/status?token=secret-migrate-token-123');

        $response->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('exit_code', 0);

        $this->assertStringContainsString(
            'create_project_clips_and_clipper_config',
            (string) $response->json('output')
        );
    }

    public function test_migrate_route_enforces_per_ip_rate_limit(): void
    {
        config([
            'autocutsub.maintenance.migrate_token' => 'secret-migrate-token-123',
            'autocutsub.maintenance.rate_limit_per_minute' => 2,
        ]);

        $this->getJson('/maintenance/migrate/status?token=secret-migrate-token-123')->assertOk();
        $this->getJson('/maintenance/migrate/status?token=secret-migrate-token-123')->assertOk();
        $this->getJson('/maintenance/migrate/status?token=secret-migrate-token-123')
            ->assertStatus(429)
            ->assertJsonPath('ok', false);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CrossOriginIsolationTest extends TestCase
{
    use RefreshDatabase;

    public function test_editor_route_includes_coop_and_credentialless_coep_headers(): void
    {
        $user = User::factory()->create();
        $project = Project::factory()->for($user)->create();

        $response = $this->actingAs($user)->get(route('projects.editor', $project));

        $response->assertOk();
        $response->assertHeader('Cross-Origin-Opener-Policy', 'same-origin');
        $response->assertHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    }

    public function test_non_editor_routes_do_not_include_coep_header(): void
    {
        $loginResponse = $this->get('/login');
        $loginResponse->assertOk();
        $loginResponse->assertHeaderMissing('Cross-Origin-Embedder-Policy');

        $user = User::factory()->create();

        $dashboardResponse = $this->actingAs($user)->get(route('dashboard'));
        $dashboardResponse->assertOk();
        $dashboardResponse->assertHeaderMissing('Cross-Origin-Embedder-Policy');
    }
}

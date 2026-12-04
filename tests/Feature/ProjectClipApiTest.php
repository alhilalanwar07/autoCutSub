<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\ProjectClip;
use App\Models\SubtitleSegment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ProjectClipApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_and_non_owners_are_blocked_from_project_clips_and_discover(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $project = Project::factory()->for($owner)->create();
        $clip = ProjectClip::factory()->for($project)->create();

        $this->getJson(route('api.projects.clips.index', $project))->assertUnauthorized();
        $this->postJson(route('api.projects.clips.discover', $project))->assertUnauthorized();

        $this->actingAs($otherUser)
            ->getJson(route('api.projects.clips.index', $project))
            ->assertForbidden();

        $this->actingAs($otherUser)
            ->postJson(route('api.projects.clips.store', $project), [
                'title' => 'Steal Clip',
                'start_seconds' => 0,
                'end_seconds' => 15,
            ])
            ->assertForbidden();

        $this->actingAs($otherUser)
            ->patchJson(route('api.projects.clips.update', [$project, $clip]), ['title' => 'Hack'])
            ->assertForbidden();

        $this->actingAs($otherUser)
            ->deleteJson(route('api.projects.clips.destroy', [$project, $clip]))
            ->assertForbidden();

        $this->actingAs($otherUser)
            ->postJson(route('api.projects.clips.discover', $project))
            ->assertForbidden();
    }

    public function test_owner_can_crud_project_clips_and_prevents_cross_project_idor(): void
    {
        $owner = User::factory()->create();
        $project = Project::factory()->for($owner)->create();
        $otherOwnProject = Project::factory()->for($owner)->create();

        $create1 = $this->actingAs($owner)
            ->postJson(route('api.projects.clips.store', $project), [
                'title' => 'Hook Podcast',
                'hook_text' => 'Rahasia retensi video pendek',
                'start_seconds' => 12.5,
                'end_seconds' => 42.5,
                'viral_score' => 91,
            ])
            ->assertCreated()
            ->assertJsonPath('data.sequence', 1)
            ->assertJsonPath('data.title', 'Hook Podcast');

        $clip1Id = $create1->json('data.id');

        $create2 = $this->actingAs($owner)
            ->postJson(route('api.projects.clips.store', $project), [
                'title' => 'Punchline Utama',
                'start_seconds' => 60,
                'end_seconds' => 95,
            ])
            ->assertCreated()
            ->assertJsonPath('data.sequence', 2);

        $clip2Id = $create2->json('data.id');

        // Cross-project IDOR rejected with 404
        $this->actingAs($owner)
            ->patchJson(route('api.projects.clips.update', [$otherOwnProject, $clip1Id]), ['title' => 'X'])
            ->assertNotFound();

        // Update clip title & timestamps
        $this->actingAs($owner)
            ->patchJson(route('api.projects.clips.update', [$project, $clip1Id]), [
                'title' => 'Hook Podcast Revisi',
                'end_seconds' => 45.0,
                'status' => 'ready',
            ])
            ->assertOk()
            ->assertJsonPath('data.title', 'Hook Podcast Revisi')
            ->assertJsonPath('data.status', 'ready');

        // Delete clip 1 resequences clip 2 -> 1
        $this->actingAs($owner)
            ->deleteJson(route('api.projects.clips.destroy', [$project, $clip1Id]))
            ->assertOk()
            ->assertJson(['deleted' => true]);

        $this->actingAs($owner)
            ->getJson(route('api.projects.clips.index', $project))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $clip2Id)
            ->assertJsonPath('data.0.sequence', 1);
    }

    public function test_discover_requires_existing_transcript_segments(): void
    {
        $owner = User::factory()->create();
        $project = Project::factory()->for($owner)->create();

        $this->actingAs($owner)
            ->postJson(route('api.projects.clips.discover', $project), [
                'max_clips' => 3,
            ])
            ->assertUnprocessable();
    }

    public function test_discover_viral_clips_parses_groq_json_and_rotates_backup_key(): void
    {
        config([
            'autocutsub.groq.api_key' => 'gsk_primary_429',
            'autocutsub.groq.backup_api_keys' => ['gsk_backup_healthy'],
            'autocutsub.groq.base_url' => 'https://api.groq.com/openai/v1',
            'autocutsub.groq.llm_model' => 'llama-3.3-70b-versatile',
        ]);

        Http::fake([
            'https://api.groq.com/openai/v1/chat/completions' => Http::sequence()
                ->push(['error' => ['message' => 'Rate limit hit']], 429)
                ->push([
                    'choices' => [
                        [
                            'message' => [
                                'content' => "```json\n".json_encode([
                                    'clips' => [
                                        [
                                            'title' => 'Trik Algoritma FYP',
                                            'hook_text' => 'Ini alasan view mentok 200',
                                            'start_seconds' => 30.0,
                                            'end_seconds' => 58.0,
                                            'viral_score' => 94,
                                            'viral_reason' => 'Hook kuat dan jawaban langsung to the point.',
                                        ],
                                        [
                                            'title' => 'Intro Terlalu Pendek',
                                            'start_seconds' => 0.0,
                                            'end_seconds' => 2.0,
                                            'viral_score' => 50,
                                        ],
                                        [
                                            'title' => 'Kesalahan Pemula Edit',
                                            'hook_text' => 'Jangan lakukan hal ini saat cut video',
                                            'start_seconds' => 2.0,
                                            'end_seconds' => 24.0,
                                            'viral_score' => 86,
                                            'viral_reason' => 'Relatable untuk editor baru.',
                                        ],
                                    ],
                                ], JSON_THROW_ON_ERROR)."\n```",
                            ],
                        ],
                    ],
                ], 200),
        ]);

        $owner = User::factory()->create();
        $project = Project::factory()->for($owner)->create([
            'source_duration_seconds' => 65.0,
            'language' => 'id',
        ]);

        SubtitleSegment::factory()->for($project)->create([
            'sequence' => 1,
            'start_seconds' => 0.0,
            'end_seconds' => 25.0,
            'text' => 'Kesalahan paling sering terjadi saat memotong video pemula.',
        ]);
        SubtitleSegment::factory()->for($project)->create([
            'sequence' => 2,
            'start_seconds' => 28.0,
            'end_seconds' => 62.0,
            'text' => 'Kenapa view mentok 200? Karena hook 3 detik awal kurang tajam.',
        ]);

        $response = $this->actingAs($owner)
            ->postJson(route('api.projects.clips.discover', $project), [
                'max_clips' => 5,
                'audio_peaks' => [
                    ['time' => 31.5, 'energy' => 0.91],
                ],
            ]);

        $response->assertCreated()
            ->assertJsonPath('model', 'llama-3.3-70b-versatile')
            ->assertJsonPath('created', 2)
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.title', 'Trik Algoritma FYP')
            ->assertJsonPath('data.0.viral_score', 94)
            ->assertJsonPath('data.1.title', 'Kesalahan Pemula Edit');

        Http::assertSentCount(2);
        Http::assertSent(function (HttpClientRequest $request): bool {
            return $request->url() === 'https://api.groq.com/openai/v1/chat/completions';
        });
    }

    public function test_discover_enforces_per_user_rate_limit(): void
    {
        config([
            'autocutsub.clip_discover.rate_limit_per_minute' => 2,
            'autocutsub.groq.api_key' => '',
            'autocutsub.groq.backup_api_keys' => [],
        ]);

        $owner = User::factory()->create();
        $project = Project::factory()->for($owner)->create();
        SubtitleSegment::factory()->for($project)->create([
            'sequence' => 1,
            'start_seconds' => 0,
            'end_seconds' => 20,
            'text' => 'Segmen uji rate limiter.',
        ]);

        for ($i = 0; $i < 2; $i++) {
            $this->actingAs($owner)
                ->postJson(route('api.projects.clips.discover', $project))
                ->assertUnprocessable();
        }

        $this->actingAs($owner)
            ->postJson(route('api.projects.clips.discover', $project))
            ->assertTooManyRequests();
    }
}

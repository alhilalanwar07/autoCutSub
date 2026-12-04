<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\ProjectClip;
use App\Models\SubtitleSegment;
use App\Models\SubtitleStylePreset;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProjectManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_cannot_access_projects_or_api_endpoints(): void
    {
        $project = Project::factory()->create();

        $this->get(route('dashboard'))->assertRedirect(route('login'));
        $this->get(route('projects.editor', $project))->assertRedirect(route('login'));
        $this->getJson(route('api.projects.index'))->assertUnauthorized();
        $this->postJson(route('api.projects.store'), ['title' => 'Guest Project'])->assertUnauthorized();
    }

    public function test_user_can_create_list_update_sync_segments_export_srt_and_delete_own_project(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $otherProject = Project::factory()->for($otherUser)->create(['title' => 'Other User Secret Project']);

        // Create via web form -> redirects to editor
        $createResponse = $this->actingAs($owner)->post(route('projects.store'), [
            'title' => 'Video Tutorial Hostinger',
            'language' => 'id',
            'transcription_mode' => 'auto',
            'local_model' => 'whisper-small',
        ]);

        $createdProject = Project::where('user_id', $owner->id)->firstOrFail();
        $createResponse->assertRedirect(route('projects.editor', $createdProject));

        // List only own projects on dashboard & API
        $this->actingAs($owner)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertSee('Video Tutorial Hostinger')
            ->assertDontSee('Other User Secret Project');

        $apiList = $this->actingAs($owner)->getJson(route('api.projects.index'))->assertOk();
        $apiList->assertJsonCount(1, 'data');
        $apiList->assertJsonPath('data.0.id', $createdProject->id);

        // Update project metadata and cut settings
        $this->actingAs($owner)
            ->patchJson(route('api.projects.update', $createdProject), [
                'source_filename' => 'tutorial.mp4',
                'source_duration_seconds' => 125.5,
                'cut_duration_seconds' => 98.2,
                'cut_settings' => [
                    'thresholdDb' => -32,
                    'minSilenceMs' => 500,
                ],
                'cut_segments' => [
                    ['start' => 0.0, 'end' => 45.0],
                    ['start' => 46.2, 'end' => 98.2],
                ],
                'status' => 'cut_ready',
            ])
            ->assertOk()
            ->assertJsonPath('data.source_filename', 'tutorial.mp4')
            ->assertJsonPath('data.cut_settings.thresholdDb', -32)
            ->assertJsonPath('data.cut_settings.paddingMs', 120)
            ->assertJsonPath('data.status', 'cut_ready');

        // Seed an old segment to verify atomic replacement
        SubtitleSegment::factory()->for($createdProject)->create([
            'sequence' => 1,
            'text' => 'Segmen lama yang harus terhapus',
        ]);

        $syncResponse = $this->actingAs($owner)->putJson(route('api.projects.segments.sync', $createdProject), [
            'transcription_source' => 'groq',
            'language' => 'id',
            'segments' => [
                ['start_seconds' => 0.5, 'end_seconds' => 2.5, 'text' => 'Selamat datang di AutoCutSub.'],
                ['start_seconds' => 2.7, 'end_seconds' => 5.0, 'text' => 'Subtitle otomatis siap diekspor.'],
            ],
        ]);

        $syncResponse->assertOk()
            ->assertJsonPath('data.status', 'subtitled')
            ->assertJsonPath('data.transcription_source', 'groq')
            ->assertJsonCount(2, 'data.segments')
            ->assertJsonPath('data.segments.0.sequence', 1)
            ->assertJsonPath('data.segments.1.sequence', 2);

        $this->assertDatabaseMissing('subtitle_segments', [
            'project_id' => $createdProject->id,
            'text' => 'Segmen lama yang harus terhapus',
        ]);

        // Export .srt
        $exportResponse = $this->actingAs($owner)->get(route('projects.export.srt', $createdProject));
        $exportResponse->assertOk();
        $this->assertStringContainsString('text/plain', (string) $exportResponse->headers->get('Content-Type'));
        $this->assertStringContainsString('video-tutorial-hostinger.srt', (string) $exportResponse->headers->get('Content-Disposition'));
        $this->assertStringContainsString("1\r\n00:00:00,500 --> 00:00:02,500\r\nSelamat datang di AutoCutSub.", $exportResponse->getContent());

        // Delete project cascades subtitle segments
        $this->actingAs($owner)
            ->delete(route('projects.destroy', $createdProject))
            ->assertRedirect(route('dashboard'));

        $this->assertDatabaseMissing('projects', ['id' => $createdProject->id]);
        $this->assertDatabaseCount('subtitle_segments', 0);
        $this->assertDatabaseHas('projects', ['id' => $otherProject->id]);
    }

    public function test_user_can_sync_word_timings_and_update_karaoke_style_preset(): void
    {
        $owner = User::factory()->create();
        $project = Project::factory()->for($owner)->create();

        $this->actingAs($owner)
            ->patchJson(route('api.projects.update', $project), [
                'style_preset' => [
                    'highlightMode' => 'word-box',
                    'highlightColor' => '#34D399',
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.style_preset.highlightMode', 'word-box')
            ->assertJsonPath('data.style_preset.highlightColor', '#34D399');

        $wordsPayload = [
            ['word' => 'Halo', 'start' => 0.5, 'end' => 0.9],
            ['word' => 'dunia', 'start' => 1.0, 'end' => 1.6],
        ];

        $this->actingAs($owner)
            ->putJson(route('api.projects.segments.sync', $project), [
                'transcription_source' => 'groq',
                'language' => 'id',
                'segments' => [
                    [
                        'start_seconds' => 0.5,
                        'end_seconds' => 1.6,
                        'text' => 'Halo dunia',
                        'words' => $wordsPayload,
                    ],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.segments.0.words.0.word', 'Halo')
            ->assertJsonPath('data.segments.0.words.1.end', 1.6);

        $this->actingAs($owner)
            ->getJson(route('api.projects.show', $project))
            ->assertOk()
            ->assertJsonPath('data.style_preset.highlightMode', 'word-box')
            ->assertJsonCount(2, 'data.segments.0.words');
    }

    public function test_other_user_receives_403_for_projects_they_do_not_own(): void
    {
        $owner = User::factory()->create();
        $intruder = User::factory()->create();
        $project = Project::factory()->for($owner)->create();

        $this->actingAs($intruder)->get(route('projects.editor', $project))->assertForbidden();
        $this->actingAs($intruder)->get(route('projects.export.srt', $project))->assertForbidden();
        $this->actingAs($intruder)->delete(route('projects.destroy', $project))->assertForbidden();

        $this->actingAs($intruder)->getJson(route('api.projects.show', $project))->assertForbidden();
        $this->actingAs($intruder)->patchJson(route('api.projects.update', $project), ['title' => 'Hijacked'])->assertForbidden();
        $this->actingAs($intruder)->putJson(route('api.projects.segments.sync', $project), ['segments' => []])->assertForbidden();
        $this->actingAs($intruder)->deleteJson(route('api.projects.destroy', $project))->assertForbidden();
    }

    public function test_user_can_manage_own_style_presets_and_cannot_delete_others(): void
    {
        $owner = User::factory()->create();
        $intruder = User::factory()->create();

        $first = $this->actingAs($owner)->postJson(route('api.style-presets.store'), [
            'name' => 'Podcast Kuning',
            'settings' => ['primaryColor' => '#FACC15', 'fontSize' => 32],
            'is_default' => true,
        ])->assertCreated();

        $firstId = $first->json('data.id');

        $second = $this->actingAs($owner)->postJson(route('api.style-presets.store'), [
            'name' => 'Minimalis Putih',
            'settings' => ['primaryColor' => '#FFFFFF', 'fontSize' => 26],
            'is_default' => true,
        ])->assertCreated();

        $secondId = $second->json('data.id');

        $this->assertFalse(SubtitleStylePreset::findOrFail($firstId)->is_default);
        $this->assertTrue(SubtitleStylePreset::findOrFail($secondId)->is_default);

        $this->actingAs($owner)
            ->getJson(route('api.style-presets.index'))
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->actingAs($intruder)
            ->deleteJson(route('api.style-presets.destroy', $firstId))
            ->assertForbidden();

        $this->actingAs($owner)
            ->deleteJson(route('api.style-presets.destroy', $firstId))
            ->assertOk()
            ->assertJson(['deleted' => true]);

        $this->assertDatabaseMissing('subtitle_style_presets', ['id' => $firstId]);
    }

    public function test_dashboard_supports_search_and_status_filter_scoped_to_authenticated_user(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();

        Project::factory()->for($owner)->create([
            'title' => 'Panduan Video Subtitled Satu',
            'source_filename' => 'laravel-hostinger-ep1.mp4',
            'status' => 'subtitled',
        ]);
        Project::factory()->for($owner)->create([
            'title' => 'Podcast Bisnis Minggu Ini',
            'source_filename' => 'podcast-raw.mov',
            'status' => 'draft',
        ]);
        Project::factory()->for($owner)->create([
            'title' => 'ShortsTips Editing',
            'source_filename' => 'hostinger-clip.mp4',
            'status' => 'exported',
        ]);
        Project::factory()->for($otherUser)->create([
            'title' => 'Rahasia Hostinger Milik Orang Lain',
            'source_filename' => 'secret-laravel.mp4',
            'status' => 'subtitled',
        ]);

        // Search by title & source_filename scoped to owner
        $this->actingAs($owner)
            ->get(route('dashboard', ['q' => 'hostinger']))
            ->assertOk()
            ->assertSee('Panduan Video Subtitled Satu')
            ->assertSee('ShortsTips Editing')
            ->assertDontSee('Podcast Bisnis Minggu Ini')
            ->assertDontSee('Rahasia Hostinger Milik Orang Lain');

        // Filter by status
        $this->actingAs($owner)
            ->get(route('dashboard', ['status' => 'subtitled']))
            ->assertOk()
            ->assertSee('Panduan Video Subtitled Satu')
            ->assertDontSee('Podcast Bisnis Minggu Ini')
            ->assertDontSee('ShortsTips Editing')
            ->assertDontSee('Rahasia Hostinger Milik Orang Lain');

        // Combined filter
        $this->actingAs($owner)
            ->get(route('dashboard', ['q' => 'Subtitled', 'status' => 'exported']))
            ->assertOk()
            ->assertDontSee('Panduan Video Subtitled Satu')
            ->assertSee('Tidak ada proyek yang cocok dengan filter pencarian.');

        // Invalid status query safely ignored
        $this->actingAs($owner)
            ->get(route('dashboard', ['status' => 'invalid_status']))
            ->assertOk()
            ->assertSee('Panduan Video Subtitled Satu')
            ->assertSee('Podcast Bisnis Minggu Ini');
    }

    public function test_public_and_authenticated_views_use_self_hosted_fonts_and_favicon(): void
    {
        $user = User::factory()->create();
        $project = Project::factory()->for($user)->create();

        $this->get('/')
            ->assertOk()
            ->assertSee('/favicon.svg', false)
            ->assertDontSee('fonts.bunny.net', false);

        $this->get(route('login'))
            ->assertOk()
            ->assertSee('/favicon.svg', false)
            ->assertDontSee('fonts.bunny.net', false);

        $this->actingAs($user)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertSee('/favicon.svg', false)
            ->assertDontSee('fonts.bunny.net', false);

        $this->actingAs($user)
            ->get(route('profile.edit'))
            ->assertOk()
            ->assertSee('/favicon.svg', false)
            ->assertDontSee('fonts.bunny.net', false);

        $this->actingAs($user)
            ->get(route('projects.editor', $project))
            ->assertOk()
            ->assertSee('/favicon.svg', false)
            ->assertDontSee('fonts.bunny.net', false);
    }

    public function test_user_can_export_vtt_and_txt_and_other_users_receive_403(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $project = Project::factory()->for($owner)->create(['title' => 'Episode Podcast Satu']);

        SubtitleSegment::factory()->for($project)->create([
            'sequence' => 1,
            'start_seconds' => 0.5,
            'end_seconds' => 2.5,
            'text' => 'Halo pendengar setia.',
        ]);
        SubtitleSegment::factory()->for($project)->create([
            'sequence' => 2,
            'start_seconds' => 3.0,
            'end_seconds' => 5.5,
            'text' => 'Mari bahas tips editing.',
        ]);

        // Export .vtt
        $vttResponse = $this->actingAs($owner)->get(route('projects.export.vtt', $project));
        $vttResponse->assertOk();
        $this->assertStringContainsString('text/vtt', (string) $vttResponse->headers->get('Content-Type'));
        $this->assertStringContainsString('episode-podcast-satu.vtt', (string) $vttResponse->headers->get('Content-Disposition'));
        $this->assertStringContainsString("WEBVTT\n\n00:00:00.500 --> 00:00:02.500\nHalo pendengar setia.", $vttResponse->getContent());

        // Export .txt
        $txtResponse = $this->actingAs($owner)->get(route('projects.export.txt', $project));
        $txtResponse->assertOk();
        $this->assertStringContainsString('text/plain', (string) $txtResponse->headers->get('Content-Type'));
        $this->assertStringContainsString('episode-podcast-satu.txt', (string) $txtResponse->headers->get('Content-Disposition'));
        $this->assertSame("Halo pendengar setia.\nMari bahas tips editing.\n", $txtResponse->getContent());

        // Unauthorized user cannot download another user's exports
        $this->actingAs($otherUser)->get(route('projects.export.srt', $project))->assertForbidden();
        $this->actingAs($otherUser)->get(route('projects.export.vtt', $project))->assertForbidden();
        $this->actingAs($otherUser)->get(route('projects.export.txt', $project))->assertForbidden();
    }

    public function test_project_persists_clipper_config_and_exposes_project_clips_with_cascade_delete(): void
    {
        $owner = User::factory()->create();
        $project = Project::factory()->for($owner)->create();

        $this->actingAs($owner)
            ->patchJson(route('api.projects.update', $project), [
                'clipper_config' => [
                    'speed' => 1.15,
                    'reframe' => [
                        'mode' => '9:16-blur',
                    ],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.clipper_config.speed', 1.15)
            ->assertJsonPath('data.clipper_config.reframe.mode', '9:16-blur')
            ->assertJsonPath('data.clipper_config.branding.progressBarColor', '#6366F1')
            ->assertJsonPath('data.clipper_config.audioMix.bgmDucking', true);

        $clip = ProjectClip::factory()->for($project)->create([
            'sequence' => 1,
            'title' => 'Opening Hook',
            'viral_score' => 92,
        ]);

        $this->actingAs($owner)
            ->getJson(route('api.projects.show', $project))
            ->assertOk()
            ->assertJsonPath('data.clips_count', 1)
            ->assertJsonPath('data.clips.0.id', $clip->id)
            ->assertJsonPath('data.clips.0.title', 'Opening Hook')
            ->assertJsonPath('data.clips.0.viral_score', 92);

        $this->actingAs($owner)
            ->delete(route('projects.destroy', $project))
            ->assertRedirect(route('dashboard'));

        $this->assertDatabaseMissing('project_clips', ['id' => $clip->id]);
    }
}

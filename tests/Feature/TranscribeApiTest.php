<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TranscribeApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_receives_401_json_on_transcribe(): void
    {
        $this->postJson(route('api.transcribe'), [])
            ->assertUnauthorized();
    }

    public function test_validation_rejects_missing_file_non_audio_files_and_oversized_files(): void
    {
        $user = User::factory()->create();

        // Missing audio
        $this->actingAs($user)
            ->postJson(route('api.transcribe'), ['language' => 'id'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['audio']);

        // Non-audio file (.txt / .php)
        $txtFile = UploadedFile::fake()->create('notes.txt', 10, 'text/plain');
        $this->actingAs($user)
            ->postJson(route('api.transcribe'), ['audio' => $txtFile])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['audio']);

        $phpFile = UploadedFile::fake()->create('shell.php', 10, 'application/x-php');
        $this->actingAs($user)
            ->postJson(route('api.transcribe'), ['audio' => $phpFile])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['audio']);

        // Oversized audio
        config(['autocutsub.transcribe.max_audio_kb' => 10]);
        $largeAudio = UploadedFile::fake()->create('large.mp3', 50, 'audio/mpeg');
        $this->actingAs($user)
            ->postJson(route('api.transcribe'), ['audio' => $largeAudio])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['audio']);
    }

    public function test_missing_groq_api_key_returns_automatic_fallback_response(): void
    {
        config([
            'autocutsub.groq.api_key' => '',
            'autocutsub.groq.backup_api_keys' => [],
        ]);

        $user = User::factory()->create();
        $audio = UploadedFile::fake()->create('sample.mp3', 50, 'audio/mpeg');

        $this->actingAs($user)
            ->postJson(route('api.transcribe'), [
                'audio' => $audio,
                'language' => 'id',
            ])
            ->assertOk()
            ->assertJson([
                'fallback' => true,
                'source' => 'fallback',
                'reason' => 'api_key_missing',
            ]);
    }

    public function test_groq_200_verbose_json_returns_normalized_segments_without_fallback(): void
    {
        config([
            'autocutsub.groq.api_key' => 'gsk_test_primary_key',
            'autocutsub.groq.backup_api_keys' => [],
            'autocutsub.groq.base_url' => 'https://api.groq.com/openai/v1',
            'autocutsub.groq.model' => 'whisper-large-v3-turbo',
        ]);

        Http::fake([
            'https://api.groq.com/openai/v1/audio/transcriptions' => Http::response([
                'task' => 'transcribe',
                'language' => 'indonesian',
                'duration' => 6.45,
                'text' => 'Halo semuanya. Selamat mencoba AutoCutSub.',
                'segments' => [
                    ['id' => 0, 'start' => 0.0, 'end' => 2.4, 'text' => '  Halo semuanya. '],
                    ['id' => 1, 'start' => 2.5, 'end' => 6.45, 'text' => 'Selamat mencoba AutoCutSub.'],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();
        $audio = UploadedFile::fake()->create('voice.mp3', 120, 'audio/mpeg');

        $response = $this->actingAs($user)->postJson(route('api.transcribe'), [
            'audio' => $audio,
            'language' => 'id',
        ]);

        $response->assertOk()
            ->assertJson([
                'fallback' => false,
                'source' => 'groq',
                'model' => 'whisper-large-v3-turbo',
                'language' => 'indonesian',
                'duration' => 6.45,
                'text' => 'Halo semuanya. Selamat mencoba AutoCutSub.',
                'segments' => [
                    ['sequence' => 1, 'start' => 0.0, 'end' => 2.4, 'text' => 'Halo semuanya.'],
                    ['sequence' => 2, 'start' => 2.5, 'end' => 6.45, 'text' => 'Selamat mencoba AutoCutSub.'],
                ],
            ]);

        Http::assertSent(function (HttpClientRequest $request): bool {
            return $request->hasHeader('Authorization', 'Bearer gsk_test_primary_key')
                && $request->url() === 'https://api.groq.com/openai/v1/audio/transcriptions';
        });
    }

    public function test_groq_429_401_402_403_5xx_and_connection_errors_trigger_fallback(): void
    {
        $user = User::factory()->create();

        config([
            'autocutsub.groq.api_key' => 'gsk_single_key',
            'autocutsub.groq.backup_api_keys' => [],
            'autocutsub.transcribe.rate_limit_per_minute' => 60,
        ]);

        $currentStatus = 429;
        $throwConnection = false;

        Http::fake([
            'https://api.groq.com/openai/v1/audio/transcriptions' => function () use (&$currentStatus, &$throwConnection) {
                if ($throwConnection) {
                    throw new ConnectionException('Connection timed out');
                }

                return Http::response([
                    'error' => ['message' => 'Simulated upstream error'],
                ], $currentStatus);
            },
        ]);

        $cases = [
            [429, 'quota_exceeded'],
            [401, 'auth_or_billing_error'],
            [402, 'auth_or_billing_error'],
            [403, 'auth_or_billing_error'],
            [500, 'upstream_server_error'],
            [503, 'upstream_server_error'],
        ];

        foreach ($cases as [$statusCode, $expectedReason]) {
            $currentStatus = $statusCode;
            $audio = UploadedFile::fake()->create('sample.mp3', 60, 'audio/mpeg');

            $this->actingAs($user)
                ->postJson(route('api.transcribe'), ['audio' => $audio, 'language' => 'id'])
                ->assertOk()
                ->assertJson([
                    'fallback' => true,
                    'source' => 'fallback',
                    'reason' => $expectedReason,
                    'upstream_status' => $statusCode,
                ]);
        }

        // Network timeout / ConnectionException
        $throwConnection = true;
        $audio = UploadedFile::fake()->create('sample.mp3', 60, 'audio/mpeg');
        $this->actingAs($user)
            ->postJson(route('api.transcribe'), ['audio' => $audio, 'language' => 'id'])
            ->assertOk()
            ->assertJson([
                'fallback' => true,
                'source' => 'fallback',
                'reason' => 'network_error',
                'upstream_status' => null,
            ]);
    }

    public function test_backup_groq_key_succeeds_when_primary_key_hits_429(): void
    {
        config([
            'autocutsub.groq.api_key' => 'gsk_primary_exhausted',
            'autocutsub.groq.backup_api_keys' => ['gsk_backup_healthy'],
        ]);

        Http::fake([
            'https://api.groq.com/openai/v1/audio/transcriptions' => Http::sequence()
                ->push(['error' => ['message' => 'Rate limit']], 429)
                ->push([
                    'language' => 'id',
                    'duration' => 3.2,
                    'text' => 'Berhasil pakai key cadangan.',
                    'segments' => [
                        ['start' => 0.0, 'end' => 3.2, 'text' => 'Berhasil pakai key cadangan.'],
                    ],
                ], 200),
        ]);

        $user = User::factory()->create();
        $audio = UploadedFile::fake()->create('sample.mp3', 60, 'audio/mpeg');

        $this->actingAs($user)
            ->postJson(route('api.transcribe'), ['audio' => $audio, 'language' => 'id'])
            ->assertOk()
            ->assertJson([
                'fallback' => false,
                'source' => 'groq',
                'text' => 'Berhasil pakai key cadangan.',
            ]);

        Http::assertSentCount(2);
    }

    public function test_transcribe_endpoint_enforces_per_user_rate_limit(): void
    {
        config([
            'autocutsub.transcribe.rate_limit_per_minute' => 2,
            'autocutsub.groq.api_key' => '',
            'autocutsub.groq.backup_api_keys' => [],
        ]);

        $user = User::factory()->create();

        for ($i = 0; $i < 2; $i++) {
            $audio = UploadedFile::fake()->create('sample.mp3', 50, 'audio/mpeg');
            $this->actingAs($user)
                ->postJson(route('api.transcribe'), ['audio' => $audio])
                ->assertOk();
        }

        $thirdAudio = UploadedFile::fake()->create('sample.mp3', 50, 'audio/mpeg');
        $this->actingAs($user)
            ->postJson(route('api.transcribe'), ['audio' => $thirdAudio])
            ->assertTooManyRequests();
    }

    public function test_groq_400_bad_request_includes_upstream_error_detail_in_fallback_message(): void
    {
        config([
            'autocutsub.groq.api_key' => 'gsk_test_primary_key',
            'autocutsub.groq.backup_api_keys' => [],
            'autocutsub.groq.model' => 'meta-llama/llama-prompt-guard-2-86m',
        ]);

        Http::fake([
            'https://api.groq.com/openai/v1/audio/transcriptions' => Http::response([
                'error' => [
                    'message' => 'The model `meta-llama/llama-prompt-guard-2-86m` does not support audio transcription.',
                    'type' => 'invalid_request_error',
                ],
            ], 400),
        ]);

        $user = User::factory()->create();
        $audio = UploadedFile::fake()->create('sample.mp3', 60, 'audio/mpeg');

        $response = $this->actingAs($user)
            ->postJson(route('api.transcribe'), ['audio' => $audio, 'language' => 'id'])
            ->assertOk()
            ->assertJson([
                'fallback' => true,
                'source' => 'fallback',
                'reason' => 'upstream_request_error',
                'upstream_status' => 400,
            ]);

        $this->assertStringContainsString('HTTP 400', (string) $response->json('message'));
        $this->assertStringContainsString('does not support audio transcription', (string) $response->json('message'));
    }

    public function test_groq_requests_word_and_segment_granularities_and_maps_words_to_segments(): void
    {
        config([
            'autocutsub.groq.api_key' => 'gsk_test_primary_key',
            'autocutsub.groq.backup_api_keys' => [],
            'autocutsub.groq.base_url' => 'https://api.groq.com/openai/v1',
            'autocutsub.groq.model' => 'whisper-large-v3-turbo',
        ]);

        Http::fake([
            'https://api.groq.com/openai/v1/audio/transcriptions' => Http::response([
                'task' => 'transcribe',
                'language' => 'indonesian',
                'duration' => 4.2,
                'text' => 'Halo semuanya. Ayo mulai.',
                'words' => [
                    ['word' => 'Halo', 'start' => 0.1, 'end' => 0.6],
                    ['word' => 'semuanya.', 'start' => 0.65, 'end' => 1.5],
                    ['word' => 'Ayo', 'start' => 2.1, 'end' => 2.7],
                    ['word' => 'mulai.', 'start' => 2.75, 'end' => 3.9],
                ],
                'segments' => [
                    ['id' => 0, 'start' => 0.0, 'end' => 1.6, 'text' => 'Halo semuanya.'],
                    ['id' => 1, 'start' => 2.0, 'end' => 4.0, 'text' => 'Ayo mulai.'],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();
        $audio = UploadedFile::fake()->create('voice.mp3', 120, 'audio/mpeg');

        $response = $this->actingAs($user)->postJson(route('api.transcribe'), [
            'audio' => $audio,
            'language' => 'id',
        ]);

        $response->assertOk()
            ->assertJsonPath('segments.0.words.0.word', 'Halo')
            ->assertJsonPath('segments.0.words.1.word', 'semuanya.')
            ->assertJsonCount(2, 'segments.0.words')
            ->assertJsonPath('segments.1.words.0.word', 'Ayo')
            ->assertJsonPath('segments.1.words.1.word', 'mulai.')
            ->assertJsonCount(2, 'segments.1.words');

        Http::assertSent(function (HttpClientRequest $request): bool {
            return $request->hasFile('timestamp_granularities[]', 'segment')
                && $request->hasFile('timestamp_granularities[]', 'word');
        });
    }
}

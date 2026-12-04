<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class GroqTranscriptionService
{
    /**
     * Transcribe an audio file via Groq Whisper API with automatic fallback metadata on failure.
     *
     * @return array<string, mixed>
     */
    public function transcribe(UploadedFile $audioFile, ?string $language = null): array
    {
        $apiKeys = $this->resolveApiKeys();

        if ($apiKeys === []) {
            return $this->fallbackResponse(
                'api_key_missing',
                null,
                'GROQ_API_KEY belum dikonfigurasi. Beralih otomatis ke Whisper lokal di browser.'
            );
        }

        $filePath = $audioFile->getRealPath() ?: $audioFile->getPathname();
        $fileContents = $filePath !== false ? @file_get_contents($filePath) : false;

        if ($fileContents === false) {
            return $this->fallbackResponse(
                'audio_read_error',
                null,
                'Berkas audio tidak dapat dibaca di server. Beralih otomatis ke Whisper lokal di browser.'
            );
        }

        $endpoint = config('autocutsub.groq.base_url').'/audio/transcriptions';
        $model = (string) config('autocutsub.groq.model', 'whisper-large-v3-turbo');
        $timeout = (int) config('autocutsub.groq.timeout', 90);
        $fileName = $audioFile->getClientOriginalName() ?: 'audio.mp3';

        $payload = [
            'model' => $model,
            'response_format' => 'verbose_json',
            'timestamp_granularities[]' => 'segment',
        ];

        $normalizedLanguage = $language !== null ? trim($language) : null;
        if ($normalizedLanguage !== null && $normalizedLanguage !== '' && strtolower($normalizedLanguage) !== 'auto') {
            $payload['language'] = $normalizedLanguage;
        }

        $totalKeys = count($apiKeys);

        foreach ($apiKeys as $index => $apiKey) {
            $hasNextKey = $index < ($totalKeys - 1);

            try {
                $response = Http::withToken($apiKey)
                    ->timeout($timeout)
                    ->acceptJson()
                    ->attach('file', $fileContents, $fileName)
                    ->post($endpoint, $payload);
            } catch (ConnectionException) {
                return $this->fallbackResponse(
                    'network_error',
                    null,
                    'Koneksi ke Groq API gagal atau timeout. Beralih otomatis ke Whisper lokal di browser.'
                );
            }

            $status = $response->status();

            if ($response->successful()) {
                $json = $response->json();

                if (! is_array($json)) {
                    return $this->fallbackResponse(
                        'upstream_server_error',
                        $status,
                        'Respons Groq API tidak valid. Beralih otomatis ke Whisper lokal di browser.'
                    );
                }

                return $this->normalizeSuccessResponse($json, $model, $normalizedLanguage);
            }

            if ($status === 429) {
                if ($hasNextKey) {
                    continue;
                }

                return $this->fallbackResponse(
                    'quota_exceeded',
                    429,
                    'Kuota Groq API habis. Beralih otomatis ke Whisper lokal di browser.'
                );
            }

            if (in_array($status, [401, 402, 403], true)) {
                if ($hasNextKey) {
                    continue;
                }

                return $this->fallbackResponse(
                    'auth_or_billing_error',
                    $status,
                    'Kunci atau status tagihan Groq API bermasalah. Beralih otomatis ke Whisper lokal di browser.'
                );
            }

            if ($status >= 500) {
                return $this->fallbackResponse(
                    'upstream_server_error',
                    $status,
                    'Server Groq API sedang gangguan. Beralih otomatis ke Whisper lokal di browser.'
                );
            }

            $upstreamError = trim((string) data_get($response->json(), 'error.message', ''));

            Log::warning('Groq Whisper API rejected transcription request.', [
                'status' => $status,
                'model' => $model,
                'detail' => $upstreamError !== '' ? Str::limit($upstreamError, 180) : null,
            ]);

            $detailSuffix = $upstreamError !== ''
                ? ' (HTTP '.$status.': '.Str::limit($upstreamError, 180).')'
                : ' (HTTP '.$status.')';

            return $this->fallbackResponse(
                'upstream_request_error',
                $status,
                'Permintaan ke Groq API ditolak'.$detailSuffix.'. Beralih otomatis ke Whisper lokal di browser.'
            );
        }

        return $this->fallbackResponse(
            'quota_exceeded',
            429,
            'Seluruh kunci Groq API gagal digunakan. Beralih otomatis ke Whisper lokal di browser.'
        );
    }

    /**
     * Gather deduplicated primary and backup Groq API keys.
     *
     * @return list<string>
     */
    private function resolveApiKeys(): array
    {
        $primary = trim((string) config('autocutsub.groq.api_key', ''));
        $backups = config('autocutsub.groq.backup_api_keys', []);
        $backups = is_array($backups) ? $backups : [];

        $candidates = array_merge([$primary], $backups);

        return array_values(array_unique(array_filter(array_map(
            static fn (mixed $key): string => trim((string) $key),
            $candidates
        ), static fn (string $key): bool => $key !== '')));
    }

    /**
     * Normalize Groq verbose_json transcription payload into unified AutoCutSub segment schema.
     *
     * @param  array<string, mixed>  $json
     * @return array<string, mixed>
     */
    private function normalizeSuccessResponse(array $json, string $model, ?string $requestedLanguage): array
    {
        $rawSegments = is_array($json['segments'] ?? null) ? $json['segments'] : [];
        $normalizedSegments = [];
        $sequence = 1;

        foreach ($rawSegments as $segment) {
            if (! is_array($segment)) {
                continue;
            }

            $text = trim((string) ($segment['text'] ?? ''));
            if ($text === '') {
                continue;
            }

            $start = max(0.0, round((float) ($segment['start'] ?? 0.0), 3));
            $end = max($start + 0.1, round((float) ($segment['end'] ?? ($start + 0.5)), 3));

            $normalizedSegments[] = [
                'sequence' => $sequence,
                'start' => $start,
                'end' => $end,
                'text' => $text,
            ];
            $sequence++;
        }

        $fullText = trim((string) ($json['text'] ?? ''));

        if ($normalizedSegments === [] && $fullText !== '') {
            $duration = isset($json['duration']) ? (float) $json['duration'] : 1.0;

            $normalizedSegments[] = [
                'sequence' => 1,
                'start' => 0.0,
                'end' => max(0.5, round($duration, 3)),
                'text' => $fullText,
            ];
        }

        if ($fullText === '' && $normalizedSegments !== []) {
            $fullText = implode(' ', array_column($normalizedSegments, 'text'));
        }

        return [
            'fallback' => false,
            'source' => 'groq',
            'model' => $model,
            'language' => (string) ($json['language'] ?? ($requestedLanguage ?: 'auto')),
            'duration' => isset($json['duration']) ? round((float) $json['duration'], 3) : null,
            'text' => $fullText,
            'segments' => $normalizedSegments,
        ];
    }

    /**
     * Build consistent fallback response signaling the browser to run local Whisper.
     *
     * @return array<string, mixed>
     */
    private function fallbackResponse(string $reason, ?int $upstreamStatus, string $message): array
    {
        return [
            'fallback' => true,
            'source' => 'fallback',
            'reason' => $reason,
            'upstream_status' => $upstreamStatus,
            'message' => $message,
        ];
    }
}

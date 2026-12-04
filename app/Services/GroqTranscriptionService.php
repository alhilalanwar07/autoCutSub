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
                    ->attach('timestamp_granularities[]', 'segment')
                    ->attach('timestamp_granularities[]', 'word')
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
        $topLevelWords = $this->normalizeWords($json['words'] ?? []);
        $parsedSegments = [];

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

            $parsedSegments[] = [
                'start' => $start,
                'end' => $end,
                'text' => $text,
                'raw_words' => $segment['words'] ?? null,
            ];
        }

        $normalizedSegments = [];
        $wordCursor = 0;
        $totalTopWords = count($topLevelWords);
        $totalParsed = count($parsedSegments);

        foreach ($parsedSegments as $idx => $segment) {
            $start = $segment['start'];
            $end = $segment['end'];
            $nextStart = ($idx + 1 < $totalParsed) ? $parsedSegments[$idx + 1]['start'] : null;

            $inlineWords = $this->normalizeWords($segment['raw_words']);
            $segmentWords = [];

            if ($inlineWords !== []) {
                foreach ($inlineWords as $w) {
                    $wStart = max($start, min($end - 0.02, $w['start']));
                    $wEnd = max($wStart + 0.02, min($end, $w['end']));
                    $segmentWords[] = [
                        'word' => $w['word'],
                        'start' => round($wStart, 3),
                        'end' => round($wEnd, 3),
                    ];
                }
            } elseif ($topLevelWords !== []) {
                while ($wordCursor < $totalTopWords && $idx > 0 && $topLevelWords[$wordCursor]['end'] < ($start - 0.08)) {
                    $wordCursor++;
                }

                $maxMid = $nextStart !== null
                    ? min($end + 0.05, ($end + $nextStart) / 2)
                    : ($end + 0.08);

                while ($wordCursor < $totalTopWords) {
                    $w = $topLevelWords[$wordCursor];
                    $mid = ($w['start'] + $w['end']) / 2;

                    if ($mid > $maxMid) {
                        break;
                    }

                    if ($idx === 0 || $mid >= ($start - 0.08)) {
                        $wStart = max($start, min($end - 0.02, $w['start']));
                        $wEnd = max($wStart + 0.02, min($end, $w['end']));
                        $segmentWords[] = [
                            'word' => $w['word'],
                            'start' => round($wStart, 3),
                            'end' => round($wEnd, 3),
                        ];
                    }

                    $wordCursor++;
                }
            }

            $normalizedSegments[] = [
                'sequence' => $idx + 1,
                'start' => $start,
                'end' => $end,
                'text' => $segment['text'],
                'words' => $segmentWords,
            ];
        }

        $fullText = trim((string) ($json['text'] ?? ''));

        if ($normalizedSegments === [] && $fullText !== '') {
            $duration = isset($json['duration']) ? (float) $json['duration'] : 1.0;

            $normalizedSegments[] = [
                'sequence' => 1,
                'start' => 0.0,
                'end' => max(0.5, round($duration, 3)),
                'text' => $fullText,
                'words' => $topLevelWords,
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
     * Normalize raw word timestamp entries from Groq verbose_json output.
     *
     * @return list<array{word: string, start: float, end: float}>
     */
    private function normalizeWords(mixed $rawWords): array
    {
        if (! is_array($rawWords)) {
            return [];
        }

        $words = [];

        foreach ($rawWords as $item) {
            if (! is_array($item)) {
                continue;
            }

            $wordText = trim((string) ($item['word'] ?? ''));
            if ($wordText === '') {
                continue;
            }

            $start = max(0.0, round((float) ($item['start'] ?? 0.0), 3));
            $end = max($start + 0.02, round((float) ($item['end'] ?? ($start + 0.1)), 3));

            $words[] = [
                'word' => $wordText,
                'start' => $start,
                'end' => $end,
            ];
        }

        usort($words, static fn (array $a, array $b): int => $a['start'] <=> $b['start']);

        return $words;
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

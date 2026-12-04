<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class GroqClipFinderService
{
    /**
     * Analyze timestamped subtitle segments & audio energy peaks using Groq LLM
     * to recommend high-retention short clip candidates.
     *
     * @param  iterable<int, mixed>  $segments
     * @param  list<array{time: float|int, energy: float|int}>  $audioPeaks
     * @return array<string, mixed>
     */
    public function discover(
        iterable $segments,
        float $durationSeconds,
        array $audioPeaks = [],
        int $maxClips = 5,
        float $minDuration = 15.0,
        float $maxDuration = 75.0,
        string $language = 'id'
    ): array {
        $apiKeys = $this->resolveApiKeys();

        if ($apiKeys === []) {
            return [
                'ok' => false,
                'status' => 422,
                'reason' => 'api_key_missing',
                'message' => 'GROQ_API_KEY belum dikonfigurasi di server untuk AI Viral Clip Finder.',
            ];
        }

        [$transcriptText, $maxSegmentEnd] = $this->formatTranscript($segments);
        if ($transcriptText === '') {
            return [
                'ok' => false,
                'status' => 422,
                'reason' => 'empty_transcript',
                'message' => 'Transkrip subtitle kosong; tidak ada dialog untuk dianalisis.',
            ];
        }

        $effectiveDuration = max($durationSeconds, $maxSegmentEnd, 10.0);
        $peaksSummary = $this->formatPeaks($audioPeaks);

        $endpoint = config('autocutsub.groq.base_url').'/chat/completions';
        $model = (string) config('autocutsub.groq.llm_model', 'llama-3.3-70b-versatile');
        $timeout = (int) config('autocutsub.groq.timeout', 90);

        $systemPrompt = implode(' ', [
            'Anda adalah kurator & editor klip video pendek viral (Shorts/Reels/TikTok).',
            'Tugas Anda menganalisis transkrip bertimestamp [mulai-selesai] dan sinyal energi audio',
            'untuk menemukan potongan momen paling menarik (hook kuat, punchline, insight utama, atau perdebatan tajam).',
            'Selalu kembalikan HANYA objek JSON valid dengan key "clips" berupa array.',
            'Setiap item di "clips" wajib memiliki field:',
            'title (judul pendek <= 80 kar Bahasa Indonesia),',
            'hook_text (headline hook <= 100 kar),',
            'start_seconds (angka float),',
            'end_seconds (angka float),',
            'viral_score (integer 0-100),',
            'viral_reason (alasan singkat Bahasa Indonesia).',
            'Jangan mengarang timestamp di luar durasi transkrip.',
        ]);

        $userPrompt = sprintf(
            "Bahasa utama: %s | Total durasi video: %.2f detik.\n".
            "Target jumlah klip: maksimal %d klip terbaik (durasi ideal %.0f-%.0f detik per klip).\n".
            "Puncak energi audio (tawa/intonasi tinggi): %s\n\n".
            "Transkrip bertimestamp:\n%s",
            $language ?: 'id',
            $effectiveDuration,
            $maxClips,
            $minDuration,
            $maxDuration,
            $peaksSummary,
            $transcriptText
        );

        $totalKeys = count($apiKeys);

        foreach ($apiKeys as $index => $apiKey) {
            $hasNextKey = $index < ($totalKeys - 1);

            try {
                $response = Http::withToken($apiKey)
                    ->timeout($timeout)
                    ->acceptJson()
                    ->post($endpoint, [
                        'model' => $model,
                        'temperature' => 0.3,
                        'response_format' => ['type' => 'json_object'],
                        'messages' => [
                            ['role' => 'system', 'content' => $systemPrompt],
                            ['role' => 'user', 'content' => $userPrompt],
                        ],
                    ]);
            } catch (ConnectionException) {
                return [
                    'ok' => false,
                    'status' => 502,
                    'reason' => 'network_error',
                    'message' => 'Koneksi ke Groq Chat API gagal atau timeout.',
                ];
            }

            $status = $response->status();

            if ($response->successful()) {
                $rawContent = (string) data_get($response->json(), 'choices.0.message.content', '');
                $clips = $this->parseClipCandidates($rawContent, $effectiveDuration, $maxClips);

                if ($clips === []) {
                    return [
                        'ok' => false,
                        'status' => 422,
                        'reason' => 'no_candidates',
                        'message' => 'AI tidak menemukan kandidat klip berdurasi >= 5 detik dari transkrip ini.',
                    ];
                }

                return [
                    'ok' => true,
                    'model' => $model,
                    'clips' => $clips,
                ];
            }

            if (in_array($status, [429, 401, 402, 403], true) && $hasNextKey) {
                continue;
            }

            $upstreamError = trim((string) data_get($response->json(), 'error.message', ''));
            $detail = $upstreamError !== '' ? ' (HTTP '.$status.': '.Str::limit($upstreamError, 180).')' : ' (HTTP '.$status.')';

            Log::warning('Groq Clip Finder request failed.', [
                'status' => $status,
                'model' => $model,
                'detail' => $upstreamError !== '' ? Str::limit($upstreamError, 180) : null,
            ]);

            return [
                'ok' => false,
                'status' => $status === 429 ? 429 : 502,
                'reason' => $status === 429 ? 'quota_exceeded' : 'upstream_error',
                'message' => 'Permintaan ke Groq AI Viral Finder gagal'.$detail.'.',
            ];
        }

        return [
            'ok' => false,
            'status' => 429,
            'reason' => 'quota_exceeded',
            'message' => 'Seluruh kunci Groq API gagal digunakan.',
        ];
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

        return array_values(array_unique(array_filter(array_map(
            static fn (mixed $key): string => trim((string) $key),
            array_merge([$primary], $backups)
        ), static fn (string $key): bool => $key !== '')));
    }

    /**
     * @param  iterable<int, mixed>  $segments
     * @return array{0: string, 1: float}
     */
    private function formatTranscript(iterable $segments): array
    {
        $lines = [];
        $totalChars = 0;
        $maxEnd = 0.0;

        foreach ($segments as $seg) {
            $start = is_array($seg) ? (float) ($seg['start_seconds'] ?? 0.0) : (float) ($seg->start_seconds ?? 0.0);
            $end = is_array($seg) ? (float) ($seg['end_seconds'] ?? $start) : (float) ($seg->end_seconds ?? $start);
            $rawText = is_array($seg) ? (string) ($seg['text'] ?? '') : (string) ($seg->text ?? '');
            $text = trim((string) preg_replace('/\s+/', ' ', $rawText));

            if ($text === '') {
                continue;
            }

            $startSafe = max(0.0, $start);
            $endSafe = max($startSafe, $end);
            $maxEnd = max($maxEnd, $endSafe);

            $line = sprintf('[%.2f-%.2f] %s', $startSafe, $endSafe, $text);
            if ($totalChars + strlen($line) > 24_000) {
                break;
            }
            $lines[] = $line;
            $totalChars += strlen($line) + 1;
        }

        return [implode("\n", $lines), $maxEnd];
    }

    /**
     * @param  list<array{time: float|int, energy: float|int}>  $audioPeaks
     */
    private function formatPeaks(array $audioPeaks): string
    {
        if ($audioPeaks === []) {
            return 'Tidak ada data energi suara terpisah.';
        }

        $parts = [];
        foreach (array_slice($audioPeaks, 0, 12) as $peak) {
            $time = max(0.0, (float) ($peak['time'] ?? 0.0));
            $energy = max(0.0, min(1.0, (float) ($peak['energy'] ?? 0.0)));
            $parts[] = sprintf('%.1fs (%.2f)', $time, $energy);
        }

        return implode(', ', $parts);
    }

    /**
     * Parse, normalize, clamp, and sort JSON clip candidates from Groq response.
     *
     * @return list<array<string, mixed>>
     */
    private function parseClipCandidates(string $rawContent, float $effectiveDuration, int $maxClips): array
    {
        $cleaned = trim($rawContent);
        $cleaned = (string) preg_replace('/^```(?:json)?\s*|\s*```$/i', '', $cleaned);
        $decoded = json_decode($cleaned, true);

        if (! is_array($decoded)) {
            return [];
        }

        $rawList = isset($decoded['clips']) && is_array($decoded['clips'])
            ? $decoded['clips']
            : (array_is_list($decoded) ? $decoded : []);

        $normalized = [];

        foreach ($rawList as $item) {
            if (! is_array($item)) {
                continue;
            }

            $start = round(max(0.0, (float) ($item['start_seconds'] ?? -1)), 3);
            $rawEnd = (float) ($item['end_seconds'] ?? -1);
            $end = round(min($effectiveDuration, $rawEnd), 3);

            if ($end - $start < 5.0) {
                continue;
            }

            $title = trim((string) ($item['title'] ?? ''));
            if ($title === '') {
                $title = 'Klip Viral '.(count($normalized) + 1);
            }

            $hookText = trim((string) ($item['hook_text'] ?? ''));
            $reason = trim((string) ($item['viral_reason'] ?? ''));
            $score = min(100, max(0, (int) round((float) ($item['viral_score'] ?? 70))));

            $normalized[] = [
                'title' => Str::limit($title, 180, ''),
                'hook_text' => $hookText !== '' ? Str::limit($hookText, 255, '') : null,
                'start_seconds' => $start,
                'end_seconds' => $end,
                'viral_score' => $score,
                'viral_reason' => $reason !== '' ? Str::limit($reason, 1000, '') : null,
            ];
        }

        usort($normalized, static function (array $a, array $b): int {
            $scoreCmp = $b['viral_score'] <=> $a['viral_score'];

            return $scoreCmp !== 0 ? $scoreCmp : ($a['start_seconds'] <=> $b['start_seconds']);
        });

        return array_slice($normalized, 0, max(1, $maxClips));
    }
}

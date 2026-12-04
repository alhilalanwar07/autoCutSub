<?php

namespace App\Services;

class SubtitleExporter
{
    /**
     * Format seconds into WebVTT timestamp (HH:MM:SS.mmm).
     */
    public function formatVttTimestamp(float $seconds): string
    {
        $totalMs = (int) round(max(0.0, $seconds) * 1000);

        $hours = intdiv($totalMs, 3_600_000);
        $totalMs %= 3_600_000;

        $minutes = intdiv($totalMs, 60_000);
        $totalMs %= 60_000;

        $secs = intdiv($totalMs, 1_000);
        $ms = $totalMs % 1_000;

        return sprintf('%02d:%02d:%02d.%03d', $hours, $minutes, $secs, $ms);
    }

    /**
     * Convert subtitle segments into valid WebVTT (.vtt) text.
     *
     * @param  iterable<int, mixed>  $segments
     */
    public function toVtt(iterable $segments): string
    {
        $blocks = [];

        foreach ($segments as $segment) {
            [$text, $start, $end] = $this->extractSegment($segment);
            if ($text === '') {
                continue;
            }

            $safeText = str_replace('-->', '->', $text);
            $startFormatted = $this->formatVttTimestamp($start);
            $endFormatted = $this->formatVttTimestamp($end);

            $blocks[] = "{$startFormatted} --> {$endFormatted}\n{$safeText}";
        }

        if ($blocks === []) {
            return "WEBVTT\n";
        }

        return "WEBVTT\n\n".implode("\n\n", $blocks)."\n";
    }

    /**
     * Convert subtitle segments into a clean plain-text transcript (.txt).
     *
     * @param  iterable<int, mixed>  $segments
     */
    public function toTxt(iterable $segments, bool $includeTimestamps = false): string
    {
        $lines = [];

        foreach ($segments as $segment) {
            [$text, $start] = $this->extractSegment($segment);
            if ($text === '') {
                continue;
            }

            $singleLine = trim((string) preg_replace('/\s+/', ' ', $text));
            if ($singleLine === '') {
                continue;
            }

            if ($includeTimestamps) {
                $totalSeconds = (int) floor(max(0.0, $start));
                $mins = intdiv($totalSeconds, 60);
                $secs = $totalSeconds % 60;
                $lines[] = sprintf('[%02d:%02d] %s', $mins, $secs, $singleLine);
            } else {
                $lines[] = $singleLine;
            }
        }

        if ($lines === []) {
            return '';
        }

        return implode("\n", $lines)."\n";
    }

    /**
     * Extract normalized [text, start, end] tuple from array or Eloquent model.
     *
     * @return array{0: string, 1: float, 2: float}
     */
    private function extractSegment(mixed $segment): array
    {
        if (is_array($segment)) {
            $rawText = (string) ($segment['text'] ?? '');
            $start = (float) ($segment['start_seconds'] ?? $segment['start'] ?? 0.0);
            $end = (float) ($segment['end_seconds'] ?? $segment['end'] ?? $start);
        } else {
            $rawText = (string) ($segment->text ?? '');
            $start = (float) ($segment->start_seconds ?? $segment->start ?? 0.0);
            $end = (float) ($segment->end_seconds ?? $segment->end ?? $start);
        }

        $text = trim(str_replace(["\r\n", "\r"], "\n", $rawText));
        $startClamped = max(0.0, $start);
        $endClamped = max($startClamped, $end);

        return [$text, $startClamped, $endClamped];
    }
}

<?php

namespace App\Services;

class SrtFormatter
{
    /**
     * Format seconds into SRT timestamp (HH:MM:SS,mmm).
     */
    public function formatTimestamp(float $seconds): string
    {
        $totalMs = (int) round(max(0.0, $seconds) * 1000);

        $hours = intdiv($totalMs, 3_600_000);
        $totalMs %= 3_600_000;

        $minutes = intdiv($totalMs, 60_000);
        $totalMs %= 60_000;

        $secs = intdiv($totalMs, 1_000);
        $ms = $totalMs % 1_000;

        return sprintf('%02d:%02d:%02d,%03d', $hours, $minutes, $secs, $ms);
    }

    /**
     * Convert subtitle segments (models or arrays) into valid CRLF-separated SRT text.
     *
     * @param  iterable<int, mixed>  $segments
     */
    public function format(iterable $segments): string
    {
        $blocks = [];
        $index = 1;

        foreach ($segments as $segment) {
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
            if ($text === '') {
                continue;
            }

            $startClamped = max(0.0, $start);
            $endClamped = max($startClamped, $end);

            $startFormatted = $this->formatTimestamp($startClamped);
            $endFormatted = $this->formatTimestamp($endClamped);
            $srtText = str_replace("\n", "\r\n", $text);

            $blocks[] = "{$index}\r\n{$startFormatted} --> {$endFormatted}\r\n{$srtText}";
            $index++;
        }

        if ($blocks === []) {
            return '';
        }

        return implode("\r\n\r\n", $blocks)."\r\n";
    }
}

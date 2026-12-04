<?php

namespace Tests\Unit;

use App\Services\SubtitleExporter;
use PHPUnit\Framework\TestCase;

class SubtitleExporterTest extends TestCase
{
    public function test_it_formats_vtt_timestamps_including_negative_and_millisecond_carryover(): void
    {
        $exporter = new SubtitleExporter;

        $this->assertSame('00:00:00.000', $exporter->formatVttTimestamp(-2.5));
        $this->assertSame('01:02:03.450', $exporter->formatVttTimestamp(3723.45));
        $this->assertSame('00:01:00.000', $exporter->formatVttTimestamp(59.9999));
    }

    public function test_it_builds_valid_webvtt_output_and_escapes_arrows(): void
    {
        $exporter = new SubtitleExporter;

        $vtt = $exporter->toVtt([
            [
                'start_seconds' => 0.5,
                'end_seconds' => 2.25,
                'text' => '  Arah panah --> aman  ',
            ],
            [
                'start_seconds' => 3.0,
                'end_seconds' => 4.0,
                'text' => '   ',
            ],
            (object) [
                'start_seconds' => 4.5,
                'end_seconds' => 7.0,
                'text' => "Baris 1\r\nBaris 2",
            ],
        ]);

        $expected = "WEBVTT\n\n00:00:00.500 --> 00:00:02.250\nArah panah -> aman\n\n00:00:04.500 --> 00:00:07.000\nBaris 1\nBaris 2\n";
        $this->assertSame($expected, $vtt);
        $this->assertSame("WEBVTT\n", $exporter->toVtt([]));
    }

    public function test_it_builds_plain_text_transcript_with_optional_timestamps(): void
    {
        $exporter = new SubtitleExporter;
        $segments = [
            ['start_seconds' => 5.2, 'end_seconds' => 8.0, 'text' => "Halo\nsemuanya."],
            ['start_seconds' => 65.0, 'end_seconds' => 70.0, 'text' => 'Selamat datang.'],
        ];

        $this->assertSame("Halo semuanya.\nSelamat datang.\n", $exporter->toTxt($segments));
        $this->assertSame(
            "[00:05] Halo semuanya.\n[01:05] Selamat datang.\n",
            $exporter->toTxt($segments, true)
        );
        $this->assertSame('', $exporter->toTxt([]));
    }
}

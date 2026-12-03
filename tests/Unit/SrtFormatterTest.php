<?php

namespace Tests\Unit;

use App\Services\SrtFormatter;
use PHPUnit\Framework\TestCase;

class SrtFormatterTest extends TestCase
{
    public function test_it_formats_timestamps_including_negative_and_millisecond_carryover(): void
    {
        $formatter = new SrtFormatter();

        $this->assertSame('00:00:00,000', $formatter->formatTimestamp(-1.25));
        $this->assertSame('00:00:00,000', $formatter->formatTimestamp(0.0));
        $this->assertSame('01:01:01,250', $formatter->formatTimestamp(3661.25));
        $this->assertSame('00:00:01,000', $formatter->formatTimestamp(0.9999));
        $this->assertSame('00:01:00,000', $formatter->formatTimestamp(59.9999));
    }

    public function test_it_formats_multiple_segments_and_skips_blank_cues(): void
    {
        $formatter = new SrtFormatter();

        $srt = $formatter->format([
            [
                'start_seconds' => 0.5,
                'end_seconds' => 2.75,
                'text' => '  Halo dunia!  ',
            ],
            [
                'start_seconds' => 3.0,
                'end_seconds' => 4.0,
                'text' => '   ',
            ],
            (object) [
                'start_seconds' => 4.2,
                'end_seconds' => 6.8,
                'text' => "Baris satu\nBaris dua",
            ],
        ]);

        $expected = "1\r\n00:00:00,500 --> 00:00:02,750\r\nHalo dunia!\r\n\r\n2\r\n00:00:04,200 --> 00:00:06,800\r\nBaris satu\r\nBaris dua\r\n";

        $this->assertSame($expected, $srt);
    }

    public function test_it_returns_empty_string_when_no_valid_segments_exist(): void
    {
        $formatter = new SrtFormatter();

        $this->assertSame('', $formatter->format([]));
        $this->assertSame('', $formatter->format([
            ['start_seconds' => 0.0, 'end_seconds' => 1.0, 'text' => ''],
        ]));
    }
}

import { describe, expect, it } from 'vitest';
import {
    mergeAdjacentSegments,
    parseSrt,
    replaceInSegments,
    splitSegment,
} from '../../resources/ts/subtitles/srtParser';

describe('srtParser dan utilitas manipulasi segmen', () => {
    it('mem-parsing berkas SRT dengan BOM, CRLF, titik desimal, dan multi-baris', () => {
        const raw =
            '\uFEFF1\r\n00:00:01,250 --> 00:00:03,500\r\nHalo teman-teman\r\nSelamat datang\r\n\r\n' +
            '2\n00:01:04.100 --> 00:01:06.850\nIni baris kedua\n\n' +
            'blok tidak valid tanpa timestamp\n\n';

        const segments = parseSrt(raw);
        expect(segments).toEqual([
            {
                sequence: 1,
                start_seconds: 1.25,
                end_seconds: 3.5,
                text: 'Halo teman-teman\nSelamat datang',
            },
            {
                sequence: 2,
                start_seconds: 64.1,
                end_seconds: 66.85,
                text: 'Ini baris kedua',
            },
        ]);
    });

    it('melakukan cari & ganti massal secara case-insensitive maupun case-sensitive', () => {
        const segments = [
            { sequence: 1, start_seconds: 0, end_seconds: 2, text: 'Laravel sangat cepat. laravel mantap.' },
            { sequence: 2, start_seconds: 2, end_seconds: 4, text: 'Gunakan laravel untuk web.' },
        ];

        const insensitive = replaceInSegments(segments, 'laravel', 'Laravel 13', false);
        expect(insensitive.replacedCount).toBe(3);
        expect(insensitive.segments[0].text).toBe('Laravel 13 sangat cepat. Laravel 13 mantap.');

        const sensitive = replaceInSegments(segments, 'laravel', 'Laravel 13', true);
        expect(sensitive.replacedCount).toBe(2);
        expect(sensitive.segments[0].text).toBe('Laravel sangat cepat. Laravel 13 mantap.');
    });

    it('memecah satu segmen menjadi dua dengan durasi dan kata proporsional', () => {
        const segments = [
            { sequence: 1, start_seconds: 2.0, end_seconds: 6.0, text: 'Belajar Auto Cut Hari Ini' },
        ];

        const result = splitSegment(segments, 0);
        expect(result).toHaveLength(2);
        expect(result[0]).toEqual({
            sequence: 1,
            start_seconds: 2.0,
            end_seconds: 4.0,
            text: 'Belajar Auto Cut',
        });
        expect(result[1]).toEqual({
            sequence: 2,
            start_seconds: 4.0,
            end_seconds: 6.0,
            text: 'Hari Ini',
        });
    });

    it('menggabungkan dua segmen bersebelahan dan memperbarui nomor urut', () => {
        const segments = [
            { sequence: 1, start_seconds: 1.0, end_seconds: 2.5, text: 'Halo' },
            { sequence: 2, start_seconds: 2.6, end_seconds: 4.2, text: 'semua orang' },
            { sequence: 3, start_seconds: 5.0, end_seconds: 6.0, text: 'Lanjut' },
        ];

        const merged = mergeAdjacentSegments(segments, 0);
        expect(merged).toEqual([
            { sequence: 1, start_seconds: 1.0, end_seconds: 4.2, text: 'Halo semua orang' },
            { sequence: 2, start_seconds: 5.0, end_seconds: 6.0, text: 'Lanjut' },
        ]);
    });
});

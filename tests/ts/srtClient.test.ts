import { describe, expect, it } from 'vitest';
import {
    buildSrt,
    formatDisplayTime,
    formatSrtTimestamp,
    normalizeFontFamily,
} from '../../resources/ts/subtitles/srtClient';

describe('srtClient', () => {
    it('menormalkan nama font hanya ke Poppins atau Lato', () => {
        expect(normalizeFontFamily('lato')).toBe('Lato');
        expect(normalizeFontFamily('  Lato  ')).toBe('Lato');
        expect(normalizeFontFamily('Poppins')).toBe('Poppins');
        expect(normalizeFontFamily('Arial')).toBe('Poppins');
    });

    it('memformat timestamp SRT HH:MM:SS,mmm dengan akurat', () => {
        expect(formatSrtTimestamp(0)).toBe('00:00:00,000');
        expect(formatSrtTimestamp(-3)).toBe('00:00:00,000');
        expect(formatSrtTimestamp(65.432)).toBe('00:01:05,432');
        expect(formatSrtTimestamp(3661.9999)).toBe('01:01:02,000');
    });

    it('memformat waktu tampilan mm:ss.d dengan aman', () => {
        expect(formatDisplayTime(0)).toBe('00:00.0');
        expect(formatDisplayTime(NaN)).toBe('00:00.0');
        expect(formatDisplayTime(75.34)).toBe('01:15.3');
    });

    it('membangun output SRT dengan CRLF, melewati teks kosong, dan mengurutkan indeks', () => {
        const srt = buildSrt([
            { sequence: 1, start_seconds: 1.5, end_seconds: 3.0, text: 'Halo\r\ndunia' },
            { sequence: 2, start_seconds: 3.5, end_seconds: 4.0, text: '   ' },
            { sequence: 3, start_seconds: 5.0, end_seconds: 4.0, text: 'Penutup' },
        ]);

        expect(srt).toBe(
            '1\r\n00:00:01,500 --> 00:00:03,000\r\nHalo\r\ndunia\r\n\r\n' +
                '2\r\n00:00:05,000 --> 00:00:05,000\r\nPenutup\r\n'
        );
    });

    it('mengembalikan string kosong jika seluruh segmen kosong', () => {
        expect(buildSrt([{ sequence: 1, start_seconds: 0, end_seconds: 1, text: '  ' }])).toBe('');
    });
});

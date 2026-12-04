import { describe, expect, it } from 'vitest';
import {
    getActiveWordIndex,
    remapSegmentWords,
    resolveSegmentWordLines,
    resolveSegmentWords,
    smartRebreakSegments,
} from '../../resources/ts/subtitles/smartRebreak';
import type { SubtitleSegment } from '../../resources/ts/types';

describe('smartRebreak & word-level helpers', () => {
    it('resolveSegmentWords memakai timing kata Groq saat tersedia dan fallback proporsional saat absen', () => {
        const groqSeg: SubtitleSegment = {
            sequence: 1,
            start_seconds: 1.0,
            end_seconds: 2.5,
            text: 'Halo semua dunia',
            words: [
                { word: 'Halo', start: 1.05, end: 1.4 },
                { word: 'semua', start: 1.45, end: 1.9 },
                { word: 'dunia', start: 1.95, end: 2.45 },
            ],
        };

        const resolved = resolveSegmentWords(groqSeg);
        expect(resolved).toHaveLength(3);
        expect(resolved[0]).toEqual({ word: 'Halo', start: 1.05, end: 1.4 });
        expect(resolved[2]).toEqual({ word: 'dunia', start: 1.95, end: 2.45 });

        // Fallback proporsional ketika words kosong atau teks diubah
        const manualSeg: SubtitleSegment = {
            sequence: 2,
            start_seconds: 0,
            end_seconds: 3.0,
            text: 'Satu dua tiga empat',
        };
        const synthesized = resolveSegmentWords(manualSeg);
        expect(synthesized).toHaveLength(4);
        expect(synthesized[0].start).toBe(0);
        expect(synthesized[3].end).toBe(3);
        expect(synthesized[1].start).toBeGreaterThanOrEqual(synthesized[0].end - 0.001);
    });

    it('resolveSegmentWordLines mempertahankan baris eksplisit dengan wordIndex berurutan', () => {
        const multiLineSeg: SubtitleSegment = {
            sequence: 1,
            start_seconds: 0,
            end_seconds: 2,
            text: 'Baris satu\nBaris dua tiga',
        };

        const lines = resolveSegmentWordLines(multiLineSeg);
        expect(lines).toHaveLength(2);
        expect(lines[0].map((w) => w.wordIndex)).toEqual([0, 1]);
        expect(lines[1].map((w) => w.wordIndex)).toEqual([2, 3, 4]);
    });

    it('getActiveWordIndex menghindari kedipan saat jeda kecil antar kata', () => {
        const words = [
            { word: 'Ayo', start: 1.0, end: 1.3 },
            { word: 'mulai', start: 1.5, end: 1.9 },
            { word: 'sekarang', start: 2.0, end: 2.5 },
        ];

        expect(getActiveWordIndex(words, 0.5)).toBe(0);
        expect(getActiveWordIndex(words, 1.15)).toBe(0);
        // Celah antara 1.3 dan 1.5 tetap mempertahankan kata index 0
        expect(getActiveWordIndex(words, 1.4)).toBe(0);
        expect(getActiveWordIndex(words, 1.6)).toBe(1);
        expect(getActiveWordIndex(words, 2.8)).toBe(2);
        expect(getActiveWordIndex([], 1.0)).toBe(-1);
    });

    it('remapSegmentWords menggeser dan menskalakan word timings secara konsisten', () => {
        const words = [
            { word: 'Satu', start: 2.0, end: 3.0 },
            { word: 'Dua', start: 3.0, end: 4.0 },
        ];

        const shifted = remapSegmentWords(words, 2.0, 4.0, 5.0, 7.0);
        expect(shifted).toEqual([
            { word: 'Satu', start: 5.0, end: 6.0 },
            { word: 'Dua', start: 6.0, end: 7.0 },
        ]);

        const scaled = remapSegmentWords(words, 2.0, 4.0, 2.0, 6.0);
        expect(scaled?.[0]).toEqual({ word: 'Satu', start: 2.0, end: 4.0 });
        expect(scaled?.[1]).toEqual({ word: 'Dua', start: 4.0, end: 6.0 });
    });

    it('smartRebreakSegments memecah kalimat panjang sesuai mode shorts, balanced, dan standard', () => {
        const longSeg: SubtitleSegment = {
            sequence: 1,
            start_seconds: 0,
            end_seconds: 6.0,
            text: 'Halo semuanya, hari ini kita bahas cara edit video cepat.',
            words: [
                { word: 'Halo', start: 0.0, end: 0.5 },
                { word: 'semuanya,', start: 0.5, end: 1.2 },
                { word: 'hari', start: 1.2, end: 1.6 },
                { word: 'ini', start: 1.6, end: 2.0 },
                { word: 'kita', start: 2.0, end: 2.4 },
                { word: 'bahas', start: 2.4, end: 3.0 },
                { word: 'cara', start: 3.0, end: 3.5 },
                { word: 'edit', start: 3.5, end: 4.1 },
                { word: 'video', start: 4.1, end: 4.8 },
                { word: 'cepat.', start: 4.8, end: 6.0 },
            ],
        };

        const shorts = smartRebreakSegments([longSeg], 'shorts');
        expect(shorts.length).toBeGreaterThanOrEqual(4);
        shorts.forEach((cue) => {
            expect(cue.text.split(/\s+/).length).toBeLessThanOrEqual(3);
            expect(cue.text).not.toContain('\n');
            expect(cue.words?.length).toBeGreaterThan(0);
        });
        expect(shorts[0].text).toBe('Halo semuanya,');
        expect(shorts[0].start_seconds).toBe(0);
        expect(shorts[shorts.length - 1].end_seconds).toBe(6.0);

        const balanced = smartRebreakSegments([longSeg], 'balanced');
        expect(balanced.length).toBeGreaterThanOrEqual(2);
        expect(balanced.some((c) => c.text.includes('\n'))).toBe(true);

        const standard = smartRebreakSegments([longSeg], 'standard');
        expect(standard.length).toBeGreaterThanOrEqual(1);
        standard.forEach((cue) => {
            cue.text.split('\n').forEach((line) => {
                expect(line.length).toBeLessThanOrEqual(42);
            });
        });
    });
});

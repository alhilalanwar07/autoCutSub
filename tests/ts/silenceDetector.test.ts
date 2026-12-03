import { describe, expect, it } from 'vitest';
import { detectSpeechSegments } from '../../resources/ts/audio/silenceDetector';

function fillRange(
    buffer: Float32Array,
    sampleRate: number,
    startSec: number,
    endSec: number,
    value: number
): void {
    const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
    const endIdx = Math.min(buffer.length, Math.floor(endSec * sampleRate));
    for (let i = startIdx; i < endIdx; i++) {
        buffer[i] = value;
    }
}

describe('detectSpeechSegments', () => {
    const sampleRate = 1000;

    it('mengembalikan 1 segmen penuh ketika Auto Cut dinonaktifkan', () => {
        const buffer = new Float32Array(sampleRate * 5);
        const result = detectSpeechSegments(buffer, sampleRate, 5, {
            enabled: false,
            thresholdDb: -35,
            minSilenceMs: 450,
            paddingMs: 120,
        });

        expect(result.speechSegments).toEqual([{ start: 0, end: 5 }]);
        expect(result.silenceSegments).toEqual([]);
        expect(result.keptDuration).toBe(5);
        expect(result.savedPercent).toBe(0);
    });

    it('mengidentifikasi audio hening penuh dengan savedPercent 100', () => {
        const buffer = new Float32Array(sampleRate * 4);
        const result = detectSpeechSegments(buffer, sampleRate, 4, {
            enabled: true,
            thresholdDb: -35,
            minSilenceMs: 400,
            paddingMs: 100,
        });

        expect(result.speechSegments).toEqual([]);
        expect(result.silenceSegments).toEqual([{ start: 0, end: 4 }]);
        expect(result.keptDuration).toBe(0);
        expect(result.savedPercent).toBe(100);
    });

    it('memisahkan dua klip suara dengan jeda lebih panjang dari minSilenceMs', () => {
        const buffer = new Float32Array(sampleRate * 6);
        fillRange(buffer, sampleRate, 0.5, 1.5, 0.5);
        fillRange(buffer, sampleRate, 3.5, 4.5, 0.5);

        const result = detectSpeechSegments(buffer, sampleRate, 6, {
            enabled: true,
            thresholdDb: -30,
            minSilenceMs: 400,
            paddingMs: 100,
        });

        expect(result.speechSegments).toHaveLength(2);
        expect(result.speechSegments[0].start).toBeCloseTo(0.4, 2);
        expect(result.speechSegments[0].end).toBeCloseTo(1.6, 2);
        expect(result.speechSegments[1].start).toBeCloseTo(3.4, 2);
        expect(result.speechSegments[1].end).toBeCloseTo(4.6, 2);
        expect(result.silenceSegments.length).toBeGreaterThanOrEqual(2);
        expect(result.savedPercent).toBeGreaterThan(40);
    });

    it('menjembatani jeda pendek di bawah minSilenceMs menjadi satu klip', () => {
        const buffer = new Float32Array(sampleRate * 5);
        fillRange(buffer, sampleRate, 1.0, 2.0, 0.5);
        // Jeda 200ms (< minSilenceMs 500ms)
        fillRange(buffer, sampleRate, 2.2, 3.2, 0.5);

        const result = detectSpeechSegments(buffer, sampleRate, 5, {
            enabled: true,
            thresholdDb: -30,
            minSilenceMs: 500,
            paddingMs: 50,
        });

        expect(result.speechSegments).toHaveLength(1);
        expect(result.speechSegments[0].start).toBeCloseTo(0.95, 2);
        expect(result.speechSegments[0].end).toBeCloseTo(3.25, 2);
    });

    it('memperluas batas segmen sesuai paddingMs', () => {
        const buffer = new Float32Array(sampleRate * 4);
        fillRange(buffer, sampleRate, 1.5, 2.5, 0.5);

        const narrow = detectSpeechSegments(buffer, sampleRate, 4, {
            enabled: true,
            thresholdDb: -30,
            minSilenceMs: 400,
            paddingMs: 50,
        });
        const wide = detectSpeechSegments(buffer, sampleRate, 4, {
            enabled: true,
            thresholdDb: -30,
            minSilenceMs: 400,
            paddingMs: 250,
        });

        expect(wide.speechSegments[0].start).toBeLessThan(narrow.speechSegments[0].start);
        expect(wide.speechSegments[0].end).toBeGreaterThan(narrow.speechSegments[0].end);
    });
});

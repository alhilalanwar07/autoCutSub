import { describe, expect, it } from 'vitest';
import {
    AudioReadError,
    isFilePermissionOrReadError,
    readBlobToArrayBuffer,
} from '../../resources/ts/audio/silenceDetector';
import {
    calculateTimelineMetrics,
    clampTimelineZoom,
    pickRulerStepSeconds,
    timeToX,
    xToTime,
} from '../../resources/ts/audio/timelineRenderer';

describe('timelineRenderer & pembacaan blob aman', () => {
    it('meng-clamp zoom ke rentang 1..10', () => {
        expect(clampTimelineZoom(0.2)).toBe(1);
        expect(clampTimelineZoom(1)).toBe(1);
        expect(clampTimelineZoom(3.5)).toBe(3.5);
        expect(clampTimelineZoom(25)).toBe(10);
        expect(clampTimelineZoom(Number.NaN)).toBe(1);
    });

    it('menghitung metrik dan konversi timeToX / xToTime secara konsisten', () => {
        const metrics = calculateTimelineMetrics(120, 4, 800);
        expect(metrics.totalWidthPx).toBe(3200);
        expect(metrics.pixelsPerSecond).toBeCloseTo(3200 / 120, 5);

        expect(timeToX(0, metrics)).toBe(0);
        expect(timeToX(60, metrics)).toBeCloseTo(1600, 3);
        expect(timeToX(180, metrics)).toBe(3200);

        expect(xToTime(-20, metrics)).toBe(0);
        expect(xToTime(1600, metrics)).toBe(60);
        expect(xToTime(9999, metrics)).toBe(120);
    });

    it('memilih interval ruler yang tidak menumpuk di berbagai zoom', () => {
        expect(pickRulerStepSeconds(2)).toBe(60);
        expect(pickRulerStepSeconds(15)).toBe(5);
        expect(pickRulerStepSeconds(70)).toBe(1);
        expect(pickRulerStepSeconds(150)).toBe(0.5);
    });

    it('membaca Blob via readBlobToArrayBuffer termasuk fallback FileReader saat arrayBuffer gagal', async () => {
        const bytes = new Uint8Array([1, 2, 3, 4]);
        const normalBlob = new Blob([bytes]);
        const buf1 = await readBlobToArrayBuffer(normalBlob);
        expect(Array.from(new Uint8Array(buf1))).toEqual([1, 2, 3, 4]);

        // Simulasikan blob dengan arrayBuffer() gagal non-fatal -> fallback ke FileReader
        const fallbackBlob = new Blob([new Uint8Array([9, 8, 7])]);
        Object.defineProperty(fallbackBlob, 'arrayBuffer', {
            value: () => Promise.reject(new Error('arrayBuffer sementara gagal')),
        });
        const buf2 = await readBlobToArrayBuffer(fallbackBlob);
        expect(Array.from(new Uint8Array(buf2))).toEqual([9, 8, 7]);
    });

    it('mengidentifikasi DOMException NotReadableError atau SecurityError sebagai error izin/baca', () => {
        const domErr = new DOMException(
            'The requested file could not be read, typically due to permission problems that have occurred after a reference to a file was acquired.',
            'NotReadableError'
        );
        expect(isFilePermissionOrReadError(domErr)).toBe(true);
        expect(isFilePermissionOrReadError(new AudioReadError('gagal', 'permission'))).toBe(true);
        expect(isFilePermissionOrReadError(new Error('Invalid RIFF header'))).toBe(false);
    });
});

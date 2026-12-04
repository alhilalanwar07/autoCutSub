import { describe, expect, it } from 'vitest';
import {
    buildEffectiveSpeechSegments,
    computeDraggedSegmentTimes,
    shiftSegmentsTime,
    silenceRangeKey,
    snapTime,
} from '../../resources/ts/subtitles/timelineEditing';
import type { SilenceAnalysisResult, SubtitleSegment } from '../../resources/ts/types';

function makeSeg(sequence: number, start: number, end: number, text = 'Teks'): SubtitleSegment {
    return { sequence, start_seconds: start, end_seconds: end, text };
}

describe('timelineEditing utilities', () => {
    it('snapTime menempel ke target magnetik terdekat dalam threshold', () => {
        const snapped = snapTime(4.91, [2.0, 5.0, 8.2], 0.15);
        expect(snapped.value).toBe(5);
        expect(snapped.snappedTo).toBe(5);

        const unSnapped = snapTime(4.5, [2.0, 5.0, 8.2], 0.15);
        expect(unSnapped.value).toBe(4.5);
        expect(unSnapped.snappedTo).toBeNull();
    });

    it('computeDraggedSegmentTimes mendukung mode move dengan clamp dan magnetic snap', () => {
        // Clamp awal ke 0s tanpa memperpendek durasi cue (2s)
        const clampedStart = computeDraggedSegmentTimes({
            mode: 'move',
            initialStart: 1.0,
            initialEnd: 3.0,
            deltaSeconds: -2.5,
            duration: 20,
        });
        expect(clampedStart.start_seconds).toBe(0);
        expect(clampedStart.end_seconds).toBe(2);

        // Clamp akhir ke duration (20s) tanpa memperpendek durasi cue
        const clampedEnd = computeDraggedSegmentTimes({
            mode: 'move',
            initialStart: 17.5,
            initialEnd: 19.5,
            deltaSeconds: 3.0,
            duration: 20,
        });
        expect(clampedEnd.start_seconds).toBe(18);
        expect(clampedEnd.end_seconds).toBe(20);

        // Snap ke akhir segmen sebelumnya (5.0s)
        const snappedMove = computeDraggedSegmentTimes({
            mode: 'move',
            initialStart: 6.0,
            initialEnd: 8.0,
            deltaSeconds: -1.08,
            duration: 20,
            snapEnabled: true,
            snapThresholdSeconds: 0.15,
            snapTargets: [5.0, 12.0],
        });
        expect(snappedMove.start_seconds).toBe(5);
        expect(snappedMove.end_seconds).toBe(7);
        expect(snappedMove.snappedTo).toBe(5);
    });

    it('computeDraggedSegmentTimes mendukung trim resize-start dan resize-end dengan durasi minimum', () => {
        const trimStart = computeDraggedSegmentTimes({
            mode: 'resize-start',
            initialStart: 2.0,
            initialEnd: 4.0,
            deltaSeconds: 5.0,
            duration: 20,
            minSegmentDuration: 0.2,
        });
        expect(trimStart.start_seconds).toBe(3.8);
        expect(trimStart.end_seconds).toBe(4.0);

        const trimEndSnap = computeDraggedSegmentTimes({
            mode: 'resize-end',
            initialStart: 2.0,
            initialEnd: 4.0,
            deltaSeconds: 0.92,
            duration: 20,
            snapEnabled: true,
            snapThresholdSeconds: 0.15,
            snapTargets: [5.0],
        });
        expect(trimEndSnap.start_seconds).toBe(2.0);
        expect(trimEndSnap.end_seconds).toBe(5.0);
        expect(trimEndSnap.snappedTo).toBe(5.0);

        const trimEndClamp = computeDraggedSegmentTimes({
            mode: 'resize-end',
            initialStart: 18.0,
            initialEnd: 19.0,
            deltaSeconds: 5.0,
            duration: 20,
        });
        expect(trimEndClamp.end_seconds).toBe(20);
    });

    it('shiftSegmentsTime menggeser semua cue dan menjaga batas 0..maxDuration', () => {
        const input = [makeSeg(1, 0.4, 2.0, 'Satu'), makeSeg(2, 5.0, 7.5, 'Dua')];

        const shiftedForward = shiftSegmentsTime(input, 0.5, 10);
        expect(shiftedForward[0]).toMatchObject({ start_seconds: 0.9, end_seconds: 2.5 });
        expect(shiftedForward[1]).toMatchObject({ start_seconds: 5.5, end_seconds: 8.0 });

        const shiftedBackward = shiftSegmentsTime(input, -1.0, 10);
        expect(shiftedBackward[0]).toMatchObject({ start_seconds: 0, end_seconds: 1.0 });
        expect(shiftedBackward[1]).toMatchObject({ start_seconds: 4.0, end_seconds: 6.5 });
    });

    it('buildEffectiveSpeechSegments menggabungkan hening yang dipertahankan dan menghitung ulang statistik', () => {
        const base: SilenceAnalysisResult = {
            speechSegments: [
                { start: 0, end: 2.0 },
                { start: 3.5, end: 6.0 },
                { start: 8.0, end: 10.0 },
            ],
            silenceSegments: [
                { start: 2.0, end: 3.5 },
                { start: 6.0, end: 8.0 },
            ],
            originalDuration: 10,
            keptDuration: 6.5,
            removedDuration: 3.5,
            savedPercent: 35,
        };

        const noOverride = buildEffectiveSpeechSegments(base, []);
        expect(noOverride.speechSegments).toHaveLength(3);
        expect(noOverride.silenceSegments).toHaveLength(2);
        expect(noOverride.savedPercent).toBe(35);

        const keepFirstSilence = buildEffectiveSpeechSegments(base, [
            silenceRangeKey({ start: 2.0, end: 3.5 }),
        ]);
        expect(keepFirstSilence.speechSegments).toEqual([
            { start: 0, end: 6.0 },
            { start: 8.0, end: 10.0 },
        ]);
        expect(keepFirstSilence.silenceSegments).toEqual([{ start: 6.0, end: 8.0 }]);
        expect(keepFirstSilence.keptDuration).toBe(8);
        expect(keepFirstSilence.removedDuration).toBe(2);
        expect(keepFirstSilence.savedPercent).toBe(20);
    });
});

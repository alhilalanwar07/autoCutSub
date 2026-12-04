import { describe, expect, it } from 'vitest';
import {
    buildRazorRegions,
    collectCombinedExclusionRanges,
    computeEstimatedPacingSummary,
    computeKeepRangesFromExclusions,
    cutRangeKey,
    findLiveSkipTarget,
    normalizeCutRanges,
    remapKeyframesAfterCut,
    remapSegmentsAfterCut,
    scaleSegmentsForSpeed,
} from '../../resources/ts/subtitles/textCutMapper';
import type { CameraKeyframe, SubtitleSegment } from '../../resources/ts/types';

describe('textCutMapper — Text-Based Cut, Razor, Live Skip & Speed Pacing', () => {
    it('normalizeCutRanges dan computeKeepRangesFromExclusions menghitung komplemen rentang dengan rapi', () => {
        const normalized = normalizeCutRanges(
            [
                { start: -1, end: 2.5 },
                { start: 2.51, end: 5.0 },
                { start: 8.0, end: 12.0 },
                { start: 19.0, end: 25.0 },
            ],
            20
        );

        expect(normalized).toEqual([
            { start: 0, end: 5 },
            { start: 8, end: 12 },
            { start: 19, end: 20 },
        ]);

        const keep = computeKeepRangesFromExclusions(20, normalized);
        expect(keep).toEqual([
            { start: 5, end: 8 },
            { start: 12, end: 19 },
        ]);

        expect(computeKeepRangesFromExclusions(10, [{ start: 0, end: 10 }])).toEqual([]);
    });

    it('buildRazorRegions dan collectCombinedExclusionRanges menggabungkan cue dicoret + potongan Razor', () => {
        const regions = buildRazorRegions(20, [14, 4, 4.04, 0.02, 19.95]);
        expect(regions).toEqual([
            { start: 0, end: 4 },
            { start: 4, end: 14 },
            { start: 14, end: 20 },
        ]);

        const segments: SubtitleSegment[] = [
            { sequence: 1, start_seconds: 1, end_seconds: 3, text: 'Pembuka dicoret' },
            { sequence: 2, start_seconds: 6, end_seconds: 9, text: 'Inti dipertahankan' },
            { sequence: 3, start_seconds: 15, end_seconds: 18, text: 'Outro' },
        ];

        const exclusions = collectCombinedExclusionRanges({
            totalDuration: 20,
            segments,
            excludedSegmentIndices: [0],
            razorRegions: regions,
            excludedRazorKeys: [cutRangeKey({ start: 14, end: 20 })],
        });

        expect(exclusions).toEqual([
            { start: 1, end: 3 },
            { start: 14, end: 20 },
        ]);
    });

    it('findLiveSkipTarget melompati bagian tercoret saat playback dan berhenti aman di akhir', () => {
        const exclusions = [
            { start: 4.0, end: 7.5 },
            { start: 18.0, end: 20.0 },
        ];

        expect(findLiveSkipTarget(2.0, exclusions, 20)).toBeNull();
        expect(findLiveSkipTarget(4.1, exclusions, 20)).toBe(7.52);
        expect(findLiveSkipTarget(18.5, exclusions, 20)).toBe(20);
    });

    it('scaleSegmentsForSpeed dan remapSegmentsAfterCut memetakan cue & word timing karaoke secara presisi', () => {
        const segments: SubtitleSegment[] = [
            {
                sequence: 1,
                start_seconds: 0.5,
                end_seconds: 2.5,
                text: 'Intro salah bicara',
                words: [
                    { word: 'Intro', start: 0.5, end: 1.0 },
                    { word: 'salah', start: 1.0, end: 1.7 },
                    { word: 'bicara', start: 1.7, end: 2.5 },
                ],
            },
            {
                sequence: 2,
                start_seconds: 5.0,
                end_seconds: 8.0,
                text: 'Bagian penting sekali',
                words: [
                    { word: 'Bagian', start: 5.0, end: 6.0 },
                    { word: 'penting', start: 6.0, end: 7.0 },
                    { word: 'sekali', start: 7.0, end: 8.0 },
                ],
            },
            {
                sequence: 3,
                start_seconds: 11.0,
                end_seconds: 14.0,
                text: 'Contoh lanjutan',
                words: [
                    { word: 'Contoh', start: 11.0, end: 12.2 },
                    { word: 'lanjutan', start: 12.2, end: 14.0 },
                ],
            },
        ];

        const identity = scaleSegmentsForSpeed(segments, 1.0);
        expect(identity[0].end_seconds).toBe(2.5);

        const sped = scaleSegmentsForSpeed([segments[1]], 1.25);
        expect(sped[0].start_seconds).toBe(4);
        expect(sped[0].end_seconds).toBe(6.4);
        expect(sped[0].words?.[1]).toEqual({ word: 'penting', start: 4.8, end: 5.6 });

        // Buang [0.5, 2.5] & [9.0, 11.5] -> Pertahankan [0, 0.5], [2.5, 9.0], [11.5, 15.0]
        const keep = computeKeepRangesFromExclusions(15, [
            { start: 0.5, end: 2.5 },
            { start: 9.0, end: 11.5 },
        ]);
        const remapped = remapSegmentsAfterCut(segments, keep, 1.0);

        // Segmen #1 habis terpotong; Segmen #2 [5..8] di keep[1] ([2.5..9.0], offset 0.5) -> 0.5 + 2.5 = 3.0 .. 6.0
        // Segmen #3 [11..14] terpotong [11..11.5], sisa [11.5..14] di keep[2] (offset 7.0) -> 7.0 .. 9.5
        expect(remapped).toHaveLength(2);
        expect(remapped[0]).toMatchObject({
            sequence: 1,
            start_seconds: 3.0,
            end_seconds: 6.0,
            text: 'Bagian penting sekali',
        });
        expect(remapped[0].words).toEqual([
            { word: 'Bagian', start: 3.0, end: 4.0 },
            { word: 'penting', start: 4.0, end: 5.0 },
            { word: 'sekali', start: 5.0, end: 6.0 },
        ]);
        expect(remapped[1]).toMatchObject({
            sequence: 2,
            start_seconds: 7.0,
            end_seconds: 9.5,
            text: 'Contoh lanjutan',
        });
        expect(remapped[1].words).toEqual([
            { word: 'Contoh', start: 7.0, end: 7.7 },
            { word: 'lanjutan', start: 7.7, end: 9.5 },
        ]);

        // Gabungkan potong teks + speed 1.25x -> 3.0 / 1.25 = 2.4, 6.0 / 1.25 = 4.8
        const remappedSped = remapSegmentsAfterCut(segments, keep, 1.25);
        expect(remappedSped[0].start_seconds).toBe(2.4);
        expect(remappedSped[0].end_seconds).toBe(4.8);
    });

    it('remapKeyframesAfterCut memetakan keyframe kamera dan computeEstimatedPacingSummary menilai kesiapan Shorts', () => {
        const keyframes: CameraKeyframe[] = [
            { time: 6.0, cropX: 0.15, cropY: 0.5, zoom: 1.0 },
            { time: 13.0, cropX: 0.85, cropY: 0.5, zoom: 1.2 },
        ];
        const keep = [
            { start: 0, end: 4 },
            { start: 8, end: 15 },
        ];
        expect(remapKeyframesAfterCut(keyframes, keep)).toEqual([
            { time: 4, cropX: 0.15, cropY: 0.5, zoom: 1.0 },
            { time: 9, cropX: 0.85, cropY: 0.5, zoom: 1.2 },
        ]);

        const shorts = computeEstimatedPacingSummary(80, [{ start: 10, end: 25 }], 1.15);
        // kept = 65, final = 65 / 1.15 = 56.52s -> Shorts!
        expect(shorts.keptDurationSeconds).toBe(65);
        expect(shorts.finalDurationSeconds).toBeCloseTo(56.522, 2);
        expect(shorts.shortsBadge).toBe('shorts');
        expect(shorts.shortsLabel).toContain('Shorts');

        const reels = computeEstimatedPacingSummary(80, [], 1.0);
        expect(reels.shortsBadge).toBe('reels');

        const longVid = computeEstimatedPacingSummary(120, [], 1.0);
        expect(longVid.shortsBadge).toBe('long');
    });
});

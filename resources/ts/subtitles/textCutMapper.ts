import { normalizeCameraKeyframes } from '../reframe/reframeMath';
import type { CameraKeyframe, SubtitleSegment, SubtitleWord, TimeRange } from '../types';
import { remapSegmentWords } from './smartRebreak';

export type PacingShortsBadge = 'empty' | 'shorts' | 'reels' | 'long';

export interface PacingSummary {
    baseDurationSeconds: number;
    removedDurationSeconds: number;
    keptDurationSeconds: number;
    finalDurationSeconds: number;
    shortsBadge: PacingShortsBadge;
    shortsLabel: string;
}

interface MappedKeepRange extends TimeRange {
    outOffset: number;
}

const MERGE_GAP_EPSILON = 0.02;

export function roundTime(seconds: number): number {
    if (!Number.isFinite(seconds)) {
        return 0;
    }
    return Math.round(Math.max(0, seconds) * 1000) / 1000;
}

export function cutRangeKey(range: TimeRange): string {
    return `${range.start.toFixed(3)}-${range.end.toFixed(3)}`;
}

/**
 * Menormalkan, memotong ke batas [0, totalDuration], mengurutkan, dan menggabungkan interval buang yang berimpitan.
 */
export function normalizeCutRanges(ranges: TimeRange[], totalDuration: number): TimeRange[] {
    const safeTotal = roundTime(Math.max(0, Number.isFinite(totalDuration) ? totalDuration : 0));
    if (safeTotal <= 0 || !Array.isArray(ranges) || ranges.length === 0) {
        return [];
    }

    const clamped = ranges
        .map((r) => {
            const start = roundTime(Math.min(safeTotal, Math.max(0, Number(r.start) || 0)));
            const end = roundTime(Math.min(safeTotal, Math.max(0, Number(r.end) || 0)));
            return { start, end };
        })
        .filter((r) => r.end - r.start >= 0.02)
        .sort((a, b) => a.start - b.start || a.end - b.end);

    if (clamped.length === 0) {
        return [];
    }

    const merged: TimeRange[] = [{ ...clamped[0] }];
    for (let i = 1; i < clamped.length; i++) {
        const current = clamped[i];
        const last = merged[merged.length - 1];
        if (current.start <= last.end + MERGE_GAP_EPSILON) {
            last.end = Math.max(last.end, current.end);
        } else {
            merged.push({ ...current });
        }
    }

    return merged;
}

/**
 * Mengubah daftar titik potong Razor timeline menjadi segmen-segmen wilayah yang dapat ditandai "Buang/Pulihkan".
 */
export function buildRazorRegions(totalDuration: number, cutPoints: number[]): TimeRange[] {
    const safeTotal = roundTime(Math.max(0, Number.isFinite(totalDuration) ? totalDuration : 0));
    if (safeTotal <= 0.2 || !Array.isArray(cutPoints) || cutPoints.length === 0) {
        return [];
    }

    const sortedValid = cutPoints
        .filter((pt) => Number.isFinite(pt) && pt > 0.1 && pt < safeTotal - 0.1)
        .map((pt) => roundTime(pt))
        .sort((a, b) => a - b);

    const validPoints: number[] = [];
    for (const pt of sortedValid) {
        if (validPoints.length === 0 || pt - validPoints[validPoints.length - 1] >= 0.1) {
            validPoints.push(pt);
        }
    }

    if (validPoints.length === 0) {
        return [];
    }

    const boundaries = [0, ...validPoints, safeTotal];
    const regions: TimeRange[] = [];
    for (let i = 0; i < boundaries.length - 1; i++) {
        const start = roundTime(boundaries[i]);
        const end = roundTime(boundaries[i + 1]);
        if (end - start >= 0.05) {
            regions.push({ start, end });
        }
    }

    return regions;
}

/**
 * Menggabungkan rentang segmen teks yang dicoret, potongan Razor yang ditandai buang, dan opsi hening tambahan.
 */
export function collectCombinedExclusionRanges(params: {
    totalDuration: number;
    segments: SubtitleSegment[];
    excludedSegmentIndices: Iterable<number>;
    razorRegions: TimeRange[];
    excludedRazorKeys: Iterable<string>;
    extraSilenceRanges?: TimeRange[];
}): TimeRange[] {
    const raw: TimeRange[] = [];

    for (const idx of params.excludedSegmentIndices) {
        const seg = params.segments[idx];
        if (!seg) {
            continue;
        }
        const start = Number(seg.start_seconds);
        const end = Number(seg.end_seconds);
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
            raw.push({ start, end });
        }
    }

    const razorKeySet = new Set(params.excludedRazorKeys);
    if (razorKeySet.size > 0 && Array.isArray(params.razorRegions)) {
        for (const region of params.razorRegions) {
            if (razorKeySet.has(cutRangeKey(region))) {
                raw.push({ start: region.start, end: region.end });
            }
        }
    }

    if (Array.isArray(params.extraSilenceRanges)) {
        for (const range of params.extraSilenceRanges) {
            raw.push({ start: range.start, end: range.end });
        }
    }

    return normalizeCutRanges(raw, params.totalDuration);
}

/**
 * Menghitung daftar rentang video yang dipertahankan (komplemen dari excludedRanges) dalam [0, totalDuration].
 */
export function computeKeepRangesFromExclusions(
    totalDuration: number,
    excludedRanges: TimeRange[],
    minKeepDuration = 0.05
): TimeRange[] {
    const safeTotal = roundTime(Math.max(0, Number.isFinite(totalDuration) ? totalDuration : 0));
    if (safeTotal <= 0) {
        return [];
    }

    const exclusions = normalizeCutRanges(excludedRanges, safeTotal);
    if (exclusions.length === 0) {
        return safeTotal >= minKeepDuration ? [{ start: 0, end: safeTotal }] : [];
    }

    const keep: TimeRange[] = [];
    let cursor = 0;

    for (const cut of exclusions) {
        if (cut.start - cursor >= minKeepDuration) {
            keep.push({ start: roundTime(cursor), end: roundTime(cut.start) });
        }
        cursor = Math.max(cursor, cut.end);
    }

    if (safeTotal - cursor >= minKeepDuration) {
        keep.push({ start: roundTime(cursor), end: roundTime(safeTotal) });
    }

    return keep;
}

/**
 * Menentukan target waktu lompatan Live Skip saat playhead memasuki bagian teks/Razor yang dicoret.
 */
export function findLiveSkipTarget(
    currentTime: number,
    excludedRanges: TimeRange[],
    totalDuration: number
): number | null {
    if (!Number.isFinite(currentTime) || totalDuration <= 0 || excludedRanges.length === 0) {
        return null;
    }

    for (const cut of excludedRanges) {
        if (currentTime >= cut.start - 0.02 && currentTime < cut.end - 0.03) {
            if (cut.end >= totalDuration - 0.05) {
                return roundTime(totalDuration);
            }
            return roundTime(Math.min(totalDuration, cut.end + 0.02));
        }
    }

    return null;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function scaleWords(
    words: SubtitleWord[],
    speedMultiplier: number,
    segStart: number,
    segEnd: number
): SubtitleWord[] {
    let prevCursor = segStart;
    return words.map((w) => {
        const rawStart = (Number(w.start) || 0) / speedMultiplier;
        const rawEnd = (Number(w.end) || 0) / speedMultiplier;
        const start = roundTime(clamp(rawStart, prevCursor, Math.max(prevCursor, segEnd - 0.02)));
        const end = roundTime(clamp(Math.max(start + 0.02, rawEnd), start + 0.02, segEnd));
        prevCursor = Math.min(end, segEnd);
        return {
            word: w.word,
            start,
            end,
        };
    });
}

/**
 * Menskalakan seluruh timestamp cue dan word-level karaoke saat video dipercepat/diperlambat.
 */
export function scaleSegmentsForSpeed(
    segments: SubtitleSegment[],
    speedMultiplier: number
): SubtitleSegment[] {
    const safeSpeed = clamp(Number.isFinite(speedMultiplier) ? speedMultiplier : 1.0, 0.5, 2.0);
    if (Math.abs(safeSpeed - 1.0) < 0.01) {
        return segments.map((seg, i) => ({
            ...seg,
            sequence: i + 1,
            words: Array.isArray(seg.words) ? seg.words.map((w) => ({ ...w })) : undefined,
        }));
    }

    return segments.map((seg, i) => {
        const newStart = roundTime((Number(seg.start_seconds) || 0) / safeSpeed);
        const newEnd = roundTime(Math.max(newStart + 0.05, (Number(seg.end_seconds) || 0) / safeSpeed));
        const words =
            Array.isArray(seg.words) && seg.words.length > 0
                ? scaleWords(seg.words, safeSpeed, newStart, newEnd)
                : undefined;

        return {
            ...seg,
            sequence: i + 1,
            start_seconds: newStart,
            end_seconds: newEnd,
            words,
        };
    });
}

function buildMappedKeepRanges(keepRanges: TimeRange[]): MappedKeepRange[] {
    let outOffset = 0;
    return keepRanges.map((kr) => {
        const mapped: MappedKeepRange = {
            start: kr.start,
            end: kr.end,
            outOffset,
        };
        outOffset += Math.max(0, kr.end - kr.start);
        return mapped;
    });
}

/**
 * Meremap timestamp segmen dan word-level karaoke sesuai rentang video yang dipertahankan + faktor kecepatan.
 */
export function remapSegmentsAfterCut(
    segments: SubtitleSegment[],
    keepRanges: TimeRange[],
    speedMultiplier = 1.0
): SubtitleSegment[] {
    if (
        !Array.isArray(segments) ||
        segments.length === 0 ||
        !Array.isArray(keepRanges) ||
        keepRanges.length === 0
    ) {
        return [];
    }

    const mappedKeeps = buildMappedKeepRanges(keepRanges);
    const remapped: SubtitleSegment[] = [];

    for (const seg of segments) {
        const segStart = Number(seg.start_seconds) || 0;
        const segEnd = Number(seg.end_seconds) || 0;
        if (segEnd <= segStart) {
            continue;
        }

        const overlaps: Array<{ kr: MappedKeepRange; ovStart: number; ovEnd: number }> = [];
        for (const kr of mappedKeeps) {
            const ovStart = Math.max(segStart, kr.start);
            const ovEnd = Math.min(segEnd, kr.end);
            if (ovEnd - ovStart >= 0.05) {
                overlaps.push({ kr, ovStart, ovEnd });
            }
        }

        if (overlaps.length === 0) {
            continue;
        }

        const first = overlaps[0];
        const last = overlaps[overlaps.length - 1];
        const newStart = roundTime(first.kr.outOffset + (first.ovStart - first.kr.start));
        const newEnd = roundTime(Math.max(newStart + 0.05, last.kr.outOffset + (last.ovEnd - last.kr.start)));

        let remappedWords: SubtitleWord[] | undefined;
        if (Array.isArray(seg.words) && seg.words.length > 0) {
            const keptWords: SubtitleWord[] = [];
            let prevCursor = newStart;

            for (const w of seg.words) {
                let firstWordOverlap: { kr: MappedKeepRange; ovStart: number; ovEnd: number } | null = null;
                let lastWordOverlap: { kr: MappedKeepRange; ovStart: number; ovEnd: number } | null = null;

                for (const kr of mappedKeeps) {
                    const ovStart = Math.max(w.start, kr.start);
                    const ovEnd = Math.min(w.end, kr.end);
                    if (ovEnd - ovStart >= 0.01) {
                        if (!firstWordOverlap) {
                            firstWordOverlap = { kr, ovStart, ovEnd };
                        }
                        lastWordOverlap = { kr, ovStart, ovEnd };
                    }
                }

                if (!firstWordOverlap || !lastWordOverlap) {
                    continue;
                }

                const mappedStart = roundTime(
                    clamp(
                        firstWordOverlap.kr.outOffset +
                            (firstWordOverlap.ovStart - firstWordOverlap.kr.start),
                        prevCursor,
                        Math.max(prevCursor, newEnd - 0.02)
                    )
                );
                const mappedEnd = roundTime(
                    clamp(
                        Math.max(
                            mappedStart + 0.02,
                            lastWordOverlap.kr.outOffset + (lastWordOverlap.ovEnd - lastWordOverlap.kr.start)
                        ),
                        mappedStart + 0.02,
                        newEnd
                    )
                );
                prevCursor = Math.min(mappedEnd, newEnd);
                keptWords.push({
                    word: w.word,
                    start: mappedStart,
                    end: mappedEnd,
                });
            }

            if (keptWords.length > 0) {
                remappedWords = keptWords;
            } else {
                remappedWords = remapSegmentWords(seg.words, segStart, segEnd, newStart, newEnd);
            }
        }

        remapped.push({
            sequence: remapped.length + 1,
            start_seconds: newStart,
            end_seconds: newEnd,
            text: seg.text,
            words: remappedWords,
        });
    }

    return scaleSegmentsForSpeed(remapped, speedMultiplier);
}

/**
 * Meremap timestamp Camera Keyframes (Tahap 2) mengikuti rentang video yang dipertahankan.
 */
export function remapKeyframesAfterCut(
    keyframes: CameraKeyframe[],
    keepRanges: TimeRange[]
): CameraKeyframe[] {
    if (
        !Array.isArray(keyframes) ||
        keyframes.length === 0 ||
        !Array.isArray(keepRanges) ||
        keepRanges.length === 0
    ) {
        return [];
    }

    const mappedKeeps = buildMappedKeepRanges(keepRanges);
    const totalOutEnd = mappedKeeps[mappedKeeps.length - 1].end;
    const remapped: CameraKeyframe[] = [];

    for (const kf of keyframes) {
        const t = Number(kf.time) || 0;
        if (t > totalOutEnd + 0.02) {
            continue;
        }

        let mappedTime: number | null = null;
        for (const kr of mappedKeeps) {
            if (t >= kr.start && t <= kr.end) {
                mappedTime = roundTime(kr.outOffset + (t - kr.start));
                break;
            }
            if (t < kr.start) {
                mappedTime = roundTime(kr.outOffset);
                break;
            }
        }

        if (mappedTime !== null) {
            remapped.push({
                ...kf,
                time: mappedTime,
            });
        }
    }

    return normalizeCameraKeyframes(remapped);
}

/**
 * Menghitung estimasi durasi akhir & status kesiapan durasi Shorts/Reels setelah potong teks/Razor dan speed pacing.
 */
export function computeEstimatedPacingSummary(
    baseDuration: number,
    excludedRanges: TimeRange[],
    speed: number
): PacingSummary {
    const safeBase = Math.max(0, Number.isFinite(baseDuration) ? baseDuration : 0);
    const safeSpeed = clamp(Number.isFinite(speed) ? speed : 1.0, 0.5, 2.0);
    const normalized = normalizeCutRanges(excludedRanges, safeBase);
    const removed = normalized.reduce((acc, r) => acc + Math.max(0, r.end - r.start), 0);
    const kept = Math.max(0, safeBase - removed);
    const finalDur = kept / safeSpeed;

    let shortsBadge: PacingShortsBadge = 'empty';
    let shortsLabel = 'Belum ada video';

    if (finalDur > 0) {
        if (finalDur <= 60.05) {
            shortsBadge = 'shorts';
            shortsLabel = '✓ Shorts (< 60s)';
        } else if (finalDur <= 90.05) {
            shortsBadge = 'reels';
            shortsLabel = 'Reels / TikTok (≤ 90s)';
        } else {
            shortsBadge = 'long';
            shortsLabel = '> 90s · Potong / Percepat';
        }
    }

    return {
        baseDurationSeconds: roundTime(safeBase),
        removedDurationSeconds: roundTime(removed),
        keptDurationSeconds: roundTime(kept),
        finalDurationSeconds: roundTime(finalDur),
        shortsBadge,
        shortsLabel,
    };
}

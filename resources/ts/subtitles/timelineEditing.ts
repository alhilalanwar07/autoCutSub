import type { SilenceAnalysisResult, SubtitleSegment, TimeRange } from '../types';
import { remapSegmentWords } from './smartRebreak';

export type CueDragMode = 'move' | 'resize-start' | 'resize-end';

export interface CueDragConstraints {
    mode: CueDragMode;
    initialStart: number;
    initialEnd: number;
    deltaSeconds: number;
    duration: number;
    minSegmentDuration?: number;
    snapEnabled?: boolean;
    snapThresholdSeconds?: number;
    snapTargets?: number[];
}

export interface DraggedSegmentResult {
    start_seconds: number;
    end_seconds: number;
    snappedTo: number | null;
}

const DEFAULT_MIN_SEGMENT_DURATION = 0.2;
const DEFAULT_SNAP_THRESHOLD_SECONDS = 0.15;
const MERGE_EPSILON_SECONDS = 0.005;

function roundTime(seconds: number): number {
    if (!Number.isFinite(seconds)) {
        return 0;
    }
    return Math.round(seconds * 1000) / 1000;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/**
 * Mencari target magnetik terdekat dalam ambang batas waktu.
 */
export function snapTime(
    candidateSeconds: number,
    targets: number[],
    thresholdSeconds: number = DEFAULT_SNAP_THRESHOLD_SECONDS
): { value: number; snappedTo: number | null } {
    const safeCandidate = roundTime(candidateSeconds);
    if (thresholdSeconds <= 0 || targets.length === 0) {
        return { value: safeCandidate, snappedTo: null };
    }

    let bestTarget: number | null = null;
    let bestDistance = thresholdSeconds + Number.EPSILON;

    for (const target of targets) {
        if (!Number.isFinite(target)) {
            continue;
        }
        const distance = Math.abs(safeCandidate - target);
        if (distance < bestDistance) {
            bestDistance = distance;
            bestTarget = roundTime(target);
        }
    }

    if (bestTarget !== null) {
        return { value: bestTarget, snappedTo: bestTarget };
    }

    return { value: safeCandidate, snappedTo: null };
}

/**
 * Menghitung posisi start/end baru saat cue di-drag atau di-trim pada Track T1.
 */
export function computeDraggedSegmentTimes(constraints: CueDragConstraints): DraggedSegmentResult {
    const minDur = Math.max(0.05, constraints.minSegmentDuration ?? DEFAULT_MIN_SEGMENT_DURATION);
    const hasDuration = Number.isFinite(constraints.duration) && constraints.duration > 0;
    const upperBound = hasDuration ? Math.max(minDur, constraints.duration) : Number.MAX_SAFE_INTEGER;

    const initialStart = Math.max(0, constraints.initialStart);
    const initialEnd = Math.max(initialStart + 0.05, constraints.initialEnd);
    const snapEnabled = Boolean(constraints.snapEnabled);
    const threshold = constraints.snapThresholdSeconds ?? DEFAULT_SNAP_THRESHOLD_SECONDS;
    const targets = constraints.snapTargets ?? [];

    if (constraints.mode === 'move') {
        const segLen = Math.min(upperBound, Math.max(minDur, initialEnd - initialStart));
        const maxStart = Math.max(0, upperBound - segLen);
        let nextStart = clamp(initialStart + constraints.deltaSeconds, 0, maxStart);
        let nextEnd = nextStart + segLen;
        let snappedTo: number | null = null;

        if (snapEnabled && targets.length > 0) {
            const validStartTargets = targets.filter((t) => t >= 0 && t <= maxStart);
            const validEndTargets = targets.filter((t) => t >= segLen && t <= upperBound);

            const startSnap = snapTime(nextStart, validStartTargets, threshold);
            const endSnap = snapTime(nextEnd, validEndTargets, threshold);

            const startDist =
                startSnap.snappedTo !== null ? Math.abs(nextStart - startSnap.snappedTo) : Infinity;
            const endDist = endSnap.snappedTo !== null ? Math.abs(nextEnd - endSnap.snappedTo) : Infinity;

            if (startDist <= endDist && startSnap.snappedTo !== null) {
                nextStart = startSnap.value;
                nextEnd = nextStart + segLen;
                snappedTo = startSnap.snappedTo;
            } else if (endSnap.snappedTo !== null) {
                nextEnd = endSnap.value;
                nextStart = Math.max(0, nextEnd - segLen);
                snappedTo = endSnap.snappedTo;
            }
        }

        return {
            start_seconds: roundTime(nextStart),
            end_seconds: roundTime(nextEnd),
            snappedTo,
        };
    }

    if (constraints.mode === 'resize-start') {
        const maxStart = Math.max(0, initialEnd - minDur);
        let nextStart = clamp(initialStart + constraints.deltaSeconds, 0, maxStart);
        let snappedTo: number | null = null;

        if (snapEnabled && targets.length > 0) {
            const validTargets = targets.filter((t) => t >= 0 && t <= maxStart);
            const snapResult = snapTime(nextStart, validTargets, threshold);
            if (snapResult.snappedTo !== null) {
                nextStart = snapResult.value;
                snappedTo = snapResult.snappedTo;
            }
        }

        return {
            start_seconds: roundTime(nextStart),
            end_seconds: roundTime(Math.min(upperBound, initialEnd)),
            snappedTo,
        };
    }

    const minEnd = Math.min(upperBound, initialStart + minDur);
    let nextEnd = clamp(initialEnd + constraints.deltaSeconds, minEnd, upperBound);
    let snappedTo: number | null = null;

    if (snapEnabled && targets.length > 0) {
        const validTargets = targets.filter((t) => t >= minEnd && t <= upperBound);
        const snapResult = snapTime(nextEnd, validTargets, threshold);
        if (snapResult.snappedTo !== null) {
            nextEnd = snapResult.value;
            snappedTo = snapResult.snappedTo;
        }
    }

    return {
        start_seconds: roundTime(initialStart),
        end_seconds: roundTime(nextEnd),
        snappedTo,
    };
}

/**
 * Menggeser seluruh segmen subtitle sekaligus sebesar offset tertentu (detik).
 */
export function shiftSegmentsTime(
    segments: SubtitleSegment[],
    offsetSeconds: number,
    maxDuration?: number
): SubtitleSegment[] {
    const safeOffset = Number.isFinite(offsetSeconds) ? offsetSeconds : 0;
    const hasLimit = typeof maxDuration === 'number' && Number.isFinite(maxDuration) && maxDuration > 0;
    const minSegDur = 0.05;

    return segments.map((seg) => {
        const origDur = Math.max(minSegDur, seg.end_seconds - seg.start_seconds);
        let nextStart = seg.start_seconds + safeOffset;
        let nextEnd = nextStart + origDur;

        if (nextStart < 0) {
            nextStart = 0;
            nextEnd = Math.max(minSegDur, seg.end_seconds + safeOffset);
        }

        if (hasLimit && maxDuration !== undefined) {
            if (nextEnd > maxDuration) {
                nextEnd = maxDuration;
                nextStart = Math.max(0, Math.min(nextStart, nextEnd - minSegDur));
            }
        }

        const finalStart = roundTime(nextStart);
        const finalEnd = roundTime(Math.max(finalStart + minSegDur, nextEnd));

        return {
            ...seg,
            start_seconds: finalStart,
            end_seconds: finalEnd,
            words: remapSegmentWords(seg.words, seg.start_seconds, seg.end_seconds, finalStart, finalEnd),
        };
    });
}

/**
 * Menghasilkan key deterministik untuk satu rentang hening Auto Cut.
 */
export function silenceRangeKey(range: TimeRange): string {
    return `${range.start.toFixed(3)}-${range.end.toFixed(3)}`;
}

/**
 * Menggabungkan region hening yang dipertahankan kembali ke speechSegments
 * dan menghitung ulang statistik Auto Cut efektif.
 */
export function buildEffectiveSpeechSegments(
    baseAnalysis: SilenceAnalysisResult,
    keptSilenceKeys: Iterable<string>
): SilenceAnalysisResult {
    const keptSet = new Set(keptSilenceKeys);
    const keptSilences: TimeRange[] = [];
    const activeSilences: TimeRange[] = [];

    for (const silence of baseAnalysis.silenceSegments) {
        if (keptSet.has(silenceRangeKey(silence))) {
            keptSilences.push({ start: silence.start, end: silence.end });
        } else {
            activeSilences.push({ start: silence.start, end: silence.end });
        }
    }

    const combinedSpeech: TimeRange[] = [
        ...baseAnalysis.speechSegments.map((s) => ({ start: s.start, end: s.end })),
        ...keptSilences,
    ].sort((a, b) => a.start - b.start);

    const mergedSpeech: TimeRange[] = [];
    for (const item of combinedSpeech) {
        const last = mergedSpeech[mergedSpeech.length - 1];
        if (last && item.start <= last.end + MERGE_EPSILON_SECONDS) {
            last.end = Math.max(last.end, item.end);
        } else {
            mergedSpeech.push({ start: item.start, end: item.end });
        }
    }

    const originalDuration = Math.max(0, baseAnalysis.originalDuration);
    const rawKeptDuration = mergedSpeech.reduce((total, seg) => total + Math.max(0, seg.end - seg.start), 0);
    const keptDuration = roundTime(
        originalDuration > 0 ? Math.min(originalDuration, rawKeptDuration) : rawKeptDuration
    );
    const removedDuration = roundTime(Math.max(0, originalDuration - keptDuration));
    const savedPercent =
        originalDuration > 0 ? Math.round((removedDuration / originalDuration) * 1000) / 10 : 0;

    return {
        speechSegments: mergedSpeech,
        silenceSegments: activeSilences,
        originalDuration: roundTime(originalDuration),
        keptDuration,
        removedDuration,
        savedPercent,
    };
}

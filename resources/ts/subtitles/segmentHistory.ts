import type { SegmentValidationIssue, SubtitleSegment } from '../types';

export function cloneSegments(segments: SubtitleSegment[]): SubtitleSegment[] {
    return segments.map((seg, idx) => ({
        ...seg,
        sequence: idx + 1,
        words: Array.isArray(seg.words) ? seg.words.map((w) => ({ ...w })) : undefined,
    }));
}

export function validateSegment(
    segment: SubtitleSegment,
    nextSegment?: SubtitleSegment
): SegmentValidationIssue | null {
    const start = Number(segment.start_seconds);
    const end = Number(segment.end_seconds);

    if (!Number.isFinite(start) || start < 0) {
        return {
            severity: 'error',
            message: 'Waktu mulai tidak boleh negatif.',
        };
    }

    if (!Number.isFinite(end) || end <= start) {
        return {
            severity: 'error',
            message: 'Waktu selesai harus lebih besar dari waktu mulai.',
        };
    }

    if (segment.text.trim() === '') {
        return {
            severity: 'error',
            message: 'Teks subtitle tidak boleh kosong.',
        };
    }

    if (nextSegment) {
        const nextStart = Number(nextSegment.start_seconds);
        if (Number.isFinite(nextStart) && end > nextStart + 0.001) {
            return {
                severity: 'warning',
                message: 'Waktu selesai tumpang tindih dengan segmen berikutnya.',
            };
        }
    }

    return null;
}

export class SegmentHistory {
    private readonly maxSteps: number;
    private undoStack: SubtitleSegment[][] = [];
    private redoStack: SubtitleSegment[][] = [];

    constructor(maxSteps = 30) {
        this.maxSteps = Math.max(1, maxSteps);
    }

    push(snapshot: SubtitleSegment[]): void {
        this.undoStack.push(cloneSegments(snapshot));
        if (this.undoStack.length > this.maxSteps) {
            this.undoStack.shift();
        }
        this.redoStack = [];
    }

    undo(current: SubtitleSegment[]): SubtitleSegment[] | null {
        const prev = this.undoStack.pop();
        if (!prev) {
            return null;
        }
        this.redoStack.push(cloneSegments(current));
        if (this.redoStack.length > this.maxSteps) {
            this.redoStack.shift();
        }
        return cloneSegments(prev);
    }

    redo(current: SubtitleSegment[]): SubtitleSegment[] | null {
        const next = this.redoStack.pop();
        if (!next) {
            return null;
        }
        this.undoStack.push(cloneSegments(current));
        if (this.undoStack.length > this.maxSteps) {
            this.undoStack.shift();
        }
        return cloneSegments(next);
    }

    get canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    get canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    clear(): void {
        this.undoStack = [];
        this.redoStack = [];
    }
}

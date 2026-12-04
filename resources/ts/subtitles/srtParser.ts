import type { SubtitleSegment } from '../types';

const TIMESTAMP_LINE_REGEX =
    /^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})(?:\s+.*)?$/;

function roundTime(seconds: number): number {
    return Number(Math.max(0, seconds).toFixed(3));
}

function escapeRegExp(literal: string): string {
    return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function resequenceSegments(segments: SubtitleSegment[]): SubtitleSegment[] {
    return segments.map((seg, idx) => ({
        ...seg,
        sequence: idx + 1,
    }));
}

export function parseSrtTimestamp(raw: string): number | null {
    const cleaned = raw.trim().replace('.', ',');
    const match = /^(\d{1,2}):([0-5]?\d):([0-5]?\d),(\d{1,3})$/.exec(cleaned);
    if (!match) {
        return null;
    }

    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    const millis = Number(match[4].padEnd(3, '0'));

    if (
        !Number.isFinite(hours) ||
        !Number.isFinite(minutes) ||
        !Number.isFinite(seconds) ||
        !Number.isFinite(millis)
    ) {
        return null;
    }

    return roundTime(hours * 3600 + minutes * 60 + seconds + millis / 1000);
}

export function parseSrt(content: string): SubtitleSegment[] {
    const normalized = content
        .replace(/^\uFEFF/, '')
        .replace(/\r\n|\r/g, '\n')
        .trim();
    if (!normalized) {
        return [];
    }

    const blocks = normalized.split(/\n{2,}/);
    const segments: SubtitleSegment[] = [];

    for (const block of blocks) {
        const lines = block
            .split('\n')
            .map((line) => line.trimEnd())
            .filter((line) => line !== '');

        if (lines.length === 0) {
            continue;
        }

        const tsLineIdx = lines.findIndex((line) => TIMESTAMP_LINE_REGEX.test(line.trim()));
        if (tsLineIdx === -1) {
            continue;
        }

        const match = TIMESTAMP_LINE_REGEX.exec(lines[tsLineIdx].trim());
        if (!match) {
            continue;
        }

        const start = parseSrtTimestamp(match[1]);
        const end = parseSrtTimestamp(match[2]);
        if (start === null || end === null) {
            continue;
        }

        const text = lines
            .slice(tsLineIdx + 1)
            .join('\n')
            .trim();
        if (!text) {
            continue;
        }

        const safeEnd = end > start ? end : roundTime(start + 0.1);
        segments.push({
            sequence: segments.length + 1,
            start_seconds: start,
            end_seconds: safeEnd,
            text,
        });
    }

    return segments;
}

export function replaceInSegments(
    segments: SubtitleSegment[],
    find: string,
    replace: string,
    caseSensitive = false
): { segments: SubtitleSegment[]; replacedCount: number } {
    if (!find) {
        return {
            segments: resequenceSegments(segments.map((seg) => ({ ...seg }))),
            replacedCount: 0,
        };
    }

    const flags = caseSensitive ? 'g' : 'gi';
    const matcher = new RegExp(escapeRegExp(find), flags);
    let replacedCount = 0;

    const updated = segments.map((seg) => {
        const matches = seg.text.match(matcher);
        if (!matches || matches.length === 0) {
            return { ...seg };
        }
        replacedCount += matches.length;
        return {
            ...seg,
            text: seg.text.replace(matcher, () => replace),
            words: undefined,
        };
    });

    return {
        segments: resequenceSegments(updated),
        replacedCount,
    };
}

export function splitSegment(segments: SubtitleSegment[], index: number): SubtitleSegment[] {
    if (index < 0 || index >= segments.length) {
        return resequenceSegments(segments.map((seg) => ({ ...seg })));
    }

    const target = segments[index];
    const start = roundTime(Number(target.start_seconds) || 0);
    const end = Math.max(roundTime(start + 0.2), roundTime(Number(target.end_seconds) || start + 0.2));
    const mid = roundTime(start + (end - start) / 2);

    const normalizedText = target.text.trim().replace(/\s+/g, ' ');
    let firstText = normalizedText;
    let secondText = '';

    const words = normalizedText ? normalizedText.split(' ') : [];
    if (words.length >= 2) {
        const splitWordIndex = Math.max(1, Math.ceil(words.length / 2));
        firstText = words.slice(0, splitWordIndex).join(' ');
        secondText = words.slice(splitWordIndex).join(' ');
    } else if (normalizedText.length >= 2) {
        firstText = normalizedText;
        secondText = normalizedText;
    }

    const nextList = segments.map((seg) => ({ ...seg }));
    const firstPart: SubtitleSegment = {
        ...target,
        start_seconds: start,
        end_seconds: mid,
        text: firstText,
        words: undefined,
    };
    const secondPart: SubtitleSegment = {
        sequence: index + 2,
        start_seconds: mid,
        end_seconds: end,
        text: secondText,
    };

    nextList.splice(index, 1, firstPart, secondPart);
    return resequenceSegments(nextList);
}

export function mergeAdjacentSegments(segments: SubtitleSegment[], index: number): SubtitleSegment[] {
    if (index < 0 || index >= segments.length - 1) {
        return resequenceSegments(segments.map((seg) => ({ ...seg })));
    }

    const first = segments[index];
    const second = segments[index + 1];
    const mergedText = [first.text.trim(), second.text.trim()].filter(Boolean).join(' ');

    const firstWords = Array.isArray(first.words) ? first.words : [];
    const secondWords = Array.isArray(second.words) ? second.words : [];
    const mergedWords =
        firstWords.length > 0 && secondWords.length > 0
            ? [...firstWords.map((w) => ({ ...w })), ...secondWords.map((w) => ({ ...w }))]
            : undefined;

    const merged: SubtitleSegment = {
        ...first,
        start_seconds: roundTime(
            Math.min(Number(first.start_seconds) || 0, Number(second.start_seconds) || 0)
        ),
        end_seconds: roundTime(Math.max(Number(first.end_seconds) || 0, Number(second.end_seconds) || 0)),
        text: mergedText,
        words: mergedWords,
    };

    const nextList = segments.map((seg) => ({ ...seg }));
    nextList.splice(index, 2, merged);
    return resequenceSegments(nextList);
}

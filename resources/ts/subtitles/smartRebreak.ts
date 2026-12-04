import type { SubtitleSegment, SubtitleWord } from '../types';

export type RebreakMode = 'shorts' | 'balanced' | 'standard';

export interface ResolvedLineWord {
    word: string;
    start: number;
    end: number;
    wordIndex: number;
}

interface RebreakPresetConfig {
    maxWords: number;
    maxCharsPerLine: number;
    maxLines: number;
}

const REBREAK_CONFIG: Record<RebreakMode, RebreakPresetConfig> = {
    shorts: { maxWords: 3, maxCharsPerLine: 20, maxLines: 1 },
    balanced: { maxWords: 6, maxCharsPerLine: 22, maxLines: 2 },
    standard: { maxWords: 16, maxCharsPerLine: 42, maxLines: 2 },
};

function roundTime(seconds: number): number {
    if (!Number.isFinite(seconds)) {
        return 0;
    }
    return Math.round(seconds * 1000) / 1000;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function wordWeight(token: string): number {
    const cleaned = token.replace(/[^\p{L}\p{N}]/gu, '');
    return Math.max(1, cleaned.length || token.length);
}

/**
 * Mengembalikan timestamp kata per kata untuk sebuah segmen subtitle.
 * Jika data word-level dari Groq tersedia & jumlah token cocok, timestamp asli dipakai
 * dengan pembatasan aman; jika tidak, waktu dibagi proporsional per panjang kata.
 */
export function resolveSegmentWords(segment: SubtitleSegment): SubtitleWord[] {
    const tokens = segment.text
        .replace(/\r\n|\r/g, '\n')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (tokens.length === 0) {
        return [];
    }

    const segStart = roundTime(Math.max(0, Number(segment.start_seconds) || 0));
    const segEnd = roundTime(Math.max(segStart + 0.05, Number(segment.end_seconds) || segStart + 0.5));

    if (Array.isArray(segment.words) && segment.words.length === tokens.length) {
        let prevCursor = segStart;
        return tokens.map((token, idx) => {
            const raw = segment.words?.[idx];
            const rawStart = Number.isFinite(Number(raw?.start)) ? Number(raw?.start) : prevCursor;
            const rawEnd = Number.isFinite(Number(raw?.end)) ? Number(raw?.end) : rawStart + 0.05;

            const start = roundTime(clamp(rawStart, prevCursor, Math.max(prevCursor, segEnd - 0.02)));
            const end = roundTime(clamp(Math.max(start + 0.02, rawEnd), start + 0.02, segEnd));
            prevCursor = Math.min(end, segEnd);

            return {
                word: token,
                start,
                end,
            };
        });
    }

    const totalDuration = Math.max(0.05, segEnd - segStart);
    const weights = tokens.map(wordWeight);
    const totalWeight = weights.reduce((acc, val) => acc + val, 0);

    let cursor = segStart;
    return tokens.map((token, idx) => {
        const wordStart = roundTime(cursor);
        const slice = (totalDuration * weights[idx]) / totalWeight;
        cursor += slice;
        const wordEnd =
            idx === tokens.length - 1 ? segEnd : roundTime(clamp(cursor, wordStart + 0.02, segEnd));

        return {
            word: token,
            start: wordStart,
            end: wordEnd,
        };
    });
}

/**
 * Mengelompokkan resolved words ke struktur baris teks (\n) agar render Karaoke
 * tetap mempertahankan pemisahan baris asli segmen.
 */
export function resolveSegmentWordLines(segment: SubtitleSegment): ResolvedLineWord[][] {
    const flatWords = resolveSegmentWords(segment);
    if (flatWords.length === 0) {
        return [];
    }

    const rawLines = segment.text
        .replace(/\r\n|\r/g, '\n')
        .trim()
        .split('\n');
    const result: ResolvedLineWord[][] = [];
    let cursor = 0;

    for (const rawLine of rawLines) {
        const tokens = rawLine.trim().split(/\s+/).filter(Boolean);
        if (tokens.length === 0) {
            continue;
        }
        const lineWords: ResolvedLineWord[] = [];
        for (let i = 0; i < tokens.length && cursor < flatWords.length; i++) {
            const resolved = flatWords[cursor];
            lineWords.push({
                word: resolved.word,
                start: resolved.start,
                end: resolved.end,
                wordIndex: cursor,
            });
            cursor += 1;
        }
        if (lineWords.length > 0) {
            result.push(lineWords);
        }
    }

    return result;
}

/**
 * Mencari indeks kata yang sedang aktif pada currentTime tanpa kedipan saat jeda antar kata.
 */
export function getActiveWordIndex(words: SubtitleWord[], currentTime: number): number {
    if (words.length === 0) {
        return -1;
    }

    if (currentTime < words[0].start) {
        return 0;
    }

    const lastIdx = words.length - 1;
    if (currentTime >= words[lastIdx].start) {
        return lastIdx;
    }

    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        if (currentTime >= word.start && currentTime <= word.end) {
            return i;
        }
        if (i + 1 < words.length && currentTime > word.end && currentTime < words[i + 1].start) {
            return i;
        }
    }

    return 0;
}

/**
 * Menyesuaikan timestamp word-level ketika rentang waktu segmen digeser atau di-trim.
 */
export function remapSegmentWords(
    words: SubtitleWord[] | undefined,
    oldStart: number,
    oldEnd: number,
    newStart: number,
    newEnd: number
): SubtitleWord[] | undefined {
    if (!words || words.length === 0) {
        return undefined;
    }

    const safeNewStart = roundTime(Math.max(0, newStart));
    const safeNewEnd = roundTime(Math.max(safeNewStart + 0.05, newEnd));
    const oldDur = Math.max(0.05, oldEnd - oldStart);
    const newDur = Math.max(0.05, safeNewEnd - safeNewStart);

    if (Math.abs(oldDur - newDur) < 0.002) {
        const delta = safeNewStart - oldStart;
        return words.map((w) => {
            const mappedStart = roundTime(
                clamp(w.start + delta, safeNewStart, Math.max(safeNewStart, safeNewEnd - 0.02))
            );
            const mappedEnd = roundTime(clamp(w.end + delta, mappedStart + 0.02, safeNewEnd));
            return {
                word: w.word,
                start: mappedStart,
                end: mappedEnd,
            };
        });
    }

    const scale = newDur / oldDur;
    let prevCursor = safeNewStart;
    return words.map((w) => {
        const rawStart = safeNewStart + (w.start - oldStart) * scale;
        const rawEnd = safeNewStart + (w.end - oldStart) * scale;
        const mappedStart = roundTime(clamp(rawStart, prevCursor, Math.max(prevCursor, safeNewEnd - 0.02)));
        const mappedEnd = roundTime(
            clamp(Math.max(mappedStart + 0.02, rawEnd), mappedStart + 0.02, safeNewEnd)
        );
        prevCursor = Math.min(mappedEnd, safeNewEnd);
        return {
            word: w.word,
            start: mappedStart,
            end: mappedEnd,
        };
    });
}

function formatChunkText(chunkWords: SubtitleWord[], maxCharsPerLine: number, maxLines: number): string {
    const joined = chunkWords.map((w) => w.word).join(' ');
    if (maxLines <= 1 || joined.length <= maxCharsPerLine || chunkWords.length <= 1) {
        return joined;
    }

    let bestSplit = Math.ceil(chunkWords.length / 2);
    let bestScore = Number.POSITIVE_INFINITY;

    for (let k = 1; k < chunkWords.length; k++) {
        const line1 = chunkWords
            .slice(0, k)
            .map((w) => w.word)
            .join(' ');
        const line2 = chunkWords
            .slice(k)
            .map((w) => w.word)
            .join(' ');

        const overflow1 = Math.max(0, line1.length - maxCharsPerLine);
        const overflow2 = Math.max(0, line2.length - maxCharsPerLine);
        const score = (overflow1 + overflow2) * 100 + Math.abs(line1.length - line2.length);

        if (score < bestScore) {
            bestScore = score;
            bestSplit = k;
        }
    }

    const first = chunkWords
        .slice(0, bestSplit)
        .map((w) => w.word)
        .join(' ');
    const second = chunkWords
        .slice(bestSplit)
        .map((w) => w.word)
        .join(' ');

    return `${first}\n${second}`;
}

/**
 * Memecah dan merapikan ulang segmen subtitle sesuai preset Shorts (1 baris padat),
 * Reels 2 baris seimbang, atau Standard YouTube (42 kar/baris).
 */
export function smartRebreakSegments(segments: SubtitleSegment[], mode: RebreakMode): SubtitleSegment[] {
    const { maxWords, maxCharsPerLine, maxLines } = REBREAK_CONFIG[mode];
    const maxTotalChars = maxCharsPerLine * maxLines;
    const minPunctuationWords = mode === 'shorts' ? 2 : Math.max(2, Math.floor(maxWords / 2));

    const output: SubtitleSegment[] = [];

    for (const seg of segments) {
        const words = resolveSegmentWords(seg);
        if (words.length === 0) {
            continue;
        }

        const segStart = roundTime(Math.max(0, Number(seg.start_seconds) || 0));
        const segEnd = roundTime(Math.max(segStart + 0.1, Number(seg.end_seconds) || segStart + 0.5));

        const chunks: SubtitleWord[][] = [];
        let currentChunk: SubtitleWord[] = [];

        for (let i = 0; i < words.length; i++) {
            const current = words[i];
            currentChunk.push(current);

            const next = words[i + 1];
            if (!next) {
                chunks.push(currentChunk);
                currentChunk = [];
                break;
            }

            const currentLen = currentChunk.map((w) => w.word).join(' ').length;
            const projectedLen = currentLen + 1 + next.word.length;
            const hasPunctuationEnd = /[.!?,;:]$/.test(current.word);

            const hitWordLimit = currentChunk.length >= maxWords;
            const hitCharLimit = projectedLen > maxTotalChars;
            const hitPunctuationBreak = hasPunctuationEnd && currentChunk.length >= minPunctuationWords;

            if (hitWordLimit || hitCharLimit || hitPunctuationBreak) {
                chunks.push(currentChunk);
                currentChunk = [];
            }
        }

        let prevChunkEnd = segStart;
        chunks.forEach((chunk, cIdx) => {
            const rawStart = cIdx === 0 ? segStart : chunk[0].start;
            const chunkStart = roundTime(clamp(rawStart, prevChunkEnd, Math.max(prevChunkEnd, segEnd - 0.1)));

            const rawEnd = cIdx === chunks.length - 1 ? segEnd : chunk[chunk.length - 1].end;
            const chunkEnd = roundTime(clamp(Math.max(chunkStart + 0.1, rawEnd), chunkStart + 0.1, segEnd));
            prevChunkEnd = chunkEnd;

            const chunkWords = chunk.map((w) => {
                const wStart = roundTime(clamp(w.start, chunkStart, Math.max(chunkStart, chunkEnd - 0.02)));
                const wEnd = roundTime(clamp(Math.max(wStart + 0.02, w.end), wStart + 0.02, chunkEnd));
                return {
                    word: w.word,
                    start: wStart,
                    end: wEnd,
                };
            });

            output.push({
                sequence: output.length + 1,
                start_seconds: chunkStart,
                end_seconds: chunkEnd,
                text: formatChunkText(chunkWords, maxCharsPerLine, maxLines),
                words: chunkWords,
            });
        });
    }

    return output;
}

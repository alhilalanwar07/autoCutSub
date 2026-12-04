import type { SubtitleSegment } from '../types';

export function normalizeFontFamily(fontFamily: string): 'Poppins' | 'Lato' {
    return fontFamily.trim().toLowerCase() === 'lato' ? 'Lato' : 'Poppins';
}

function formatTimestampParts(seconds: number): [string, string, string, string] {
    const totalMs = Math.round(Math.max(0, seconds) * 1000);
    const hours = Math.floor(totalMs / 3_600_000);
    const remAfterHours = totalMs % 3_600_000;
    const minutes = Math.floor(remAfterHours / 60_000);
    const remAfterMinutes = remAfterHours % 60_000;
    const secs = Math.floor(remAfterMinutes / 1_000);
    const ms = remAfterMinutes % 1_000;

    return [
        String(hours).padStart(2, '0'),
        String(minutes).padStart(2, '0'),
        String(secs).padStart(2, '0'),
        String(ms).padStart(3, '0'),
    ];
}

export function formatSrtTimestamp(seconds: number): string {
    const [hh, mm, ss, ms] = formatTimestampParts(seconds);
    return `${hh}:${mm}:${ss},${ms}`;
}

export function formatVttTimestamp(seconds: number): string {
    const [hh, mm, ss, ms] = formatTimestampParts(seconds);
    return `${hh}:${mm}:${ss}.${ms}`;
}

export function formatDisplayTime(seconds: number): string {
    const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const totalTenths = Math.round(safe * 10);
    const minutes = Math.floor(totalTenths / 600);
    const remTenths = totalTenths % 600;
    const secs = Math.floor(remTenths / 10);
    const tenths = remTenths % 10;

    return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function buildSrt(segments: SubtitleSegment[]): string {
    const blocks: string[] = [];
    let index = 1;

    for (const seg of segments) {
        const text = seg.text.replace(/\r\n|\r/g, '\n').trim();
        if (!text) {
            continue;
        }

        const start = Math.max(0, Number(seg.start_seconds) || 0);
        const end = Math.max(start, Number(seg.end_seconds) || start);

        blocks.push(
            `${index}\r\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\r\n${text.replace(/\n/g, '\r\n')}`
        );
        index += 1;
    }

    if (blocks.length === 0) {
        return '';
    }

    return blocks.join('\r\n\r\n') + '\r\n';
}

export function buildVtt(segments: SubtitleSegment[]): string {
    const blocks: string[] = [];

    for (const seg of segments) {
        const text = seg.text.replace(/\r\n|\r/g, '\n').trim();
        if (!text) {
            continue;
        }

        const start = Math.max(0, Number(seg.start_seconds) || 0);
        const end = Math.max(start, Number(seg.end_seconds) || start);
        const safeText = text.replace(/-->/g, '->');

        blocks.push(`${formatVttTimestamp(start)} --> ${formatVttTimestamp(end)}\n${safeText}`);
    }

    if (blocks.length === 0) {
        return 'WEBVTT\n';
    }

    return 'WEBVTT\n\n' + blocks.join('\n\n') + '\n';
}

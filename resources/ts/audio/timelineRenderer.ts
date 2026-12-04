import type { TimeRange, TimelineMetrics } from '../types';

const MAX_CANVAS_BACKING_WIDTH = 16_000;

export function clampTimelineZoom(zoom: number): number {
    if (!Number.isFinite(zoom)) {
        return 1;
    }
    return Math.min(10, Math.max(1, Number(zoom.toFixed(2))));
}

export function calculateTimelineMetrics(
    duration: number,
    zoom: number,
    viewportWidth: number
): TimelineMetrics {
    const safeViewportWidth = Math.max(240, Math.round(Number.isFinite(viewportWidth) ? viewportWidth : 640));
    const safeZoom = clampTimelineZoom(zoom);
    const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;

    if (safeDuration <= 0) {
        return {
            duration: 0,
            zoom: safeZoom,
            pixelsPerSecond: safeViewportWidth / 60,
            totalWidthPx: safeViewportWidth,
        };
    }

    const totalWidthPx = Math.max(safeViewportWidth, Math.round(safeViewportWidth * safeZoom));
    const pixelsPerSecond = totalWidthPx / safeDuration;

    return {
        duration: safeDuration,
        zoom: safeZoom,
        pixelsPerSecond,
        totalWidthPx,
    };
}

export function timeToX(seconds: number, metrics: TimelineMetrics): number {
    if (metrics.duration <= 0 || !Number.isFinite(seconds)) {
        return 0;
    }
    const clamped = Math.min(metrics.duration, Math.max(0, seconds));
    return (clamped / metrics.duration) * metrics.totalWidthPx;
}

export function xToTime(px: number, metrics: TimelineMetrics): number {
    if (metrics.duration <= 0 || metrics.totalWidthPx <= 0 || !Number.isFinite(px)) {
        return 0;
    }
    const ratio = Math.min(1, Math.max(0, px / metrics.totalWidthPx));
    return Number((ratio * metrics.duration).toFixed(3));
}

export function pickRulerStepSeconds(pixelsPerSecond: number): number {
    if (!Number.isFinite(pixelsPerSecond) || pixelsPerSecond <= 0) {
        return 10;
    }
    const candidates = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
    const minSpacingPx = 68;
    for (const step of candidates) {
        if (step * pixelsPerSecond >= minSpacingPx) {
            return step;
        }
    }
    return 600;
}

function formatRulerLabel(seconds: number): string {
    const safe = Math.max(0, seconds);
    const totalSeconds = Math.floor(safe);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const tenths = Math.round((safe - totalSeconds) * 10);
    if (tenths > 0 && tenths < 10) {
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function prepareScaledCanvas(
    canvas: HTMLCanvasElement,
    cssWidth: number,
    cssHeight: number
): { ctx: CanvasRenderingContext2D; width: number; height: number; dpr: number } | null {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        return null;
    }

    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const width = Math.max(240, Math.round(cssWidth));
    const height = Math.max(20, Math.round(cssHeight));
    const maxSafeDpr = Math.max(1, MAX_CANVAS_BACKING_WIDTH / width);
    const dpr = Math.min(rawDpr, maxSafeDpr);

    const backingW = Math.round(width * dpr);
    const backingH = Math.round(height * dpr);

    if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
    }

    return { ctx, width, height, dpr };
}

export function drawTimeRuler(canvas: HTMLCanvasElement, metrics: TimelineMetrics): void {
    const cssHeight = Math.max(22, Math.floor(canvas.clientHeight || 24));
    const prepared = prepareScaledCanvas(canvas, metrics.totalWidthPx, cssHeight);
    if (!prepared) {
        return;
    }

    const { ctx, width, height, dpr } = prepared;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#0B1120';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, height - 1, width, 1);

    if (metrics.duration > 0) {
        const majorStep = pickRulerStepSeconds(metrics.pixelsPerSecond);
        const minorStep = majorStep / 5;

        ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
        ctx.textBaseline = 'top';

        for (let t = 0; t <= metrics.duration + 0.001; t += minorStep) {
            const x = Math.round(timeToX(t, metrics));
            const isMajor = Math.abs(Math.round(t / majorStep) * majorStep - t) < minorStep * 0.25;

            ctx.fillStyle = isMajor ? '#64748B' : '#334155';
            ctx.fillRect(x, isMajor ? height - 10 : height - 5, 1, isMajor ? 10 : 5);

            if (isMajor && x < width - 24) {
                ctx.fillStyle = '#94A3B8';
                ctx.fillText(formatRulerLabel(t), x + 4, 3);
            }
        }
    }

    ctx.restore();
}

export function drawTimelineWaveform(
    canvas: HTMLCanvasElement,
    peaks: Float32Array | null,
    duration: number,
    speechSegments: TimeRange[],
    silenceSegments: TimeRange[],
    totalWidthPx: number,
    keptSilenceSegments: TimeRange[] = []
): void {
    const cssHeight = Math.max(48, Math.floor(canvas.clientHeight || 72));
    const prepared = prepareScaledCanvas(canvas, totalWidthPx, cssHeight);
    if (!prepared) {
        return;
    }

    const { ctx, width, height, dpr } = prepared;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Latar track A1 gelap ala NLE
    ctx.fillStyle = '#070B14';
    ctx.fillRect(0, 0, width, height);

    const safeDuration = Math.max(0, duration);

    const drawSilenceOverlay = (ranges: TimeRange[], fillColor: string, borderColor: string): void => {
        if (safeDuration <= 0 || ranges.length === 0) {
            return;
        }
        for (const range of ranges) {
            const x1 = Math.max(0, (range.start / safeDuration) * width);
            const x2 = Math.min(width, (range.end / safeDuration) * width);
            const regionW = Math.max(1, x2 - x1);
            ctx.fillStyle = fillColor;
            ctx.fillRect(x1, 0, regionW, height);

            ctx.fillStyle = borderColor;
            ctx.fillRect(x1, 0, regionW, 2);
        }
    };

    // Gambar region hening yang akan dipotong Auto Cut (merah) dan yang dipertahankan (amber)
    drawSilenceOverlay(silenceSegments, 'rgba(244, 63, 94, 0.13)', 'rgba(244, 63, 94, 0.5)');
    drawSilenceOverlay(keptSilenceSegments, 'rgba(245, 158, 11, 0.14)', '#F59E0B');

    // Center axis
    ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.fillRect(0, height / 2 - 0.5, width, 1);

    if (peaks && peaks.length > 0 && safeDuration > 0) {
        const barCount = peaks.length;
        const step = width / barCount;
        const barWidth = Math.max(1, step * 0.72);
        const midY = height / 2;
        const maxBarHalfHeight = height * 0.42;

        for (let i = 0; i < barCount; i++) {
            const timeMid = ((i + 0.5) / barCount) * safeDuration;
            const isSpeech =
                speechSegments.length === 0 ||
                speechSegments.some((seg) => timeMid >= seg.start && timeMid <= seg.end);

            const amplitude = Math.max(0.06, peaks[i]);
            const halfH = amplitude * maxBarHalfHeight;
            const x = i * step;

            ctx.fillStyle = isSpeech ? '#10B981' : 'rgba(244, 63, 94, 0.38)';
            ctx.fillRect(x, midY - halfH, barWidth, halfH * 2);
        }
    }

    ctx.restore();
}

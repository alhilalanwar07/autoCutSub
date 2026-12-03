import type { CutSettings, SilenceAnalysisResult, TimeRange } from '../types';

const PERMISSION_READ_ERROR_MESSAGE =
    'Berkas tidak dapat dibaca oleh browser (NotReadableError). Pastikan video tersimpan penuh secara lokal di perangkat (bukan OneDrive, Google Drive, atau Galeri Cloud) dan tidak sedang dibuka oleh aplikasi lain, lalu pilih ulang berkasnya.';

export class AudioReadError extends Error {
    public readonly code: 'permission' | 'decode' | 'unknown';

    constructor(message: string, code: 'permission' | 'decode' | 'unknown' = 'unknown') {
        super(message);
        this.name = 'AudioReadError';
        this.code = code;
    }
}

export function isFilePermissionOrReadError(error: unknown): boolean {
    if (error instanceof AudioReadError) {
        return error.code === 'permission';
    }
    if (error instanceof DOMException) {
        return error.name === 'NotReadableError' || error.name === 'SecurityError';
    }
    if (error instanceof Error) {
        return /(could not be read|permission|notreadableerror|requested file)/i.test(error.message);
    }
    return false;
}

export async function readBlobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
    try {
        if (typeof blob.arrayBuffer === 'function') {
            return await blob.arrayBuffer();
        }
    } catch (primaryErr) {
        if (typeof FileReader === 'undefined') {
            if (isFilePermissionOrReadError(primaryErr)) {
                throw new AudioReadError(PERMISSION_READ_ERROR_MESSAGE, 'permission');
            }
            throw primaryErr;
        }
    }

    if (typeof FileReader !== 'undefined') {
        return new Promise<ArrayBuffer>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                if (reader.result instanceof ArrayBuffer) {
                    resolve(reader.result);
                } else {
                    reject(new AudioReadError('Hasil pembacaan berkas bukan ArrayBuffer.', 'unknown'));
                }
            };
            reader.onerror = () => {
                const err = reader.error;
                if (isFilePermissionOrReadError(err)) {
                    reject(new AudioReadError(PERMISSION_READ_ERROR_MESSAGE, 'permission'));
                } else {
                    reject(new AudioReadError(err?.message || 'Gagal membaca isi berkas lokal.', 'unknown'));
                }
            };
            reader.readAsArrayBuffer(blob);
        });
    }

    throw new AudioReadError('Browser tidak mendukung pembacaan berkas biner.', 'unknown');
}

function createAudioContext(): AudioContext {
    const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!Ctor) {
        throw new Error('Browser ini tidak mendukung Web Audio API.');
    }

    return new Ctor();
}

function mixToMono(audioBuffer: AudioBuffer): Float32Array {
    const channelCount = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;

    if (channelCount === 1) {
        return audioBuffer.getChannelData(0).slice();
    }

    const mono = new Float32Array(length);
    for (let ch = 0; ch < channelCount; ch++) {
        const channelData = audioBuffer.getChannelData(ch);
        for (let i = 0; i < length; i++) {
            mono[i] += channelData[i];
        }
    }

    const scale = 1 / channelCount;
    for (let i = 0; i < length; i++) {
        mono[i] *= scale;
    }

    return mono;
}

function buildWaveformPeaks(mono: Float32Array, duration: number): Float32Array {
    const targetBars = Math.min(800, Math.max(120, Math.floor(duration * 15)));
    const peaks = new Float32Array(targetBars);
    const samplesPerBar = Math.max(1, Math.floor(mono.length / targetBars));

    let globalMax = 0.001;
    for (let bar = 0; bar < targetBars; bar++) {
        const start = bar * samplesPerBar;
        const end = bar === targetBars - 1 ? mono.length : Math.min(mono.length, start + samplesPerBar);
        let peak = 0;

        for (let i = start; i < end; i++) {
            const abs = Math.abs(mono[i]);
            if (abs > peak) {
                peak = abs;
            }
        }

        peaks[bar] = peak;
        if (peak > globalMax) {
            globalMax = peak;
        }
    }

    for (let bar = 0; bar < targetBars; bar++) {
        peaks[bar] = Math.min(1, peaks[bar] / globalMax);
    }

    return peaks;
}

export async function decodeVideoAudio(file: Blob): Promise<{
    sampleRate: number;
    duration: number;
    channelData: Float32Array;
    peaks: Float32Array;
}> {
    const arrayBuffer = await readBlobToArrayBuffer(file);
    const ctx = createAudioContext();

    try {
        const decoded = await ctx.decodeAudioData(arrayBuffer).catch((err: unknown) => {
            if (isFilePermissionOrReadError(err)) {
                throw new AudioReadError(PERMISSION_READ_ERROR_MESSAGE, 'permission');
            }
            const msg =
                err instanceof Error ? err.message : 'Format audio video tidak didukung Web Audio API.';
            throw new AudioReadError(msg, 'decode');
        });
        const channelData = mixToMono(decoded);
        const peaks = buildWaveformPeaks(channelData, decoded.duration);

        return {
            sampleRate: decoded.sampleRate,
            duration: decoded.duration,
            channelData,
            peaks,
        };
    } finally {
        await ctx.close().catch(() => undefined);
    }
}

export function detectSpeechSegments(
    channelData: Float32Array,
    sampleRate: number,
    duration: number,
    settings: CutSettings
): SilenceAnalysisResult {
    const safeDuration = Math.max(0, duration);

    if (!settings.enabled || safeDuration <= 0 || channelData.length === 0) {
        return {
            speechSegments: safeDuration > 0 ? [{ start: 0, end: Number(safeDuration.toFixed(3)) }] : [],
            silenceSegments: [],
            originalDuration: safeDuration,
            keptDuration: safeDuration,
            removedDuration: 0,
            savedPercent: 0,
        };
    }

    const windowSize = Math.max(1, Math.round(sampleRate * 0.02)); // 20 ms
    const windowDuration = windowSize / sampleRate;
    const rawSpeech: TimeRange[] = [];

    let activeStart: number | null = null;

    for (let offset = 0; offset < channelData.length; offset += windowSize) {
        const endOffset = Math.min(channelData.length, offset + windowSize);
        let sumSq = 0;

        for (let i = offset; i < endOffset; i++) {
            const sample = channelData[i];
            sumSq += sample * sample;
        }

        const rms = Math.sqrt(sumSq / Math.max(1, endOffset - offset));
        const db = rms > 1e-8 ? 20 * Math.log10(rms) : -120;
        const winStart = offset / sampleRate;
        const winEnd = Math.min(safeDuration, winStart + windowDuration);

        if (db >= settings.thresholdDb) {
            if (activeStart === null) {
                activeStart = winStart;
            }
        } else if (activeStart !== null) {
            rawSpeech.push({ start: activeStart, end: winStart });
            activeStart = null;
        }

        if (endOffset === channelData.length && activeStart !== null) {
            rawSpeech.push({ start: activeStart, end: winEnd });
            activeStart = null;
        }
    }

    if (rawSpeech.length === 0) {
        return {
            speechSegments: [],
            silenceSegments: safeDuration > 0 ? [{ start: 0, end: Number(safeDuration.toFixed(3)) }] : [],
            originalDuration: safeDuration,
            keptDuration: 0,
            removedDuration: safeDuration,
            savedPercent: 100,
        };
    }

    // Bridge short pauses shorter than minSilenceMs so natural word pauses stay intact
    const minSilenceSec = Math.max(0.05, Number(settings.minSilenceMs || 450) / 1000);
    const bridged: TimeRange[] = [{ ...rawSpeech[0] }];

    for (let i = 1; i < rawSpeech.length; i++) {
        const prev = bridged[bridged.length - 1];
        const curr = rawSpeech[i];
        if (curr.start - prev.end < minSilenceSec) {
            prev.end = curr.end;
        } else {
            bridged.push({ ...curr });
        }
    }

    // Apply symmetric padding and merge overlapping segments
    const paddingSec = Math.max(0, Number(settings.paddingMs || 120) / 1000);
    const padded = bridged.map((seg) => ({
        start: Math.max(0, seg.start - paddingSec),
        end: Math.min(safeDuration, seg.end + paddingSec),
    }));

    const merged: TimeRange[] = [{ ...padded[0] }];
    for (let i = 1; i < padded.length; i++) {
        const prev = merged[merged.length - 1];
        const curr = padded[i];
        if (curr.start <= prev.end + 0.02) {
            prev.end = Math.max(prev.end, curr.end);
        } else {
            merged.push({ ...curr });
        }
    }

    // Drop tiny < 80ms noise spikes unless that would remove the only segment
    const filtered = merged.length > 1 ? merged.filter((seg) => seg.end - seg.start >= 0.08) : merged;

    const speechSegments = (filtered.length > 0 ? filtered : merged).map((seg) => ({
        start: Number(seg.start.toFixed(3)),
        end: Number(seg.end.toFixed(3)),
    }));

    // Build complement silence ranges for visual preview
    const silenceSegments: TimeRange[] = [];
    let cursor = 0;

    for (const seg of speechSegments) {
        if (seg.start - cursor > 0.02) {
            silenceSegments.push({
                start: Number(cursor.toFixed(3)),
                end: seg.start,
            });
        }
        cursor = Math.max(cursor, seg.end);
    }

    if (safeDuration - cursor > 0.02) {
        silenceSegments.push({
            start: Number(cursor.toFixed(3)),
            end: Number(safeDuration.toFixed(3)),
        });
    }

    const keptDuration = speechSegments.reduce((acc, seg) => acc + Math.max(0, seg.end - seg.start), 0);
    const removedDuration = Math.max(0, safeDuration - keptDuration);
    const savedPercent = safeDuration > 0 ? Math.round((removedDuration / safeDuration) * 100) : 0;

    return {
        speechSegments,
        silenceSegments,
        originalDuration: Number(safeDuration.toFixed(3)),
        keptDuration: Number(keptDuration.toFixed(3)),
        removedDuration: Number(removedDuration.toFixed(3)),
        savedPercent,
    };
}

export function drawWaveform(
    canvas: HTMLCanvasElement,
    peaks: Float32Array,
    duration: number,
    speechSegments: TimeRange[],
    currentTime: number
): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        return;
    }

    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(300, Math.floor(rect.width || canvas.clientWidth || 640));
    const cssHeight = Math.max(84, Math.floor(rect.height || canvas.clientHeight || 96));
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== cssWidth * dpr || canvas.height !== cssHeight * dpr) {
        canvas.width = cssWidth * dpr;
        canvas.height = cssHeight * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const safeDuration = Math.max(0.001, duration);
    const barCount = peaks.length;

    if (barCount > 0) {
        const step = cssWidth / barCount;
        const barWidth = Math.max(1, step * 0.72);
        const midY = cssHeight / 2;
        const maxBarHalfHeight = cssHeight * 0.42;

        for (let i = 0; i < barCount; i++) {
            const timeMid = ((i + 0.5) / barCount) * safeDuration;
            const isSpeech = speechSegments.some((seg) => timeMid >= seg.start && timeMid <= seg.end);

            const amplitude = Math.max(0.06, peaks[i]);
            const halfH = amplitude * maxBarHalfHeight;
            const x = i * step;

            ctx.fillStyle = isSpeech ? '#10B981' : 'rgba(244, 63, 94, 0.35)';
            ctx.fillRect(x, midY - halfH, barWidth, halfH * 2);
        }
    }

    // Center axis
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.fillRect(0, cssHeight / 2 - 0.5, cssWidth, 1);

    // Playhead
    const ratio = Math.min(1, Math.max(0, currentTime / safeDuration));
    const playheadX = Math.round(ratio * cssWidth);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(playheadX, 0, 2, cssHeight);

    ctx.restore();
}

export async function extractPcm16kMono(videoOrAudioBlob: Blob): Promise<Float32Array> {
    const arrayBuffer = await readBlobToArrayBuffer(videoOrAudioBlob);
    const ctx = createAudioContext();

    try {
        const decoded = await ctx.decodeAudioData(arrayBuffer).catch((err: unknown) => {
            if (isFilePermissionOrReadError(err)) {
                throw new AudioReadError(PERMISSION_READ_ERROR_MESSAGE, 'permission');
            }
            const msg = err instanceof Error ? err.message : 'Gagal mendekode audio untuk Whisper lokal.';
            throw new AudioReadError(msg, 'decode');
        });
        const targetSampleRate = 16_000;
        const frameCount = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
        const offline = new OfflineAudioContext(1, frameCount, targetSampleRate);

        const source = offline.createBufferSource();
        source.buffer = decoded;
        source.connect(offline.destination);
        source.start(0);

        const rendered = await offline.startRendering();
        return rendered.getChannelData(0).slice();
    } finally {
        await ctx.close().catch(() => undefined);
    }
}

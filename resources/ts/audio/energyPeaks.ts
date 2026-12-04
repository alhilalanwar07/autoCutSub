import type { AudioEnergyPeak } from '../types';

export interface ExtractEnergyPeaksOptions {
    maxPeaks?: number;
    minSpacingSeconds?: number;
    thresholdRatio?: number;
}

/**
 * Mendeteksi momen puncak energi audio (tawa/intonasi tinggi) dari waveformPeaks
 * menggunakan ambang adaptif (mean + stdDev) dan non-maximum suppression.
 */
export function extractAudioEnergyPeaks(
    peaks: Float32Array | null,
    duration: number,
    options?: ExtractEnergyPeaksOptions
): AudioEnergyPeak[] {
    if (!peaks || peaks.length === 0 || !Number.isFinite(duration) || duration <= 0) {
        return [];
    }

    const maxPeaks = Math.max(1, options?.maxPeaks ?? 12);
    const minSpacing = Math.max(0.5, options?.minSpacingSeconds ?? 4);

    let sum = 0;
    for (let i = 0; i < peaks.length; i++) {
        sum += peaks[i];
    }
    const mean = sum / peaks.length;

    let varianceSum = 0;
    for (let i = 0; i < peaks.length; i++) {
        const diff = peaks[i] - mean;
        varianceSum += diff * diff;
    }
    const stdDev = Math.sqrt(varianceSum / peaks.length);
    const cutoff = options?.thresholdRatio ?? Math.max(0.55, Math.min(0.92, mean + 0.85 * stdDev));

    const candidates: Array<{ time: number; energy: number }> = [];
    for (let i = 0; i < peaks.length; i++) {
        const val = peaks[i];
        if (!Number.isFinite(val) || val < cutoff) {
            continue;
        }
        const left = i > 0 ? peaks[i - 1] : 0;
        const right = i < peaks.length - 1 ? peaks[i + 1] : 0;
        if (val >= left && val >= right && (val > left || val > right || peaks.length === 1)) {
            candidates.push({
                time: ((i + 0.5) / peaks.length) * duration,
                energy: Math.min(1, Math.max(0, val)),
            });
        }
    }

    candidates.sort((a, b) => b.energy - a.energy);

    const chosen: AudioEnergyPeak[] = [];
    for (const candidate of candidates) {
        const tooClose = chosen.some((item) => Math.abs(item.time - candidate.time) < minSpacing);
        if (tooClose) {
            continue;
        }
        chosen.push({
            time: Math.round(candidate.time * 100) / 100,
            energy: Math.round(candidate.energy * 1000) / 1000,
        });
        if (chosen.length >= maxPeaks) {
            break;
        }
    }

    chosen.sort((a, b) => a.time - b.time);
    return chosen;
}

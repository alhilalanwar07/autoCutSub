import type { ExportAspectRatio, ExportQualityPreset, VideoExportOptions } from '../types';

export const DEFAULT_VIDEO_EXPORT_OPTIONS: VideoExportOptions = {
    quality: 'standard',
    aspectRatio: 'original',
    normalizeAudio: false,
};

export interface ResolvedExportProfile {
    width: number;
    height: number;
    crf: number;
    preset: 'ultrafast' | 'veryfast';
    audioBitrate: string;
    needsScaleOrCrop: boolean;
    filenameSuffix: string;
}

interface QualityConfig {
    crf: number;
    preset: 'ultrafast' | 'veryfast';
    audioBitrate: string;
}

const QUALITY_CONFIG: Record<ExportQualityPreset, QualityConfig> = {
    fast: { crf: 25, preset: 'ultrafast', audioBitrate: '128k' },
    standard: { crf: 22, preset: 'ultrafast', audioBitrate: '128k' },
    high: { crf: 18, preset: 'veryfast', audioBitrate: '160k' },
};

function toEven(value: number): number {
    return Math.max(2, Math.round(value / 2) * 2);
}

function capShortSide(srcW: number, srcH: number, maxShortSide: number): { width: number; height: number } {
    const shortSide = Math.min(srcW, srcH);
    if (shortSide <= maxShortSide) {
        return { width: srcW, height: srcH };
    }
    if (srcW <= srcH) {
        return {
            width: toEven(maxShortSide),
            height: toEven((maxShortSide * srcH) / srcW),
        };
    }
    return {
        width: toEven((maxShortSide * srcW) / srcH),
        height: toEven(maxShortSide),
    };
}

/**
 * Menghitung resolusi akhir, parameter CRF x264, dan sufiks nama berkas ekspor MP4.
 */
export function resolveExportProfile(
    sourceWidth: number,
    sourceHeight: number,
    options: VideoExportOptions
): ResolvedExportProfile {
    const srcW = toEven(Math.max(320, sourceWidth || 1280));
    const srcH = toEven(Math.max(240, sourceHeight || 720));
    const qualityCfg = QUALITY_CONFIG[options.quality] ?? QUALITY_CONFIG.standard;

    if (options.aspectRatio === '9:16-crop' || options.aspectRatio === '9:16-blur') {
        const use1080 =
            options.quality === 'high' || (options.quality === 'standard' && Math.max(srcW, srcH) >= 1080);
        return {
            width: use1080 ? 1080 : 720,
            height: use1080 ? 1920 : 1280,
            ...qualityCfg,
            needsScaleOrCrop: true,
            filenameSuffix: '-9x16',
        };
    }

    if (options.aspectRatio === 'dual-speaker' || options.aspectRatio === 'dual-video') {
        const use1080 =
            options.quality === 'high' || (options.quality === 'standard' && Math.max(srcW, srcH) >= 1080);
        return {
            width: use1080 ? 1080 : 720,
            height: use1080 ? 1920 : 1280,
            ...qualityCfg,
            needsScaleOrCrop: true,
            filenameSuffix: '-9x16-split',
        };
    }

    if (options.aspectRatio === '1:1-crop') {
        const use1080 =
            options.quality === 'high' || (options.quality === 'standard' && Math.max(srcW, srcH) >= 1080);
        const side = use1080 ? 1080 : 720;
        return {
            width: side,
            height: side,
            ...qualityCfg,
            needsScaleOrCrop: true,
            filenameSuffix: '-1x1',
        };
    }

    const scaled =
        options.quality === 'fast'
            ? capShortSide(srcW, srcH, 720)
            : options.quality === 'high'
              ? capShortSide(srcW, srcH, 1080)
              : { width: srcW, height: srcH };

    return {
        width: scaled.width,
        height: scaled.height,
        ...qualityCfg,
        needsScaleOrCrop: scaled.width !== srcW || scaled.height !== srcH,
        filenameSuffix: '',
    };
}

/**
 * Membangun filter_complex tahap pembingkaian/skala video yang menghasilkan pad [reframed].
 */
export function buildVideoTransformGraph(
    profile: ResolvedExportProfile,
    aspectRatio: ExportAspectRatio
): string {
    const w = profile.width;
    const h = profile.height;

    if (aspectRatio === '9:16-blur') {
        return `[0:v]split=2[bg_src][fg_src];[bg_src]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=16:2[bg];[fg_src]scale=${w}:${h}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[reframed]`;
    }

    if (aspectRatio === '9:16-crop' || aspectRatio === '1:1-crop') {
        return `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1[reframed]`;
    }

    if (profile.needsScaleOrCrop) {
        return `[0:v]scale=${w}:${h}:flags=lanczos,setsar=1[reframed]`;
    }

    return '[0:v]setsar=1[reframed]';
}

/**
 * Membangun argumen CLI FFmpeg untuk jalur audio (copy atau normalisasi -14 LUFS).
 */
export function buildAudioExportArgs(
    hasAudio: boolean,
    normalizeAudio: boolean,
    supportsLoudnorm: boolean,
    audioBitrate: string
): string[] {
    if (!hasAudio) {
        return [];
    }

    if (normalizeAudio && supportsLoudnorm) {
        return ['-map', '0:a', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', audioBitrate];
    }

    return ['-map', '0:a', '-c:a', 'copy'];
}

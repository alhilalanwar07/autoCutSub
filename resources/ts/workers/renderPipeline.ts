import { buildReframeTransformGraph, normalizeReframeConfig } from '../reframe/reframeMath';
import { buildAssContent, buildDrawtextFilterScript } from '../subtitles/assBuilder';
import { scaleSegmentsForSpeed } from '../subtitles/textCutMapper';
import type {
    ClipperConfig,
    ClipperRenderSpec,
    ProgressBarSpec,
    ReframeConfig,
    ReframeLayoutMode,
} from '../types';
import { resolveExportProfile, type ResolvedExportProfile } from './exportOptions';

export const DEFAULT_CLIPPER_CONFIG: ClipperConfig = {
    speed: 1.0,
    reframe: {
        mode: 'original',
        cropX: 0.5,
        cropY: 0.5,
        zoom: 1.0,
        splitRatio: 0.5,
        topCamera: {
            cropX: 0.25,
            cropY: 0.5,
            zoom: 1.0,
        },
        bottomCamera: {
            cropX: 0.75,
            cropY: 0.5,
            zoom: 1.0,
        },
        keyframes: [],
    },
    branding: {
        hookEnabled: false,
        hookText: '',
        hookStyle: 'bold-pill',
        hookDurationSeconds: 4,
        watermarkText: '',
        watermarkPosition: 'top-right',
        watermarkOpacity: 0.8,
        progressBarEnabled: false,
        progressBarColor: '#6366F1',
        progressBarPosition: 'bottom',
        punchInEnabled: false,
        punchInIntervalSeconds: 5,
        punchInScale: 1.1,
    },
    audioMix: {
        bgmVolume: 0.2,
        bgmDucking: true,
        bgmFadeSeconds: 1.0,
    },
};

export interface CompiledRenderPlan {
    profile: ResolvedExportProfile;
    filterComplex: string;
    audioArgs: string[];
    textFiles: Array<{ filename: string; content: string }>;
    assContent: string | null;
    effectiveDurationSeconds: number;
    usesSecondaryVideo: boolean;
}

/**
 * Menggabungkan objek clipper_config secara bertingkat dengan nilai default aman.
 */
export function mergeClipperConfig(
    base?: Partial<ClipperConfig> | null,
    patch?: Partial<ClipperConfig> | null
): ClipperConfig {
    const first = applyClipperPatch(DEFAULT_CLIPPER_CONFIG, base);
    return applyClipperPatch(first, patch);
}

function applyClipperPatch(current: ClipperConfig, patch?: Partial<ClipperConfig> | null): ClipperConfig {
    if (!patch) {
        return {
            speed: current.speed,
            reframe: {
                ...current.reframe,
                topCamera: { ...current.reframe.topCamera },
                bottomCamera: { ...current.reframe.bottomCamera },
                keyframes: [...current.reframe.keyframes],
            },
            branding: { ...current.branding },
            audioMix: { ...current.audioMix },
        };
    }

    const rawSpeed = patch.speed ?? current.speed;
    const clampedSpeed =
        Math.round(Math.min(2.0, Math.max(0.5, Number.isFinite(rawSpeed) ? rawSpeed : 1.0)) * 100) / 100;

    return {
        speed: clampedSpeed,
        reframe: normalizeReframeConfig({
            ...current.reframe,
            ...patch.reframe,
            topCamera: {
                ...current.reframe.topCamera,
                ...patch.reframe?.topCamera,
            },
            bottomCamera: {
                ...current.reframe.bottomCamera,
                ...patch.reframe?.bottomCamera,
            },
            keyframes: Array.isArray(patch.reframe?.keyframes)
                ? patch.reframe.keyframes.map((kf) => ({ ...kf }))
                : [...current.reframe.keyframes],
        }),
        branding: {
            ...current.branding,
            ...patch.branding,
        },
        audioMix: {
            ...current.audioMix,
            ...patch.audioMix,
        },
    };
}

/**
 * Membangun tahap filter percepatan klip (setpts + atempo) bila speed != 1.0x.
 */
export function buildSpeedFilterStages(
    speed: number,
    hasAudio: boolean
): { videoFilter: string | null; audioFilter: string | null } {
    const safeSpeed =
        Math.round(Math.min(2.0, Math.max(0.5, Number.isFinite(speed) ? speed : 1.0)) * 100) / 100;

    if (Math.abs(safeSpeed - 1.0) < 0.01) {
        return { videoFilter: null, audioFilter: null };
    }

    const factor = safeSpeed.toFixed(3);
    return {
        videoFilter: `setpts=PTS/${factor}`,
        audioFilter: hasAudio ? `atempo=${factor}` : null,
    };
}

/**
 * Membangun filter drawbox animasi Retention Progress Bar 0% -> 100%.
 */
export function buildProgressBarFilter(
    bar: ProgressBarSpec,
    durationSeconds: number,
    _width: number,
    height: number
): string | null {
    if (!bar.enabled || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        return null;
    }

    const safeDur = Math.max(0.1, durationSeconds).toFixed(3);
    const barHeight = Math.max(4, Math.min(12, Math.round((height || 720) * 0.008)));
    const yExpr = bar.position === 'top' ? '0' : `ih-${barHeight}`;
    const trimmedColor = bar.color.trim();
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(trimmedColor) ? trimmedColor.toUpperCase() : '#6366F1';

    return `drawbox=x=0:y=${yExpr}:w='iw*min(1,t/${safeDur})':h=${barHeight}:color=${safeColor}@0.95:t=fill`;
}

/**
 * Mengompilasi seluruh stage efek Clipper menjadi satu filter_complex + argumen audio FFmpeg terpadu.
 */
export function compileClipperRenderPlan(spec: ClipperRenderSpec): CompiledRenderPlan {
    const clipper = mergeClipperConfig(spec.clipperConfig);
    const effectiveMode: ReframeLayoutMode =
        spec.clipperConfig?.reframe?.mode ?? spec.exportOptions.aspectRatio;
    const effectiveReframe: ReframeConfig = normalizeReframeConfig({
        ...clipper.reframe,
        mode: effectiveMode,
    });
    const profile = resolveExportProfile(spec.sourceWidth, spec.sourceHeight, {
        ...spec.exportOptions,
        aspectRatio: effectiveMode,
    });
    const speedStages = buildSpeedFilterStages(clipper.speed, spec.hasAudio);
    const speedMultiplier = speedStages.videoFilter ? clipper.speed : 1.0;
    const effectiveDurationSeconds = spec.durationSeconds > 0 ? spec.durationSeconds / speedMultiplier : 0;

    const filterStages: string[] = [];
    let reframeInputPad = '0:v';

    if (speedStages.videoFilter) {
        filterStages.push(`[0:v]${speedStages.videoFilter}[v_timed]`);
        reframeInputPad = 'v_timed';
    }

    filterStages.push(
        buildReframeTransformGraph({
            inputPad: reframeInputPad,
            sourceWidth: spec.sourceWidth,
            sourceHeight: spec.sourceHeight,
            profile,
            reframe: effectiveReframe,
            speedMultiplier,
            effectiveDurationSeconds,
            secondarySourceWidth: spec.secondaryVideo?.width,
            secondarySourceHeight: spec.secondaryVideo?.height,
        })
    );

    const progressFilter = buildProgressBarFilter(
        {
            enabled: clipper.branding.progressBarEnabled,
            color: clipper.branding.progressBarColor,
            position: clipper.branding.progressBarPosition,
        },
        effectiveDurationSeconds,
        profile.width,
        profile.height
    );

    let subInputPad = spec.subtitleFilterInputPad ?? 'reframed';
    if (progressFilter) {
        filterStages.push(`[${subInputPad}]${progressFilter}[v_pre_sub]`);
        subInputPad = 'v_pre_sub';
    }

    let assContent: string | null = null;
    let textFiles: Array<{ filename: string; content: string }> = [];
    const timedSegments = scaleSegmentsForSpeed(spec.segments, speedMultiplier);

    if (spec.supportsAss) {
        assContent = buildAssContent(timedSegments, spec.style, profile.width, profile.height);
        filterStages.push(`[${subInputPad}]ass=subs.ass:fontsdir=/fonts[outv]`);
    } else {
        const drawtext = buildDrawtextFilterScript(
            timedSegments,
            spec.style,
            profile.width,
            profile.height,
            subInputPad
        );
        textFiles = drawtext.textFiles;
        filterStages.push(drawtext.filterScript);
    }

    let audioArgs: string[] = [];
    if (spec.hasAudio) {
        const audioFilters: string[] = [];
        if (speedStages.audioFilter) {
            audioFilters.push(speedStages.audioFilter);
        }
        if (spec.exportOptions.normalizeAudio && spec.supportsLoudnorm) {
            audioFilters.push('loudnorm=I=-14:TP=-1.5:LRA=11');
        }

        if (audioFilters.length > 0) {
            audioArgs = [
                '-map',
                '0:a',
                '-af',
                audioFilters.join(','),
                '-c:a',
                'aac',
                '-b:a',
                profile.audioBitrate,
            ];
        } else {
            audioArgs = ['-map', '0:a', '-c:a', 'copy'];
        }
    }

    return {
        profile,
        filterComplex: filterStages.join(';'),
        audioArgs,
        textFiles,
        assContent,
        effectiveDurationSeconds,
        usesSecondaryVideo: effectiveMode === 'dual-video',
    };
}

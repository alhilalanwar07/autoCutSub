import { normalizeAudioMixConfig, normalizeBrandingConfig } from '../overlays/overlayCanvasRenderer';
import { buildReframeTransformGraph, clamp, normalizeReframeConfig, toEven } from '../reframe/reframeMath';
import { buildAssContent, buildDrawtextFilterScript } from '../subtitles/assBuilder';
import { scaleSegmentsForSpeed } from '../subtitles/textCutMapper';
import type {
    AudioMixConfig,
    BrandingConfig,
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
    usesHookOverlay: boolean;
    usesWatermarkOverlay: boolean;
    usesBgmAudio: boolean;
}

export interface BgmAudioFilterParams {
    bgmInputIndex: number;
    hasMainAudio: boolean;
    speedAudioFilter: string | null;
    audioMix: AudioMixConfig;
    effectiveDurationSeconds: number;
    normalizeAudio: boolean;
    supportsLoudnorm: boolean;
    supportsSidechainCompress: boolean;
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
        branding: normalizeBrandingConfig({
            ...current.branding,
            ...patch.branding,
        }),
        audioMix: normalizeAudioMixConfig({
            ...current.audioMix,
            ...patch.audioMix,
        }),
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
 * Membangun tahap Stage 3 Dynamic Motion: Stepped Auto Zoom Punch-In setiap interval detik.
 */
export function buildPunchInFilterGraph(
    inputPad: string,
    outputPad: string,
    width: number,
    height: number,
    branding: BrandingConfig
): string | null {
    if (!branding.punchInEnabled) {
        return null;
    }

    const scale = clamp(branding.punchInScale, 1.02, 1.3);
    const interval = clamp(branding.punchInIntervalSeconds, 2, 30);
    const safeW = toEven(Math.max(320, width || 1280));
    const safeH = toEven(Math.max(240, height || 720));
    const cropW = Math.min(safeW, toEven(safeW / scale));
    const cropH = Math.min(safeH, toEven(safeH / scale));
    const cropX = Math.floor((safeW - cropW) / 2);
    const cropY = Math.floor((safeH - cropH) / 2);

    return `[${inputPad}]split=2[pi_norm][pi_src];[pi_src]crop=${cropW}:${cropH}:${cropX}:${cropY},scale=${safeW}:${safeH}:flags=lanczos,setsar=1[pi_zoom];[pi_norm][pi_zoom]overlay=0:0:enable='mod(floor(t/${interval.toFixed(3)}),2)'[${outputPad}]`;
}

/**
 * Membangun tahap Stage 5 Audio Mix: Voice + BGM looping, Fade In/Out, Sidechain Ducking & -14 LUFS.
 */
export function buildBgmAudioFilterGraph(params: BgmAudioFilterParams): string {
    const safeDur = Math.max(
        0.2,
        Number.isFinite(params.effectiveDurationSeconds) && params.effectiveDurationSeconds > 0
            ? params.effectiveDurationSeconds
            : 1
    );
    const vol = clamp(params.audioMix.bgmVolume, 0, 1);
    const maxFade = Math.max(0, safeDur / 2 - 0.05);
    const fadeDur = clamp(params.audioMix.bgmFadeSeconds, 0, Math.min(5, maxFade));
    const bgmChain = [`atrim=0:${safeDur.toFixed(3)}`, 'asetpts=PTS-STARTPTS', `volume=${vol.toFixed(3)}`];

    if (fadeDur >= 0.1 && safeDur > 0.25) {
        const fadeOutStart = Math.max(0, safeDur - fadeDur);
        bgmChain.push(`afade=t=in:st=0:d=${fadeDur.toFixed(3)}`);
        bgmChain.push(`afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${fadeDur.toFixed(3)}`);
    }

    const wantsLoudnorm = params.normalizeAudio && params.supportsLoudnorm;

    if (!params.hasMainAudio) {
        if (wantsLoudnorm) {
            return `[${params.bgmInputIndex}:a]${bgmChain.join(',')},loudnorm=I=-14:TP=-1.5:LRA=11[outa]`;
        }
        return `[${params.bgmInputIndex}:a]${bgmChain.join(',')}[outa]`;
    }

    const stages: string[] = [`[${params.bgmInputIndex}:a]${bgmChain.join(',')}[bgm_ready]`];
    const useDucking = params.audioMix.bgmDucking && params.supportsSidechainCompress;
    const voicePrefix = params.speedAudioFilter ? `${params.speedAudioFilter},` : '';
    const mixTarget = wantsLoudnorm ? '[a_mixed]' : '[outa]';

    if (useDucking) {
        stages.push(`[0:a]${voicePrefix}asplit=2[voice_main][voice_sc]`);
        stages.push(
            '[bgm_ready][voice_sc]sidechaincompress=threshold=0.04:ratio=6:attack=25:release=320[bgm_ducked]'
        );
        stages.push(
            `[voice_main][bgm_ducked]amix=inputs=2:duration=first:dropout_transition=2:normalize=0${mixTarget}`
        );
    } else {
        if (params.speedAudioFilter) {
            stages.push(`[0:a]${params.speedAudioFilter}[voice_main]`);
        }
        const voicePad = params.speedAudioFilter ? '[voice_main]' : '[0:a]';
        stages.push(
            `${voicePad}[bgm_ready]amix=inputs=2:duration=first:dropout_transition=2:normalize=0${mixTarget}`
        );
    }

    if (wantsLoudnorm) {
        stages.push('[a_mixed]loudnorm=I=-14:TP=-1.5:LRA=11[outa]');
    }

    return stages.join(';');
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

    let nextInputIdx = 1;
    const usesSecondaryVideo = effectiveMode === 'dual-video';
    if (usesSecondaryVideo) {
        nextInputIdx += 1;
    }
    const usesHookOverlay =
        Boolean(spec.hasHookOverlay) &&
        clipper.branding.hookEnabled &&
        clipper.branding.hookText.trim() !== '';
    const hookInputIndex = usesHookOverlay ? nextInputIdx++ : -1;
    const usesWatermarkOverlay = Boolean(spec.hasWatermarkOverlay);
    const watermarkInputIndex = usesWatermarkOverlay ? nextInputIdx++ : -1;
    const usesBgmAudio = Boolean(spec.hasBgmAudio);
    const bgmInputIndex = usesBgmAudio ? nextInputIdx++ : -1;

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

    let currentVideoPad = spec.subtitleFilterInputPad ?? 'reframed';

    const punchInGraph = buildPunchInFilterGraph(
        currentVideoPad,
        'v_punch',
        profile.width,
        profile.height,
        clipper.branding
    );
    if (punchInGraph) {
        filterStages.push(punchInGraph);
        currentVideoPad = 'v_punch';
    }

    if (usesHookOverlay) {
        const hookDur = clipper.branding.hookDurationSeconds;
        const enableClause = hookDur > 0 ? `:enable='lte(t,${hookDur.toFixed(3)})'` : '';
        filterStages.push(`[${currentVideoPad}][${hookInputIndex}:v]overlay=0:0${enableClause}[v_hook]`);
        currentVideoPad = 'v_hook';
    }

    if (usesWatermarkOverlay) {
        filterStages.push(`[${currentVideoPad}][${watermarkInputIndex}:v]overlay=0:0[v_wm]`);
        currentVideoPad = 'v_wm';
    }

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

    if (progressFilter) {
        filterStages.push(`[${currentVideoPad}]${progressFilter}[v_pre_sub]`);
        currentVideoPad = 'v_pre_sub';
    }

    let assContent: string | null = null;
    let textFiles: Array<{ filename: string; content: string }> = [];
    const timedSegments = scaleSegmentsForSpeed(spec.segments, speedMultiplier);

    if (spec.supportsAss) {
        assContent = buildAssContent(timedSegments, spec.style, profile.width, profile.height);
        filterStages.push(`[${currentVideoPad}]ass=subs.ass:fontsdir=/fonts[outv]`);
    } else {
        const drawtext = buildDrawtextFilterScript(
            timedSegments,
            spec.style,
            profile.width,
            profile.height,
            currentVideoPad
        );
        textFiles = drawtext.textFiles;
        filterStages.push(drawtext.filterScript);
    }

    let audioArgs: string[] = [];
    if (usesBgmAudio) {
        filterStages.push(
            buildBgmAudioFilterGraph({
                bgmInputIndex,
                hasMainAudio: spec.hasAudio,
                speedAudioFilter: speedStages.audioFilter,
                audioMix: clipper.audioMix,
                effectiveDurationSeconds,
                normalizeAudio: spec.exportOptions.normalizeAudio,
                supportsLoudnorm: spec.supportsLoudnorm,
                supportsSidechainCompress: Boolean(spec.supportsSidechainCompress),
            })
        );
        audioArgs = ['-map', '[outa]', '-c:a', 'aac', '-b:a', profile.audioBitrate];
    } else if (spec.hasAudio) {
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
        usesSecondaryVideo,
        usesHookOverlay,
        usesWatermarkOverlay,
        usesBgmAudio,
    };
}

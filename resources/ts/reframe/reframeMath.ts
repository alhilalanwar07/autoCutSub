import {
    isExportAspectRatio,
    type CameraBox,
    type CameraKeyframe,
    type ReframeConfig,
} from '../types/clipper';
import { buildVideoTransformGraph, type ResolvedExportProfile } from '../workers/exportOptions';

export interface SourceCropRect {
    x: number;
    y: number;
    w: number;
    h: number;
    maxX: number;
    maxY: number;
}

export interface SplitPanelHeights {
    topHeight: number;
    bottomHeight: number;
}

export interface ReframeTransformParams {
    inputPad: string;
    sourceWidth: number;
    sourceHeight: number;
    profile: ResolvedExportProfile;
    reframe: ReframeConfig;
    speedMultiplier: number;
    effectiveDurationSeconds: number;
    secondarySourceWidth?: number;
    secondarySourceHeight?: number;
}

const DEFAULT_CAMERA: CameraBox = {
    cropX: 0.5,
    cropY: 0.5,
    zoom: 1.0,
};

const DEFAULT_TOP_CAMERA: CameraBox = {
    cropX: 0.25,
    cropY: 0.5,
    zoom: 1.0,
};

const DEFAULT_BOTTOM_CAMERA: CameraBox = {
    cropX: 0.75,
    cropY: 0.5,
    zoom: 1.0,
};

export function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) {
        return min;
    }
    return Math.min(max, Math.max(min, value));
}

export function toEven(value: number): number {
    const safe = Number.isFinite(value) ? value : 2;
    return Math.max(2, Math.round(safe / 2) * 2);
}

/**
 * Menormalkan kotak kamera (cropX, cropY ∈ [0,1], zoom ∈ [1.0, 3.0]).
 */
export function normalizeCameraBox(
    box?: Partial<CameraBox> | null,
    fallback: CameraBox = DEFAULT_CAMERA
): CameraBox {
    const rawX = box?.cropX ?? fallback.cropX;
    const rawY = box?.cropY ?? fallback.cropY;
    const rawZoom = box?.zoom ?? fallback.zoom;

    return {
        cropX: Math.round(clamp(Number.isFinite(rawX) ? rawX : fallback.cropX, 0, 1) * 10000) / 10000,
        cropY: Math.round(clamp(Number.isFinite(rawY) ? rawY : fallback.cropY, 0, 1) * 10000) / 10000,
        zoom: Math.round(clamp(Number.isFinite(rawZoom) ? rawZoom : fallback.zoom, 1.0, 3.0) * 100) / 100,
    };
}

/**
 * Menormalkan daftar keyframe kamera: urut waktu naik, dedup 0.05s, dan dibatasi 20 keyframe.
 */
export function normalizeCameraKeyframes(keyframes?: CameraKeyframe[] | null): CameraKeyframe[] {
    if (!Array.isArray(keyframes) || keyframes.length === 0) {
        return [];
    }

    const indexed = keyframes
        .filter((kf) => kf && typeof kf === 'object')
        .map((kf, origIdx) => {
            const safeTime =
                Math.round(clamp(Number.isFinite(kf.time) ? kf.time : 0, 0, 86400) * 1000) / 1000;
            const normalizedBox = normalizeCameraBox(kf);
            return {
                origIdx,
                frame: {
                    time: safeTime,
                    ...normalizedBox,
                },
            };
        });

    indexed.sort((a, b) => a.frame.time - b.frame.time || a.origIdx - b.origIdx);

    const deduped: CameraKeyframe[] = [];
    for (const item of indexed) {
        const last = deduped[deduped.length - 1];
        if (last && Math.abs(item.frame.time - last.time) < 0.05) {
            deduped[deduped.length - 1] = item.frame;
        } else {
            deduped.push(item.frame);
        }
    }

    return deduped.slice(0, 20);
}

/**
 * Menormalkan seluruh konfigurasi reframe proyek atau klip ke rentang nilai valid.
 */
export function normalizeReframeConfig(reframe?: Partial<ReframeConfig> | null): ReframeConfig {
    const rawMode = reframe?.mode ?? 'original';
    const mode = typeof rawMode === 'string' && isExportAspectRatio(rawMode) ? rawMode : 'original';
    const baseCamera = normalizeCameraBox(reframe, DEFAULT_CAMERA);
    const rawSplit = reframe?.splitRatio ?? 0.5;
    const splitRatio = Math.round(clamp(Number.isFinite(rawSplit) ? rawSplit : 0.5, 0.3, 0.7) * 100) / 100;

    return {
        mode,
        ...baseCamera,
        splitRatio,
        topCamera: normalizeCameraBox(reframe?.topCamera, DEFAULT_TOP_CAMERA),
        bottomCamera: normalizeCameraBox(reframe?.bottomCamera, DEFAULT_BOTTOM_CAMERA),
        keyframes: normalizeCameraKeyframes(reframe?.keyframes),
    };
}

/**
 * Menghitung tinggi genap untuk panel atas dan bawah pada mode split-screen.
 */
export function computeSplitPanelHeights(outputHeight: number, splitRatio: number): SplitPanelHeights {
    const safeOutH = toEven(Math.max(240, outputHeight || 1280));
    const clampedRatio = clamp(Number.isFinite(splitRatio) ? splitRatio : 0.5, 0.3, 0.7);
    const topHeight = toEven(clamp(Math.round(safeOutH * clampedRatio), 120, safeOutH - 120));

    return {
        topHeight,
        bottomHeight: safeOutH - topHeight,
    };
}

/**
 * Menghitung persegi panjang crop sumber (pixel genap) yang sesuai koordinat kamera dan zoom.
 */
export function computeSourceCropRect(
    srcW: number,
    srcH: number,
    targetW: number,
    targetH: number,
    camera: CameraBox
): SourceCropRect {
    const safeSrcW = toEven(Math.max(2, srcW || 1280));
    const safeSrcH = toEven(Math.max(2, srcH || 720));
    const targetAspect = Math.max(0.1, targetW || 1) / Math.max(0.1, targetH || 1);
    const srcAspect = safeSrcW / safeSrcH;

    let baseW: number;
    let baseH: number;
    if (srcAspect > targetAspect) {
        baseH = safeSrcH;
        baseW = safeSrcH * targetAspect;
    } else {
        baseW = safeSrcW;
        baseH = safeSrcW / targetAspect;
    }

    const zoom = clamp(Number.isFinite(camera.zoom) ? camera.zoom : 1.0, 1.0, 3.0);
    const w = Math.min(safeSrcW, toEven(Math.max(2, baseW / zoom)));
    const h = Math.min(safeSrcH, toEven(Math.max(2, baseH / zoom)));
    const maxX = Math.max(0, safeSrcW - w);
    const maxY = Math.max(0, safeSrcH - h);
    const x = Math.round(clamp(Number.isFinite(camera.cropX) ? camera.cropX : 0.5, 0, 1) * maxX);
    const y = Math.round(clamp(Number.isFinite(camera.cropY) ? camera.cropY : 0.5, 0, 1) * maxY);

    return { x, y, w, h, maxX, maxY };
}

/**
 * Menghasilkan CSS inline persis-pixel untuk preview elemen <video> di viewport crop WYSIWYG.
 */
export function computePreviewVideoStyle(
    srcW: number,
    srcH: number,
    targetW: number,
    targetH: number,
    camera: CameraBox
): Record<string, string> {
    const safeSrcW = toEven(Math.max(2, srcW || 1280));
    const safeSrcH = toEven(Math.max(2, srcH || 720));
    const rect = computeSourceCropRect(safeSrcW, safeSrcH, targetW, targetH, camera);

    const leftPct = rect.x === 0 ? '0%' : `-${((rect.x / rect.w) * 100).toFixed(3)}%`;
    const topPct = rect.y === 0 ? '0%' : `-${((rect.y / rect.h) * 100).toFixed(3)}%`;

    return {
        position: 'absolute',
        left: leftPct,
        top: topPct,
        width: `${((safeSrcW / rect.w) * 100).toFixed(3)}%`,
        height: `${((safeSrcH / rect.h) * 100).toFixed(3)}%`,
        maxWidth: 'none',
        maxHeight: 'none',
        objectFit: 'fill',
    };
}

/**
 * Mengonversi delta pointer layar (px) menjadi koordinat cropX/cropY terkalibrasi terhadap resolusi sumber.
 */
export function applyPointerDeltaToCamera(
    startCamera: CameraBox,
    deltaClientX: number,
    deltaClientY: number,
    viewportWidthPx: number,
    viewportHeightPx: number,
    srcW: number,
    srcH: number,
    targetW: number,
    targetH: number
): CameraBox {
    const rect = computeSourceCropRect(srcW, srcH, targetW, targetH, startCamera);
    let nextCropX = startCamera.cropX;
    let nextCropY = startCamera.cropY;

    if (viewportWidthPx > 0 && rect.maxX > 0) {
        const deltaSrcX = -(deltaClientX / viewportWidthPx) * rect.w;
        nextCropX = clamp(startCamera.cropX + deltaSrcX / rect.maxX, 0, 1);
    }

    if (viewportHeightPx > 0 && rect.maxY > 0) {
        const deltaSrcY = -(deltaClientY / viewportHeightPx) * rect.h;
        nextCropY = clamp(startCamera.cropY + deltaSrcY / rect.maxY, 0, 1);
    }

    return normalizeCameraBox({
        cropX: nextCropX,
        cropY: nextCropY,
        zoom: startCamera.zoom,
    });
}

/**
 * Mengevaluasi kamera aktif secara stepped pada timestamp tertentu berdasarkan keyframes.
 */
export function evaluateCameraAtTime(reframe: ReframeConfig, timeSeconds: number): CameraBox {
    const base = normalizeCameraBox(reframe, DEFAULT_CAMERA);
    const sorted = normalizeCameraKeyframes(reframe.keyframes);
    if (sorted.length === 0) {
        return base;
    }

    let active = base;
    for (const kf of sorted) {
        if (timeSeconds + 0.0005 >= kf.time) {
            active = {
                cropX: kf.cropX,
                cropY: kf.cropY,
                zoom: kf.zoom,
            };
        } else {
            break;
        }
    }

    return active;
}

/**
 * Menghitung ukuran container frame proporsional terbaik di dalam Monitor stage.
 */
export function computeFitFrameSize(
    stageWidth: number,
    stageHeight: number,
    targetAspect: number
): { width: number; height: number } {
    const safeAspect = clamp(Number.isFinite(targetAspect) ? targetAspect : 9 / 16, 0.1, 4);
    if (
        !Number.isFinite(stageWidth) ||
        !Number.isFinite(stageHeight) ||
        stageWidth <= 0 ||
        stageHeight <= 0
    ) {
        const defaultH = 360;
        return {
            width: Math.max(120, Math.round(defaultH * safeAspect)),
            height: defaultH,
        };
    }

    const availW = Math.max(80, Math.floor(stageWidth));
    const availH = Math.max(80, Math.floor(stageHeight));
    let width: number;
    let height: number;

    if (availW / availH > safeAspect) {
        height = availH;
        width = Math.round(height * safeAspect);
    } else {
        width = availW;
        height = Math.round(width / safeAspect);
    }

    if (availW >= 120 && availH >= 120) {
        width = Math.min(availW, Math.max(120, width));
        height = Math.min(availH, Math.max(120, height));
    }

    return { width, height };
}

/**
 * Membangun ekspresi bertingkat `if(lt(t,T),v0,v1)` FFmpeg untuk perpindahan kamera stepped.
 */
export function buildSteppedNumericExpr(segments: Array<{ start: number; value: number }>): string {
    if (segments.length === 0) {
        return '0';
    }
    if (segments.length === 1) {
        return String(Math.round(segments[0].value));
    }

    let expr = String(Math.round(segments[segments.length - 1].value));
    for (let i = segments.length - 2; i >= 0; i--) {
        const cutoff = Math.max(0, segments[i + 1].start).toFixed(3);
        const val = Math.round(segments[i].value);
        expr = `if(lt(t,${cutoff}),${val},${expr})`;
    }

    return expr;
}

/**
 * Membangun tahap filter_complex Stage 2 (Framing, Keyframe Crop, 2-Speaker, & Dual-Video) menuju [reframed].
 */
export function buildReframeTransformGraph(params: ReframeTransformParams): string {
    const {
        inputPad,
        sourceWidth,
        sourceHeight,
        profile,
        reframe,
        speedMultiplier,
        effectiveDurationSeconds,
        secondarySourceWidth,
        secondarySourceHeight,
    } = params;

    const normalized = normalizeReframeConfig(reframe);
    const mode = normalized.mode;

    if (mode === 'original' || mode === '9:16-blur') {
        return buildVideoTransformGraph(profile, mode).replace('[0:v]', `[${inputPad}]`);
    }

    if (mode === 'dual-speaker') {
        const { topHeight, bottomHeight } = computeSplitPanelHeights(profile.height, normalized.splitRatio);
        const topRect = computeSourceCropRect(
            sourceWidth,
            sourceHeight,
            profile.width,
            topHeight,
            normalized.topCamera
        );
        const botRect = computeSourceCropRect(
            sourceWidth,
            sourceHeight,
            profile.width,
            bottomHeight,
            normalized.bottomCamera
        );

        return `[${inputPad}]split=2[sp_top_src][sp_bot_src];[sp_top_src]crop=${topRect.w}:${topRect.h}:${topRect.x}:${topRect.y},scale=${profile.width}:${topHeight}:flags=lanczos,setsar=1[sp_top];[sp_bot_src]crop=${botRect.w}:${botRect.h}:${botRect.x}:${botRect.y},scale=${profile.width}:${bottomHeight}:flags=lanczos,setsar=1[sp_bot];[sp_top][sp_bot]vstack=inputs=2,setsar=1[reframed]`;
    }

    if (mode === 'dual-video') {
        const { topHeight, bottomHeight } = computeSplitPanelHeights(profile.height, normalized.splitRatio);
        const secW = secondarySourceWidth || 1280;
        const secH = secondarySourceHeight || 720;
        const topRect = computeSourceCropRect(
            sourceWidth,
            sourceHeight,
            profile.width,
            topHeight,
            normalized.topCamera
        );
        const botRect = computeSourceCropRect(
            secW,
            secH,
            profile.width,
            bottomHeight,
            normalized.bottomCamera
        );

        return `[${inputPad}]crop=${topRect.w}:${topRect.h}:${topRect.x}:${topRect.y},scale=${profile.width}:${topHeight}:flags=lanczos,setsar=1[sp_top];[1:v]crop=${botRect.w}:${botRect.h}:${botRect.x}:${botRect.y},scale=${profile.width}:${bottomHeight}:flags=lanczos,setsar=1[sp_bot];[sp_top][sp_bot]vstack=inputs=2:shortest=1,setsar=1[reframed]`;
    }

    // 9:16-crop atau 1:1-crop (mendukung custom pan/zoom + stepped keyframes)
    const safeSpeed = clamp(Number.isFinite(speedMultiplier) ? speedMultiplier : 1.0, 0.5, 2.0);
    const segments: Array<{ start: number; camera: CameraBox }> = [
        {
            start: 0,
            camera: normalizeCameraBox(normalized),
        },
    ];

    for (const kf of normalized.keyframes) {
        const effTime = Math.round((kf.time / safeSpeed) * 1000) / 1000;
        if (effectiveDurationSeconds > 0 && effTime >= effectiveDurationSeconds - 0.05) {
            continue;
        }
        const cam: CameraBox = { cropX: kf.cropX, cropY: kf.cropY, zoom: kf.zoom };
        if (effTime <= 0.02) {
            segments[0].camera = cam;
            continue;
        }
        const last = segments[segments.length - 1];
        if (Math.abs(effTime - last.start) < 0.05) {
            last.camera = cam;
        } else {
            segments.push({ start: effTime, camera: cam });
        }
    }

    const firstCam = segments[0].camera;
    const isCenterDefault =
        segments.length === 1 &&
        Math.abs(firstCam.cropX - 0.5) < 0.005 &&
        Math.abs(firstCam.cropY - 0.5) < 0.005 &&
        Math.abs(firstCam.zoom - 1.0) < 0.01;

    if (isCenterDefault) {
        return buildVideoTransformGraph(profile, mode).replace('[0:v]', `[${inputPad}]`);
    }

    if (segments.length === 1) {
        const rect = computeSourceCropRect(
            sourceWidth,
            sourceHeight,
            profile.width,
            profile.height,
            firstCam
        );
        return `[${inputPad}]crop=${rect.w}:${rect.h}:${rect.x}:${rect.y},scale=${profile.width}:${profile.height}:flags=lanczos,setsar=1[reframed]`;
    }

    const uniformZoom = segments.every((seg) => Math.abs(seg.camera.zoom - firstCam.zoom) < 0.01);
    const rects = segments.map((seg) =>
        computeSourceCropRect(sourceWidth, sourceHeight, profile.width, profile.height, seg.camera)
    );

    if (uniformZoom) {
        const w = rects[0].w;
        const h = rects[0].h;
        const xExpr = buildSteppedNumericExpr(
            segments.map((seg, i) => ({ start: seg.start, value: rects[i].x }))
        );
        const yExpr = buildSteppedNumericExpr(
            segments.map((seg, i) => ({ start: seg.start, value: rects[i].y }))
        );

        return `[${inputPad}]crop=${w}:${h}:x='${xExpr}':y='${yExpr}',scale=${profile.width}:${profile.height}:flags=lanczos,setsar=1[reframed]`;
    }

    const n = segments.length;
    const splitPads = Array.from({ length: n }, (_, i) => `[rk_src_${i}]`).join('');
    const parts: string[] = [`[${inputPad}]split=${n}${splitPads}`];
    const concatPads: string[] = [];

    segments.forEach((seg, i) => {
        const rect = rects[i];
        const trimClause =
            i < n - 1
                ? `trim=start=${seg.start.toFixed(3)}:end=${segments[i + 1].start.toFixed(3)}`
                : `trim=start=${seg.start.toFixed(3)}`;
        parts.push(
            `[rk_src_${i}]${trimClause},setpts=PTS-STARTPTS,crop=${rect.w}:${rect.h}:${rect.x}:${rect.y},scale=${profile.width}:${profile.height}:flags=lanczos,setsar=1[rk_${i}]`
        );
        concatPads.push(`[rk_${i}]`);
    });

    parts.push(`${concatPads.join('')}concat=n=${n}:v=1:a=0,setsar=1[reframed]`);
    return parts.join(';');
}

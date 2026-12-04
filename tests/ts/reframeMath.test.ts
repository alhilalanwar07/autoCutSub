import { describe, expect, it } from 'vitest';
import {
    applyPointerDeltaToCamera,
    buildReframeTransformGraph,
    buildSteppedNumericExpr,
    computePreviewVideoStyle,
    computeSourceCropRect,
    computeSplitPanelHeights,
    evaluateCameraAtTime,
    normalizeReframeConfig,
} from '../../resources/ts/reframe/reframeMath';
import { resolveExportProfile } from '../../resources/ts/workers/exportOptions';

describe('reframeMath & WYSIWYG split-screen compiler', () => {
    it('normalizeReframeConfig melakukan clamping batas aman serta mengurutkan & dedup keyframe', () => {
        const normalized = normalizeReframeConfig({
            mode: 'invalid-mode' as never,
            cropX: -0.5,
            cropY: 1.8,
            zoom: 5.0,
            splitRatio: 0.9,
            topCamera: { cropX: 0.15, cropY: 0.5, zoom: 0.2 },
            bottomCamera: { cropX: 0.85, cropY: 0.5, zoom: 2.0 },
            keyframes: [
                { time: 12.0, cropX: 0.85, cropY: 0.5, zoom: 1.2 },
                { time: 5.0, cropX: 0.15, cropY: 0.5, zoom: 1.0 },
                { time: 5.02, cropX: 0.35, cropY: 0.4, zoom: 1.1 },
            ],
        });

        expect(normalized.mode).toBe('original');
        expect(normalized.cropX).toBe(0);
        expect(normalized.cropY).toBe(1);
        expect(normalized.zoom).toBe(3);
        expect(normalized.splitRatio).toBe(0.7);
        expect(normalized.topCamera.zoom).toBe(1);
        expect(normalized.bottomCamera.zoom).toBe(2);
        expect(normalized.keyframes).toEqual([
            { time: 5.02, cropX: 0.35, cropY: 0.4, zoom: 1.1 },
            { time: 12.0, cropX: 0.85, cropY: 0.5, zoom: 1.2 },
        ]);
    });

    it('computeSourceCropRect dan computePreviewVideoStyle menghitung persegi crop genap dan CSS WYSIWYG akurat', () => {
        const leftRect = computeSourceCropRect(1920, 1080, 1080, 1920, { cropX: 0, cropY: 0.5, zoom: 1 });
        expect(leftRect).toEqual({ x: 0, y: 0, w: 608, h: 1080, maxX: 1312, maxY: 0 });

        const rightRect = computeSourceCropRect(1920, 1080, 1080, 1920, { cropX: 1, cropY: 0.5, zoom: 1 });
        expect(rightRect).toEqual({ x: 1312, y: 0, w: 608, h: 1080, maxX: 1312, maxY: 0 });

        const zoomedRect = computeSourceCropRect(1920, 1080, 1080, 1920, { cropX: 0.5, cropY: 0.5, zoom: 2 });
        expect(zoomedRect).toEqual({ x: 808, y: 270, w: 304, h: 540, maxX: 1616, maxY: 540 });

        const css = computePreviewVideoStyle(1920, 1080, 1080, 1920, { cropX: 1, cropY: 0.5, zoom: 1 });
        expect(css.position).toBe('absolute');
        expect(css.top).toBe('0%');
        expect(Number.parseFloat(css.left)).toBeCloseTo(-215.789, 2);
        expect(Number.parseFloat(css.width)).toBeCloseTo(315.789, 2);
        expect(css.height).toBe('100.000%');
    });

    it('applyPointerDeltaToCamera mengonversi tarikan pointer layar menjadi pan terkalibrasi', () => {
        // Seret gambar ke kanan (+90px di viewport selebar 180px): titik crop geser ke kiri (~0.5 -> ~0.27)
        const pannedLeft = applyPointerDeltaToCamera(
            { cropX: 0.5, cropY: 0.5, zoom: 1.0 },
            90,
            0,
            180,
            320,
            1920,
            1080,
            1080,
            1920
        );
        expect(pannedLeft.cropX).toBeLessThan(0.5);
        expect(pannedLeft.cropX).toBeCloseTo(0.2683, 3);

        // Clamp aman saat diseret jauh keluar batas
        const clampedRight = applyPointerDeltaToCamera(
            { cropX: 0.5, cropY: 0.5, zoom: 1.0 },
            -9999,
            0,
            180,
            320,
            1920,
            1080,
            1080,
            1920
        );
        expect(clampedRight.cropX).toBe(1);
    });

    it('evaluateCameraAtTime mengembalikan transisi kamera stepped yang akurat', () => {
        const cfg = normalizeReframeConfig({
            mode: '9:16-crop',
            cropX: 0.5,
            cropY: 0.5,
            zoom: 1.0,
            keyframes: [
                { time: 6, cropX: 0.15, cropY: 0.5, zoom: 1.0 },
                { time: 14, cropX: 0.85, cropY: 0.4, zoom: 1.3 },
            ],
        });

        expect(evaluateCameraAtTime(cfg, 2.0)).toEqual({ cropX: 0.5, cropY: 0.5, zoom: 1.0 });
        expect(evaluateCameraAtTime(cfg, 6.0)).toEqual({ cropX: 0.15, cropY: 0.5, zoom: 1.0 });
        expect(evaluateCameraAtTime(cfg, 10.5)).toEqual({ cropX: 0.15, cropY: 0.5, zoom: 1.0 });
        expect(evaluateCameraAtTime(cfg, 14.0)).toEqual({ cropX: 0.85, cropY: 0.4, zoom: 1.3 });
    });

    it('buildReframeTransformGraph menghasilkan filtergraph presisi untuk crop, keyframes, 2-speaker, dan dual-video', () => {
        const cropProfile = resolveExportProfile(1920, 1080, {
            quality: 'standard',
            aspectRatio: '9:16-crop',
            normalizeAudio: false,
        });

        // 1. Center default fast path
        const centerGraph = buildReframeTransformGraph({
            inputPad: '0:v',
            sourceWidth: 1920,
            sourceHeight: 1080,
            profile: cropProfile,
            reframe: normalizeReframeConfig({ mode: '9:16-crop' }),
            speedMultiplier: 1.0,
            effectiveDurationSeconds: 20,
        });
        expect(centerGraph).toBe(
            '[0:v]scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1[reframed]'
        );

        // 2. Custom pan kiri statis
        const leftGraph = buildReframeTransformGraph({
            inputPad: '0:v',
            sourceWidth: 1920,
            sourceHeight: 1080,
            profile: cropProfile,
            reframe: normalizeReframeConfig({ mode: '9:16-crop', cropX: 0, cropY: 0.5, zoom: 1.0 }),
            speedMultiplier: 1.0,
            effectiveDurationSeconds: 20,
        });
        expect(leftGraph).toBe('[0:v]crop=608:1080:0:0,scale=1080:1920:flags=lanczos,setsar=1[reframed]');

        // 3. Keyframes zoom seragam terskala terhadap speed 1.25x (t = 12 / 1.25 = 9.600)
        expect(
            buildSteppedNumericExpr([
                { start: 0, value: 0 },
                { start: 9.6, value: 1312 },
            ])
        ).toBe('if(lt(t,9.600),0,1312)');

        const uniformKfGraph = buildReframeTransformGraph({
            inputPad: 'v_timed',
            sourceWidth: 1920,
            sourceHeight: 1080,
            profile: cropProfile,
            reframe: normalizeReframeConfig({
                mode: '9:16-crop',
                cropX: 0,
                keyframes: [{ time: 12, cropX: 1, cropY: 0.5, zoom: 1.0 }],
            }),
            speedMultiplier: 1.25,
            effectiveDurationSeconds: 20,
        });
        expect(uniformKfGraph).toBe(
            "[v_timed]crop=608:1080:x='if(lt(t,9.600),0,1312)':y='if(lt(t,9.600),0,0)',scale=1080:1920:flags=lanczos,setsar=1[reframed]"
        );

        // 4. Keyframes zoom bervariasi memakai split + trim + concat
        const multiZoomGraph = buildReframeTransformGraph({
            inputPad: '0:v',
            sourceWidth: 1920,
            sourceHeight: 1080,
            profile: cropProfile,
            reframe: normalizeReframeConfig({
                mode: '9:16-crop',
                cropX: 0,
                zoom: 1.0,
                keyframes: [{ time: 8, cropX: 0.5, cropY: 0.5, zoom: 2.0 }],
            }),
            speedMultiplier: 1.0,
            effectiveDurationSeconds: 20,
        });
        expect(multiZoomGraph).toContain('[0:v]split=2[rk_src_0][rk_src_1]');
        expect(multiZoomGraph).toContain('trim=start=0.000:end=8.000,setpts=PTS-STARTPTS,crop=608:1080:0:0');
        expect(multiZoomGraph).toContain('trim=start=8.000,setpts=PTS-STARTPTS,crop=304:540:808:270');
        expect(multiZoomGraph).toContain('[rk_0][rk_1]concat=n=2:v=1:a=0,setsar=1[reframed]');

        // 5. Split-Screen Dual-Speaker (60/40)
        const splitProfile = resolveExportProfile(1920, 1080, {
            quality: 'standard',
            aspectRatio: 'dual-speaker',
            normalizeAudio: false,
        });
        expect(computeSplitPanelHeights(splitProfile.height, 0.6)).toEqual({
            topHeight: 1152,
            bottomHeight: 768,
        });
        const dualSpeakerGraph = buildReframeTransformGraph({
            inputPad: '0:v',
            sourceWidth: 1920,
            sourceHeight: 1080,
            profile: splitProfile,
            reframe: normalizeReframeConfig({
                mode: 'dual-speaker',
                splitRatio: 0.6,
                topCamera: { cropX: 0.15, cropY: 0.5, zoom: 1.0 },
                bottomCamera: { cropX: 0.85, cropY: 0.5, zoom: 1.2 },
            }),
            speedMultiplier: 1.0,
            effectiveDurationSeconds: 20,
        });
        expect(dualSpeakerGraph).toContain('[0:v]split=2[sp_top_src][sp_bot_src]');
        expect(dualSpeakerGraph).toContain('scale=1080:1152:flags=lanczos');
        expect(dualSpeakerGraph).toContain('scale=1080:768:flags=lanczos');
        expect(dualSpeakerGraph).toContain('[sp_top][sp_bot]vstack=inputs=2,setsar=1[reframed]');

        // 6. Dual-Video (Panel bawah input [1:v])
        const dualVideoGraph = buildReframeTransformGraph({
            inputPad: '0:v',
            sourceWidth: 1920,
            sourceHeight: 1080,
            profile: splitProfile,
            reframe: normalizeReframeConfig({ mode: 'dual-video', splitRatio: 0.5 }),
            speedMultiplier: 1.0,
            effectiveDurationSeconds: 20,
            secondarySourceWidth: 720,
            secondarySourceHeight: 1280,
        });
        expect(dualVideoGraph).toContain('[1:v]crop=');
        expect(dualVideoGraph).toContain('[sp_top][sp_bot]vstack=inputs=2:shortest=1,setsar=1[reframed]');
    });
});

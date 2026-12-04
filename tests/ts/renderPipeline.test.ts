import { describe, expect, it } from 'vitest';
import { mergeAlpineSlices } from '../../resources/ts/state/slices/alpineSlices';
import { BUILT_IN_STYLE_PRESETS } from '../../resources/ts/subtitles/overlayStyle';
import {
    buildProgressBarFilter,
    buildSpeedFilterStages,
    compileClipperRenderPlan,
    mergeClipperConfig,
} from '../../resources/ts/workers/renderPipeline';

describe('renderPipeline & Alpine slice composition', () => {
    it('mergeClipperConfig menggabungkan patch parsial tanpa menghapus default nested', () => {
        const merged = mergeClipperConfig(null, {
            speed: 1.15,
            reframe: {
                mode: '9:16-blur',
                cropX: 0.35,
                cropY: 0.5,
                zoom: 1.0,
                splitRatio: 0.5,
                topCamera: { cropX: 0.2, cropY: 0.5, zoom: 1.2 },
                bottomCamera: { cropX: 0.75, cropY: 0.5, zoom: 1.0 },
                keyframes: [],
            },
        });

        expect(merged.speed).toBe(1.15);
        expect(merged.reframe.mode).toBe('9:16-blur');
        expect(merged.reframe.topCamera).toEqual({ cropX: 0.2, cropY: 0.5, zoom: 1.2 });
        expect(merged.reframe.bottomCamera).toEqual({ cropX: 0.75, cropY: 0.5, zoom: 1.0 });
        expect(merged.branding.progressBarColor).toBe('#6366F1');
        expect(merged.audioMix.bgmDucking).toBe(true);

        const clamped = mergeClipperConfig(merged, { speed: 5.0 });
        expect(clamped.speed).toBe(2.0);
    });

    it('buildSpeedFilterStages dan buildProgressBarFilter menghasilkan filter yang akurat', () => {
        expect(buildSpeedFilterStages(1.0, true)).toEqual({
            videoFilter: null,
            audioFilter: null,
        });

        expect(buildSpeedFilterStages(1.15, true)).toEqual({
            videoFilter: 'setpts=PTS/1.150',
            audioFilter: 'atempo=1.150',
        });

        expect(buildSpeedFilterStages(1.15, false)).toEqual({
            videoFilter: 'setpts=PTS/1.150',
            audioFilter: null,
        });

        expect(
            buildProgressBarFilter({ enabled: false, color: '#6366F1', position: 'bottom' }, 20, 1080, 1920)
        ).toBeNull();

        const barFilter = buildProgressBarFilter(
            { enabled: true, color: '#34d399', position: 'top' },
            20,
            1080,
            1920
        );
        expect(barFilter).toBe("drawbox=x=0:y=0:w='iw*min(1,t/20.000)':h=12:color=#34D399@0.95:t=fill");
    });

    it('compileClipperRenderPlan merangkai speed, reframe, progress bar, subtitle, dan audio mix', () => {
        const defaultStyle = BUILT_IN_STYLE_PRESETS[0].settings;
        const segments = [{ sequence: 1, start_seconds: 0, end_seconds: 2.5, text: 'Tes clipper' }];

        const complexPlan = compileClipperRenderPlan({
            sourceWidth: 1920,
            sourceHeight: 1080,
            durationSeconds: 23,
            hasAudio: true,
            supportsAss: true,
            supportsLoudnorm: true,
            segments,
            style: defaultStyle,
            exportOptions: {
                quality: 'standard',
                aspectRatio: '9:16-blur',
                normalizeAudio: true,
            },
            clipperConfig: {
                speed: 1.15,
                branding: {
                    ...mergeClipperConfig().branding,
                    progressBarEnabled: true,
                    progressBarColor: '#FACC15',
                    progressBarPosition: 'bottom',
                },
            },
        });

        expect(complexPlan.profile.width).toBe(1080);
        expect(complexPlan.profile.height).toBe(1920);
        expect(complexPlan.effectiveDurationSeconds).toBeCloseTo(20, 4);
        expect(complexPlan.filterComplex).toContain('[0:v]setpts=PTS/1.150[v_timed];[v_timed]split=2');
        expect(complexPlan.filterComplex).toContain('[reframed]drawbox=');
        expect(complexPlan.filterComplex).toContain('[v_pre_sub]ass=subs.ass:fontsdir=/fonts[outv]');
        expect(complexPlan.assContent).toContain('PlayResX: 1080');
        expect(complexPlan.audioArgs).toEqual([
            '-map',
            '0:a',
            '-af',
            'atempo=1.150,loudnorm=I=-14:TP=-1.5:LRA=11',
            '-c:a',
            'aac',
            '-b:a',
            '128k',
        ]);

        const drawtextPlan = compileClipperRenderPlan({
            sourceWidth: 1280,
            sourceHeight: 720,
            durationSeconds: 10,
            hasAudio: false,
            supportsAss: false,
            supportsLoudnorm: false,
            segments,
            style: defaultStyle,
            exportOptions: {
                quality: 'fast',
                aspectRatio: 'original',
                normalizeAudio: true,
            },
        });

        expect(drawtextPlan.assContent).toBeNull();
        expect(drawtextPlan.textFiles).toHaveLength(1);
        expect(drawtextPlan.filterComplex).toContain('[reframed]drawtext=');
        expect(drawtextPlan.audioArgs).toEqual([]);
    });

    it('mergeAlpineSlices menjaga getter tetap reaktif setelah mutasi properti', () => {
        const counterSlice = { count: 3 };
        const doubledSlice: { readonly doubled: number } & ThisType<{ count: number }> = {
            get doubled(): number {
                return this.count * 2;
            },
        };
        const composed = mergeAlpineSlices<{ count: number; readonly doubled: number }>(
            counterSlice,
            doubledSlice
        );

        expect(composed.doubled).toBe(6);
        composed.count = 9;
        expect(composed.doubled).toBe(18);
    });

    it('compileClipperRenderPlan mendukung dual-speaker, dual-video, dan keyframe crop terpadu', () => {
        const defaultStyle = BUILT_IN_STYLE_PRESETS[0].settings;
        const segments = [{ sequence: 1, start_seconds: 0, end_seconds: 2.0, text: 'Halo split' }];

        const dualSpeakerPlan = compileClipperRenderPlan({
            sourceWidth: 1920,
            sourceHeight: 1080,
            durationSeconds: 15,
            hasAudio: true,
            supportsAss: true,
            supportsLoudnorm: false,
            segments,
            style: defaultStyle,
            exportOptions: {
                quality: 'standard',
                aspectRatio: 'dual-speaker',
                normalizeAudio: false,
            },
            clipperConfig: {
                reframe: {
                    mode: 'dual-speaker',
                    cropX: 0.5,
                    cropY: 0.5,
                    zoom: 1.0,
                    splitRatio: 0.6,
                    topCamera: { cropX: 0.2, cropY: 0.5, zoom: 1.0 },
                    bottomCamera: { cropX: 0.8, cropY: 0.5, zoom: 1.1 },
                    keyframes: [],
                },
            },
        });

        expect(dualSpeakerPlan.usesSecondaryVideo).toBe(false);
        expect(dualSpeakerPlan.profile.filenameSuffix).toBe('-9x16-split');
        expect(dualSpeakerPlan.profile.height).toBe(1920);
        expect(dualSpeakerPlan.filterComplex).toContain('vstack=inputs=2,setsar=1[reframed]');

        const dualVideoPlan = compileClipperRenderPlan({
            sourceWidth: 1920,
            sourceHeight: 1080,
            durationSeconds: 15,
            hasAudio: true,
            supportsAss: true,
            supportsLoudnorm: false,
            segments,
            style: defaultStyle,
            exportOptions: {
                quality: 'fast',
                aspectRatio: 'dual-video',
                normalizeAudio: false,
            },
            secondaryVideo: { width: 1280, height: 720 },
        });

        expect(dualVideoPlan.usesSecondaryVideo).toBe(true);
        expect(dualVideoPlan.profile.width).toBe(720);
        expect(dualVideoPlan.profile.height).toBe(1280);
        expect(dualVideoPlan.filterComplex).toContain('[1:v]crop=');
        expect(dualVideoPlan.filterComplex).toContain('vstack=inputs=2:shortest=1,setsar=1[reframed]');

        const keyframeSpeedPlan = compileClipperRenderPlan({
            sourceWidth: 1920,
            sourceHeight: 1080,
            durationSeconds: 20,
            hasAudio: true,
            supportsAss: true,
            supportsLoudnorm: false,
            segments,
            style: defaultStyle,
            exportOptions: {
                quality: 'standard',
                aspectRatio: '9:16-crop',
                normalizeAudio: false,
            },
            clipperConfig: {
                speed: 1.25,
                reframe: {
                    mode: '9:16-crop',
                    cropX: 0,
                    cropY: 0.5,
                    zoom: 1.0,
                    splitRatio: 0.5,
                    topCamera: { cropX: 0.25, cropY: 0.5, zoom: 1.0 },
                    bottomCamera: { cropX: 0.75, cropY: 0.5, zoom: 1.0 },
                    keyframes: [{ time: 10, cropX: 1, cropY: 0.5, zoom: 1.0 }],
                },
            },
        });

        expect(keyframeSpeedPlan.effectiveDurationSeconds).toBeCloseTo(16, 4);
        expect(keyframeSpeedPlan.filterComplex).toContain('[0:v]setpts=PTS/1.250[v_timed]');
        expect(keyframeSpeedPlan.filterComplex).toContain("x='if(lt(t,8.000),0,1312)'");
    });

    it('compileClipperRenderPlan menskalakan timestamp subtitle ASS dan drawtext sesuai speed video', () => {
        const defaultStyle = BUILT_IN_STYLE_PRESETS[0].settings;
        const segments = [{ sequence: 1, start_seconds: 0, end_seconds: 2.5, text: 'Halo cepat' }];

        const assSpedPlan = compileClipperRenderPlan({
            sourceWidth: 1280,
            sourceHeight: 720,
            durationSeconds: 10,
            hasAudio: true,
            supportsAss: true,
            supportsLoudnorm: false,
            segments,
            style: defaultStyle,
            exportOptions: {
                quality: 'standard',
                aspectRatio: 'original',
                normalizeAudio: false,
            },
            clipperConfig: {
                speed: 1.25,
            },
        });

        expect(assSpedPlan.assContent).toContain('0:00:00.00,0:00:02.00');

        const drawtextSpedPlan = compileClipperRenderPlan({
            sourceWidth: 1280,
            sourceHeight: 720,
            durationSeconds: 10,
            hasAudio: false,
            supportsAss: false,
            supportsLoudnorm: false,
            segments,
            style: defaultStyle,
            exportOptions: {
                quality: 'fast',
                aspectRatio: 'original',
                normalizeAudio: false,
            },
            clipperConfig: {
                speed: 1.25,
            },
        });

        expect(drawtextSpedPlan.filterComplex).toContain("enable='between(t,0.000,2.000)'");
    });
});

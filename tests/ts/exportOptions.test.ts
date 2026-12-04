import { describe, expect, it } from 'vitest';
import {
    buildAudioExportArgs,
    buildVideoTransformGraph,
    resolveExportProfile,
} from '../../resources/ts/workers/exportOptions';

describe('exportOptions & FFmpeg reframe builder', () => {
    it('resolveExportProfile menghitung dimensi genap, CRF, dan suffix untuk rasio layar & kualitas', () => {
        // Original fast: downscale 1080p landscape -> 1280x720 CRF 25
        const origFast = resolveExportProfile(1920, 1080, {
            quality: 'fast',
            aspectRatio: 'original',
            normalizeAudio: false,
        });
        expect(origFast).toMatchObject({
            width: 1280,
            height: 720,
            crf: 25,
            preset: 'ultrafast',
            needsScaleOrCrop: true,
            filenameSuffix: '',
        });

        // 9:16 crop standard pada sumber 1080p -> 1080x1920 CRF 22
        const shortsCrop = resolveExportProfile(1920, 1080, {
            quality: 'standard',
            aspectRatio: '9:16-crop',
            normalizeAudio: false,
        });
        expect(shortsCrop).toMatchObject({
            width: 1080,
            height: 1920,
            crf: 22,
            needsScaleOrCrop: true,
            filenameSuffix: '-9x16',
        });

        // 9:16 blur fast -> 720x1280 CRF 25
        const shortsBlurFast = resolveExportProfile(1280, 720, {
            quality: 'fast',
            aspectRatio: '9:16-blur',
            normalizeAudio: false,
        });
        expect(shortsBlurFast).toMatchObject({
            width: 720,
            height: 1280,
            crf: 25,
            filenameSuffix: '-9x16',
        });

        // 1:1 high -> 1080x1080 CRF 18 veryfast
        const squareHigh = resolveExportProfile(1280, 720, {
            quality: 'high',
            aspectRatio: '1:1-crop',
            normalizeAudio: true,
        });
        expect(squareHigh).toMatchObject({
            width: 1080,
            height: 1080,
            crf: 18,
            preset: 'veryfast',
            audioBitrate: '160k',
            filenameSuffix: '-1x1',
        });
    });

    it('buildVideoTransformGraph menghasilkan filter_complex sesuai mode aspect ratio', () => {
        const blurProfile = resolveExportProfile(1920, 1080, {
            quality: 'standard',
            aspectRatio: '9:16-blur',
            normalizeAudio: false,
        });
        const blurGraph = buildVideoTransformGraph(blurProfile, '9:16-blur');
        expect(blurGraph).toContain('[0:v]split=2[bg_src][fg_src]');
        expect(blurGraph).toContain('boxblur=16:2[bg]');
        expect(blurGraph).toContain('overlay=(W-w)/2:(H-h)/2,setsar=1[reframed]');

        const cropProfile = resolveExportProfile(1920, 1080, {
            quality: 'standard',
            aspectRatio: '9:16-crop',
            normalizeAudio: false,
        });
        const cropGraph = buildVideoTransformGraph(cropProfile, '9:16-crop');
        expect(cropGraph).toBe(
            '[0:v]scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1[reframed]'
        );

        const origProfile = resolveExportProfile(1280, 720, {
            quality: 'standard',
            aspectRatio: 'original',
            normalizeAudio: false,
        });
        expect(buildVideoTransformGraph(origProfile, 'original')).toBe('[0:v]setsar=1[reframed]');
    });

    it('buildAudioExportArgs menangani copy, loudnorm, fallback, dan video tanpa audio', () => {
        expect(buildAudioExportArgs(false, true, true, '128k')).toEqual([]);
        expect(buildAudioExportArgs(true, false, true, '128k')).toEqual(['-map', '0:a', '-c:a', 'copy']);
        expect(buildAudioExportArgs(true, true, false, '128k')).toEqual(['-map', '0:a', '-c:a', 'copy']);
        expect(buildAudioExportArgs(true, true, true, '160k')).toEqual([
            '-map',
            '0:a',
            '-af',
            'loudnorm=I=-14:TP=-1.5:LRA=11',
            '-c:a',
            'aac',
            '-b:a',
            '160k',
        ]);
    });
});

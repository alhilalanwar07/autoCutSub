import { describe, expect, it } from 'vitest';
import {
    computeHookBannerLayout,
    computeWatermarkLayout,
    isHookVisibleAtTime,
    isPunchInZoomActive,
    normalizeAudioMixConfig,
    normalizeBrandingConfig,
    wrapOverlayText,
} from '../../resources/ts/overlays/overlayCanvasRenderer';

describe('overlayCanvasRenderer — Hook Banner, Watermark, Punch-In & BGM config', () => {
    it('normalizeBrandingConfig dan normalizeAudioMixConfig menormalkan rentang nilai aman', () => {
        const branding = normalizeBrandingConfig({
            hookEnabled: true,
            hookText: '  3 Kesalahan Fatal Kreator!  ',
            hookStyle: 'invalid' as never,
            hookDurationSeconds: 99,
            watermarkText: '@AutoCutSub',
            watermarkPosition: 'unknown' as never,
            watermarkOpacity: 0.01,
            progressBarEnabled: true,
            progressBarColor: 'bukan-hex',
            progressBarPosition: 'side' as never,
            punchInEnabled: true,
            punchInIntervalSeconds: 0.5,
            punchInScale: 2.5,
        });

        expect(branding.hookStyle).toBe('bold-pill');
        expect(branding.hookDurationSeconds).toBe(30);
        expect(branding.watermarkPosition).toBe('top-right');
        expect(branding.watermarkOpacity).toBe(0.15);
        expect(branding.progressBarColor).toBe('#6366F1');
        expect(branding.progressBarPosition).toBe('bottom');
        expect(branding.punchInIntervalSeconds).toBe(2);
        expect(branding.punchInScale).toBe(1.3);

        const audioMix = normalizeAudioMixConfig({
            bgmVolume: 4.2,
            bgmDucking: false,
            bgmFadeSeconds: -1,
        });
        expect(audioMix).toEqual({
            bgmVolume: 1,
            bgmDucking: false,
            bgmFadeSeconds: 0,
        });
    });

    it('wrapOverlayText memecah kalimat panjang pada batas kata dan memotong baris berlebih dengan elipsis', () => {
        expect(wrapOverlayText('', 20)).toEqual([]);

        const wrapped = wrapOverlayText(
            'Cara edit video pendek agar retensi tembus delapan puluh persen dalam sekejap saja',
            22,
            3
        );
        expect(wrapped).toHaveLength(3);
        expect(wrapped[0].length).toBeLessThanOrEqual(22);
        expect(wrapped[1].length).toBeLessThanOrEqual(22);
        expect(wrapped[2]).toMatch(/…$/);
    });

    it('isHookVisibleAtTime dan isPunchInZoomActive mengevaluasi visibilitas & interval dengan presisi', () => {
        const timedHook = normalizeBrandingConfig({
            hookEnabled: true,
            hookText: 'Judul Viral',
            hookDurationSeconds: 4,
            punchInEnabled: true,
            punchInIntervalSeconds: 5,
            punchInScale: 1.1,
        });

        expect(isHookVisibleAtTime(0, timedHook)).toBe(true);
        expect(isHookVisibleAtTime(4.0, timedHook)).toBe(true);
        expect(isHookVisibleAtTime(4.1, timedHook)).toBe(false);

        const fullClipHook = normalizeBrandingConfig({
            ...timedHook,
            hookDurationSeconds: 0,
        });
        expect(isHookVisibleAtTime(120, fullClipHook)).toBe(true);

        const disabledHook = normalizeBrandingConfig({ ...timedHook, hookEnabled: false });
        expect(isHookVisibleAtTime(1, disabledHook)).toBe(false);

        expect(isPunchInZoomActive(0, timedHook)).toBe(false);
        expect(isPunchInZoomActive(4.9, timedHook)).toBe(false);
        expect(isPunchInZoomActive(5.0, timedHook)).toBe(true);
        expect(isPunchInZoomActive(9.9, timedHook)).toBe(true);
        expect(isPunchInZoomActive(10.0, timedHook)).toBe(false);
    });

    it('computeHookBannerLayout dan computeWatermarkLayout menghitung posisi sudut serta proporsi kanvas', () => {
        const cfg = normalizeBrandingConfig({
            hookEnabled: true,
            hookText: 'Rahasia Podcaster Profesional',
            hookStyle: 'twitter-card',
            watermarkText: '@StudioKlip',
            watermarkOpacity: 0.75,
            progressBarEnabled: true,
        });

        const banner = computeHookBannerLayout(1080, 1920, cfg);
        expect(banner.style).toBe('twitter-card');
        expect(banner.boxX).toBeGreaterThan(40);
        expect(banner.boxY).toBeGreaterThan(150);
        expect(banner.boxW).toBeLessThanOrEqual(960);

        const topLeft = computeWatermarkLayout(1080, 1920, { ...cfg, watermarkPosition: 'top-left' }, false);
        const bottomRight = computeWatermarkLayout(
            1080,
            1920,
            { ...cfg, watermarkPosition: 'bottom-right' },
            true
        );

        expect(topLeft.x).toBeLessThan(100);
        expect(topLeft.y).toBeLessThan(150);
        expect(topLeft.logoSize).toBe(0);

        expect(bottomRight.x).toBeGreaterThan(400);
        expect(bottomRight.y).toBeGreaterThan(1600);
        expect(bottomRight.logoSize).toBeGreaterThan(0);
        expect(bottomRight.opacity).toBe(0.75);
    });
});

import { describe, expect, it } from 'vitest';
import {
    estimateMp3Bytes,
    evaluateVideoMemoryGuard,
    mergeChunkSegments,
    planAudioChunks,
    shouldChunkAudio,
    transcribeInChunks,
} from '../../resources/ts/audio/chunkedTranscriber';
import { validateCustomFontFile } from '../../resources/ts/subtitles/customFontLoader';
import {
    isSingleWeightFont,
    normalizeFontFamily,
    resolveFontFile,
} from '../../resources/ts/subtitles/fontCatalog';
import { computeOverlayStyle } from '../../resources/ts/subtitles/overlayStyle';
import type { StylePreset, TranscribeApiResponse } from '../../resources/ts/types';

function fakeResponse(ok: boolean, status = ok ? 200 : 500): Response {
    return { ok, status } as Response;
}

describe('Pro Typography — fontCatalog & customFontLoader', () => {
    it('menormalkan nama font bawaan, font viral baru, font kustom, dan fallback Poppins', () => {
        expect(normalizeFontFamily('lato')).toBe('Lato');
        expect(normalizeFontFamily('  Anton ')).toBe('Anton');
        expect(normalizeFontFamily('Bebas Neue')).toBe('BebasNeue');
        expect(normalizeFontFamily('MONTSERRAT')).toBe('Montserrat');
        expect(normalizeFontFamily('CustomFont')).toBe('CustomFont');
        expect(normalizeFontFamily('Arial')).toBe('Poppins');
    });

    it('resolveFontFile memetakan berkas TTF per bobot dan null untuk font kustom', () => {
        expect(resolveFontFile('Poppins', true)).toBe('Poppins-Bold.ttf');
        expect(resolveFontFile('Montserrat', true)).toBe('Montserrat-ExtraBold.ttf');
        expect(resolveFontFile('Montserrat', false)).toBe('Montserrat-Regular.ttf');
        expect(resolveFontFile('Anton', true)).toBe('Anton-Regular.ttf');
        expect(resolveFontFile('CustomFont', false)).toBeNull();
        expect(isSingleWeightFont('BebasNeue')).toBe(true);
        expect(isSingleWeightFont('Lato')).toBe(false);
    });

    it('validateCustomFontFile menolak format/ukuran tidak valid', () => {
        expect(validateCustomFontFile('brand.ttf', 120_000)).toEqual({ ok: true });
        expect(validateCustomFontFile('brand.OTF', 120_000)).toEqual({ ok: true });
        expect(validateCustomFontFile('brand.woff2', 120_000).ok).toBe(false);
        expect(validateCustomFontFile('brand.ttf', 0).ok).toBe(false);
        expect(validateCustomFontFile('brand.ttf', 9 * 1024 * 1024).ok).toBe(false);
    });

    it('computeOverlayStyle menerapkan drop shadow, mereset margin saat positionY aktif, dan menghormati font bobot tunggal', () => {
        const baseStyle: StylePreset = {
            fontFamily: 'Anton',
            fontSize: 32,
            primaryColor: '#FFFFFF',
            outlineColor: '#000000',
            outlineWidth: 3,
            backgroundColor: '#000000',
            backgroundOpacity: 0,
            position: 'bottom',
            marginV: 48,
            bold: true,
            uppercase: false,
            shadowDepth: 4,
            positionY: 60,
        };

        const bottomDragged = computeOverlayStyle(baseStyle, 1080, 540);
        expect(bottomDragged.textShadow).toContain('rgba(0, 0, 0, 0.7)');
        expect(bottomDragged.marginTop).toBe('0px');
        expect(bottomDragged.marginBottom).toBe('0px');
        expect(bottomDragged.fontWeight).toBe('400');

        const topDragged = computeOverlayStyle(
            { ...baseStyle, fontFamily: 'Montserrat', position: 'top' },
            1080,
            540
        );
        expect(topDragged.marginTop).toBe('0px');
        expect(topDragged.marginBottom).toBe('0px');
        expect(topDragged.fontWeight).toBe('700');
    });
});

describe('Long-Video Scale Engine — chunkedTranscriber', () => {
    it('estimateMp3Bytes & shouldChunkAudio memicu pemecahan di atas 18 MB (~50 menit)', () => {
        expect(estimateMp3Bytes(0)).toBe(0);
        expect(shouldChunkAudio(estimateMp3Bytes(3000))).toBe(false);
        expect(shouldChunkAudio(estimateMp3Bytes(3600))).toBe(true);
    });

    it('planAudioChunks membagi per 12 menit dan menggabungkan sisa kecil ke potongan terakhir', () => {
        expect(planAudioChunks(0)).toEqual([]);
        expect(planAudioChunks(600)).toEqual([{ index: 0, startSeconds: 0, durationSeconds: 600 }]);
        expect(planAudioChunks(1450)).toEqual([
            { index: 0, startSeconds: 0, durationSeconds: 720 },
            { index: 1, startSeconds: 720, durationSeconds: 730 },
        ]);

        const plans = planAudioChunks(3600);
        expect(plans).toHaveLength(5);
        const covered = plans.reduce((acc, p) => acc + p.durationSeconds, 0);
        expect(covered).toBeCloseTo(3600, 3);
        expect(plans[4].startSeconds).toBe(2880);
    });

    it('evaluateVideoMemoryGuard memblokir analisis penuh untuk video > 350 MB', () => {
        expect(evaluateVideoMemoryGuard(200 * 1024 * 1024).level).toBe('ok');
        const blocked = evaluateVideoMemoryGuard(500 * 1024 * 1024);
        expect(blocked.level).toBe('block');
        expect(blocked.message).toContain('Trim Cepat');
    });

    it('mergeChunkSegments menambahkan offset waktu presisi pada segmen dan words[]', () => {
        const merged = mergeChunkSegments([
            {
                offsetSeconds: 0,
                segments: [
                    {
                        sequence: 1,
                        start: 1,
                        end: 3,
                        text: 'Halo',
                        words: [{ word: 'Halo', start: 1, end: 2 }],
                    },
                ],
            },
            {
                offsetSeconds: 720,
                segments: [
                    {
                        sequence: 1,
                        start: 0.5,
                        end: 2,
                        text: 'Lanjut',
                        words: [{ word: 'Lanjut', start: 0.5, end: 1.5 }],
                    },
                    { sequence: 2, start: 3, end: 4, text: '   ' },
                ],
            },
        ]);

        expect(merged).toHaveLength(2);
        expect(merged[1]).toMatchObject({ sequence: 2, start: 720.5, end: 722, text: 'Lanjut' });
        expect(merged[1].words).toEqual([{ word: 'Lanjut', start: 720.5, end: 721.5 }]);
    });

    it('transcribeInChunks berurutan, menggabungkan hasil, dan berhenti saat potongan gagal', async () => {
        const plans = planAudioChunks(1450);
        const chunks = plans.map((plan) => ({ plan, blob: new Blob(['x']) }));
        const calls: number[] = [];

        const okResult = await transcribeInChunks({
            chunks,
            language: 'id',
            transcribe: async () => {
                calls.push(calls.length);
                const payload: TranscribeApiResponse = {
                    fallback: false,
                    source: 'groq',
                    segments: [{ sequence: 1, start: 1, end: 2, text: `Bagian ${calls.length}` }],
                };
                return { response: fakeResponse(true), payload };
            },
        });

        expect(okResult.ok).toBe(true);
        if (okResult.ok) {
            expect(okResult.segments.map((s) => s.start)).toEqual([1, 721]);
        }

        let attempts = 0;
        const failed = await transcribeInChunks({
            chunks,
            language: 'id',
            transcribe: async () => {
                attempts += 1;
                if (attempts === 1) {
                    return {
                        response: fakeResponse(true),
                        payload: { fallback: false, source: 'groq', segments: [] },
                    };
                }
                return {
                    response: fakeResponse(true),
                    payload: { fallback: true, source: 'fallback', message: 'Kuota habis' },
                };
            },
        });

        expect(failed.ok).toBe(false);
        if (!failed.ok) {
            expect(failed.failedChunk).toBe(1);
            expect(failed.message).toContain('Kuota habis');
        }
    });
});

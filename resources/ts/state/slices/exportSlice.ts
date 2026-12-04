import { renderHookBannerPng, renderWatermarkPng } from '../../overlays/overlayCanvasRenderer';
import { buildAssContent } from '../../subtitles/assBuilder';
import { buildSrt, buildVtt } from '../../subtitles/srtClient';
import {
    remapKeyframesAfterCut,
    remapSegmentsAfterCut,
    scaleSegmentsForSpeed,
} from '../../subtitles/textCutMapper';
import type { ExportAspectRatio, ExportQualityPreset } from '../../types';
import { resolveExportProfile } from '../../workers/exportOptions';
import { ffmpegService } from '../../workers/ffmpegService';
import { mergeClipperConfig } from '../../workers/renderPipeline';
import type { EditorState } from '../editorStore';
import { slugifyTitle, triggerBlobDownload } from './alpineSlices';

export interface ExportSliceFields {
    showExportModal: boolean;
    exportQuality: ExportQualityPreset;
    exportAspectRatio: ExportAspectRatio;
    exportNormalizeAudio: boolean;
    readonly exportOutputLabel: string;
    exportSrt(): Promise<void>;
    exportVtt(): Promise<void>;
    exportTxt(): Promise<void>;
    exportAss(): Promise<void>;
    downloadCutVideo(): void;
    burnInMp4(): Promise<void>;
    openExportModal(): void;
    closeExportModal(): void;
}

/**
 * Slice state & aksi ekspor subtitle (.SRT/.VTT/.ASS/.TXT) serta render MP4 FFmpeg.wasm.
 */
export function createExportSlice(
    initialAspectRatio: ExportAspectRatio = 'original'
): ExportSliceFields & ThisType<EditorState> {
    return {
        showExportModal: false,
        exportQuality: 'standard',
        exportAspectRatio: initialAspectRatio,
        exportNormalizeAudio: false,

        get exportOutputLabel(): string {
            const profile = resolveExportProfile(this.videoWidth, this.videoHeight, {
                quality: this.exportQuality,
                aspectRatio: this.activeReframeMode,
                normalizeAudio: this.exportNormalizeAudio,
            });
            return `${profile.width}×${profile.height} • CRF ${profile.crf}`;
        },

        async exportSrt(): Promise<void> {
            await this.syncSegmentsNow();

            if (this.endpoints.exportSrtUrl) {
                window.location.href = this.endpoints.exportSrtUrl;
                return;
            }

            const srtContent = buildSrt(this.project.segments);
            triggerBlobDownload(
                new Blob([srtContent], { type: 'text/plain;charset=utf-8' }),
                `${slugifyTitle(this.project.title)}.srt`
            );
        },

        async exportVtt(): Promise<void> {
            await this.syncSegmentsNow();

            if (this.endpoints.exportVttUrl) {
                window.location.href = this.endpoints.exportVttUrl;
                return;
            }

            const vttContent = buildVtt(this.project.segments);
            triggerBlobDownload(
                new Blob([vttContent], { type: 'text/vtt;charset=utf-8' }),
                `${slugifyTitle(this.project.title)}.vtt`
            );
        },

        async exportTxt(): Promise<void> {
            await this.syncSegmentsNow();

            if (this.endpoints.exportTxtUrl) {
                window.location.href = this.endpoints.exportTxtUrl;
                return;
            }

            const lines = this.project.segments
                .map((seg) => seg.text.replace(/\s+/g, ' ').trim())
                .filter(Boolean);
            const txtContent = lines.length > 0 ? `${lines.join('\n')}\n` : '';
            triggerBlobDownload(
                new Blob([txtContent], { type: 'text/plain;charset=utf-8' }),
                `${slugifyTitle(this.project.title)}.txt`
            );
        },

        async exportAss(): Promise<void> {
            if (this.project.segments.every((s) => s.text.trim() === '')) {
                this.pushToast('warning', 'Tambahkan minimal 1 segmen subtitle sebelum mengekspor .ASS.');
                return;
            }

            await this.syncSegmentsNow();
            const profile = resolveExportProfile(this.videoWidth, this.videoHeight, {
                quality: this.exportQuality,
                aspectRatio: this.activeReframeMode,
                normalizeAudio: this.exportNormalizeAudio,
            });
            const effectiveSegments = this.hasPendingTextOrRazorCuts
                ? remapSegmentsAfterCut(
                      this.project.segments,
                      this.combinedKeepRanges,
                      this.activeClipperSpeed
                  )
                : scaleSegmentsForSpeed(this.project.segments, this.activeClipperSpeed);

            const assContent = buildAssContent(
                effectiveSegments,
                this.project.style_preset,
                profile.width,
                profile.height
            );
            triggerBlobDownload(
                new Blob([assContent], { type: 'text/plain;charset=utf-8' }),
                `${slugifyTitle(this.project.title)}${profile.filenameSuffix}.ass`
            );
            this.pushToast('success', 'Berkas subtitle .ASS siap diunduh.');
        },

        downloadCutVideo(): void {
            if (!this.cutBlob) {
                this.pushToast(
                    'warning',
                    'Jalankan Auto Cut terlebih dahulu untuk mengunduh video hasil potongan.'
                );
                return;
            }

            triggerBlobDownload(this.cutBlob, `${slugifyTitle(this.project.title)}-autocut.mp4`);
            this.pushToast('success', 'Video hasil Auto Cut mulai diunduh.');
        },

        async burnInMp4(): Promise<void> {
            const targetBlob = this.cutBlob ?? this.originalFile;
            if (!targetBlob) {
                this.pushToast(
                    'error',
                    'Muat berkas video lokal terlebih dahulu untuk mengekspor burn-in MP4.'
                );
                return;
            }

            if (this.project.segments.every((s) => s.text.trim() === '')) {
                this.pushToast('error', 'Tambahkan minimal 1 segmen subtitle sebelum burn-in MP4.');
                return;
            }

            if (this.activeReframeMode === 'dual-video' && !this.secondaryVideoFile) {
                this.pushToast(
                    'error',
                    'Pilih video lokal kedua (Gameplay / B-Roll) terlebih dahulu di tab Frame & Efek untuk mode Dual-Video.'
                );
                return;
            }

            if (this.hasPendingTextOrRazorCuts && this.combinedKeepRanges.length === 0) {
                this.pushToast(
                    'error',
                    'Minimal satu bagian video harus dipertahankan sebelum ekspor burn-in MP4.'
                );
                return;
            }

            await this.syncSegmentsNow();
            this.isBurning = true;
            this.burnStatus = 'Menyiapkan engine FFmpeg.wasm...';
            this.burnProgress = 5;

            const exportOptions = {
                quality: this.exportQuality,
                aspectRatio: this.activeReframeMode,
                normalizeAudio: this.exportNormalizeAudio,
            };
            const profile = resolveExportProfile(this.videoWidth, this.videoHeight, exportOptions);

            try {
                let activeBlob: Blob = targetBlob;
                let segmentsForBurn = this.project.segments;
                let clipperForBurn = this.project.clipper_config;
                let burnDurationSeconds = this.effectiveTimelineDuration;
                let burnProgressOffset = 0;

                if (this.hasPendingTextOrRazorCuts) {
                    const keepRanges = this.combinedKeepRanges;
                    const keptDur = keepRanges.reduce((acc, r) => acc + Math.max(0, r.end - r.start), 0);
                    const srcFile =
                        targetBlob instanceof File
                            ? targetBlob
                            : new File([targetBlob], 'burn-source.mp4', { type: 'video/mp4' });

                    this.burnStatus = 'Menerapkan potongan Teks & Razor sebelum burn-in...';
                    activeBlob = await ffmpegService.cutVideo(
                        srcFile,
                        keepRanges,
                        this.effectiveTimelineDuration,
                        (pct) => {
                            this.burnProgress = Math.max(5, Math.round(pct * 0.4));
                        },
                        (status) => {
                            this.burnStatus = status;
                        }
                    );

                    segmentsForBurn = remapSegmentsAfterCut(this.project.segments, keepRanges, 1.0);
                    const remappedKeyframes = remapKeyframesAfterCut(
                        this.activeReframe.keyframes,
                        keepRanges
                    );
                    const mergedCfg = mergeClipperConfig(this.project.clipper_config);
                    clipperForBurn = mergeClipperConfig(mergedCfg, {
                        reframe: {
                            ...mergedCfg.reframe,
                            keyframes: remappedKeyframes,
                        },
                    });
                    burnDurationSeconds = keptDur;
                    burnProgressOffset = 40;
                }

                const resolvedClipper = mergeClipperConfig(clipperForBurn);
                const [hookOverlayPng, watermarkOverlayPng] = await Promise.all([
                    renderHookBannerPng(profile.width, profile.height, resolvedClipper.branding),
                    renderWatermarkPng(
                        profile.width,
                        profile.height,
                        resolvedClipper.branding,
                        this.watermarkLogoFile
                    ),
                ]);

                const outputBlob = await ffmpegService.burnSubtitles(
                    activeBlob,
                    segmentsForBurn,
                    this.project.style_preset,
                    {
                        width: this.videoWidth,
                        height: this.videoHeight,
                        durationSeconds: burnDurationSeconds,
                    },
                    (pct) => {
                        this.burnProgress =
                            burnProgressOffset > 0
                                ? Math.min(100, Math.round(burnProgressOffset + pct * 0.6))
                                : pct;
                    },
                    (status) => {
                        this.burnStatus = status;
                    },
                    exportOptions,
                    clipperForBurn,
                    this.secondaryVideoFile,
                    this.secondaryVideoFile
                        ? { width: this.secondaryVideoWidth, height: this.secondaryVideoHeight }
                        : null,
                    {
                        hookOverlayPng,
                        watermarkOverlayPng,
                        bgmAudioBlob: this.bgmFile,
                        customFontBlob: this.customFontFile,
                    }
                );

                triggerBlobDownload(
                    outputBlob,
                    `${slugifyTitle(this.project.title)}${profile.filenameSuffix}-subtitled.mp4`
                );

                this.project.status = 'exported';
                await this.saveProjectNow({
                    style_preset: this.project.style_preset,
                    clipper_config: this.project.clipper_config,
                    status: 'exported',
                });

                this.pushToast('success', 'Ekspor MP4 burn-in subtitle selesai dan mulai diunduh.');
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof Error ? err.message : 'Gagal mengekspor video burn-in MP4.'
                );
            } finally {
                this.isBurning = false;
            }
        },

        openExportModal(): void {
            this.showExportModal = true;
        },

        closeExportModal(): void {
            this.showExportModal = false;
        },
    };
}

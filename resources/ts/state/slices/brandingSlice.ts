import {
    isHookVisibleAtTime,
    isPunchInZoomActive,
    normalizeAudioMixConfig,
    normalizeBrandingConfig,
} from '../../overlays/overlayCanvasRenderer';
import type { AudioMixConfig, BrandingConfig, ProjectClipDto } from '../../types';
import { mergeClipperConfig } from '../../workers/renderPipeline';
import type { EditorState } from '../editorStore';

export interface BrandingSliceFields {
    watermarkLogoFile: File | null;
    watermarkLogoUrl: string | null;
    watermarkLogoFilename: string;
    bgmFile: File | null;
    bgmUrl: string | null;
    bgmFilename: string;
    bgmDurationSeconds: number;

    readonly activeBranding: BrandingConfig;
    readonly activeAudioMix: AudioMixConfig;
    readonly isHookVisibleNow: boolean;
    readonly hasActiveWatermark: boolean;
    readonly isPunchInZoomedNow: boolean;
    readonly monitorPunchInTransformStyle: Record<string, string>;
    readonly progressBarLiveWidthPct: number;
    readonly watermarkPositionClasses: string;
    readonly activeClipForHook: ProjectClipDto | null;

    updateBranding(patch: Partial<BrandingConfig>): void;
    updateAudioMix(patch: Partial<AudioMixConfig>): void;
    applyHookFromClip(clip: ProjectClipDto): void;
    handleWatermarkLogoInput(event: Event): void;
    clearWatermarkLogo(): void;
    handleBgmFileInput(event: Event): void;
    clearBgmFile(): void;
    onBgmLoadedMetadata(audioEl: HTMLAudioElement): void;
    syncBgmAudioPlayer(forceSeek?: boolean): void;
}

/**
 * Slice state & aksi Viral Retention Overlays, Hook Headline, Watermark, Punch-In & Track A2 BGM.
 */
export function createBrandingSlice(): BrandingSliceFields & ThisType<EditorState> {
    return {
        watermarkLogoFile: null,
        watermarkLogoUrl: null,
        watermarkLogoFilename: '',
        bgmFile: null,
        bgmUrl: null,
        bgmFilename: '',
        bgmDurationSeconds: 0,

        get activeBranding(): BrandingConfig {
            return normalizeBrandingConfig(this.project.clipper_config?.branding);
        },

        get activeAudioMix(): AudioMixConfig {
            return normalizeAudioMixConfig(this.project.clipper_config?.audioMix);
        },

        get isHookVisibleNow(): boolean {
            return isHookVisibleAtTime(this.currentTime, this.activeBranding);
        },

        get hasActiveWatermark(): boolean {
            return Boolean(this.activeBranding.watermarkText.trim() !== '' || this.watermarkLogoUrl);
        },

        get isPunchInZoomedNow(): boolean {
            return isPunchInZoomActive(this.currentTime, this.activeBranding);
        },

        get monitorPunchInTransformStyle(): Record<string, string> {
            if (!this.isPunchInZoomedNow) {
                return { transform: 'scale(1)' };
            }
            return {
                transform: `scale(${this.activeBranding.punchInScale.toFixed(2)})`,
            };
        },

        get progressBarLiveWidthPct(): number {
            const b = this.activeBranding;
            if (!b.progressBarEnabled || this.effectiveTimelineDuration <= 0) {
                return 0;
            }
            const pct = (this.currentTime / this.effectiveTimelineDuration) * 100;
            return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10;
        },

        get watermarkPositionClasses(): string {
            const pos = this.activeBranding.watermarkPosition;
            const topOffset = this.activeBranding.progressBarEnabled ? 'top-3.5' : 'top-2.5';
            const bottomOffset = this.activeBranding.progressBarEnabled ? 'bottom-3.5' : 'bottom-2.5';

            if (pos === 'top-left') {
                return `left-2.5 ${topOffset}`;
            }
            if (pos === 'bottom-left') {
                return `left-2.5 ${bottomOffset}`;
            }
            if (pos === 'bottom-right') {
                return `right-2.5 ${bottomOffset}`;
            }
            return `right-2.5 ${topOffset}`;
        },

        get activeClipForHook(): ProjectClipDto | null {
            if (this.activeClipId === null || !Array.isArray(this.project.clips)) {
                return null;
            }
            return this.project.clips.find((c) => c.id === this.activeClipId) ?? null;
        },

        updateBranding(patch: Partial<BrandingConfig>): void {
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                branding: normalizeBrandingConfig({
                    ...current.branding,
                    ...patch,
                }),
            });
            this.scheduleSaveProject();
        },

        updateAudioMix(patch: Partial<AudioMixConfig>): void {
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                audioMix: normalizeAudioMixConfig({
                    ...current.audioMix,
                    ...patch,
                }),
            });
            this.syncBgmAudioPlayer(false);
            this.scheduleSaveProject();
        },

        applyHookFromClip(clip: ProjectClipDto): void {
            const text = (clip.hook_text || clip.title || '').trim();
            if (!text) {
                return;
            }
            this.updateBranding({
                hookEnabled: true,
                hookText: text,
            });
            if (this.layoutPreset === 'desktop') {
                this.activeRightTab = 'frame';
            } else {
                this.selectCompactTab('frame');
            }
            this.pushToast('success', `Hook dari "${clip.title}" dipasang ke banner video.`);
        },

        handleWatermarkLogoInput(event: Event): void {
            const input = event.target as HTMLInputElement;
            const file = input.files?.[0];
            input.value = '';
            if (!file) {
                return;
            }

            const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp|svg)$/i.test(file.name);
            if (!isImg) {
                this.pushToast('error', 'Pilih gambar logo PNG, JPG, WebP, atau SVG untuk watermark.');
                return;
            }

            if (this.watermarkLogoUrl) {
                URL.revokeObjectURL(this.watermarkLogoUrl);
            }
            this.watermarkLogoFile = file;
            this.watermarkLogoFilename = file.name;
            this.watermarkLogoUrl = URL.createObjectURL(file);
            this.pushToast('success', `Logo watermark "${file.name}" siap ditampilkan.`);
        },

        clearWatermarkLogo(): void {
            if (this.watermarkLogoUrl) {
                URL.revokeObjectURL(this.watermarkLogoUrl);
                this.watermarkLogoUrl = null;
            }
            this.watermarkLogoFile = null;
            this.watermarkLogoFilename = '';
        },

        handleBgmFileInput(event: Event): void {
            const input = event.target as HTMLInputElement;
            const file = input.files?.[0];
            input.value = '';
            if (!file) {
                return;
            }

            const isAudio =
                file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|flac|webm)$/i.test(file.name);
            if (!isAudio) {
                this.pushToast('error', 'Pilih berkas audio BGM (MP3, WAV, M4A, AAC, atau OGG).');
                return;
            }

            if (this.bgmUrl) {
                URL.revokeObjectURL(this.bgmUrl);
            }
            this.bgmFile = file;
            this.bgmFilename = file.name;
            this.bgmUrl = URL.createObjectURL(file);
            window.setTimeout(() => this.syncBgmAudioPlayer(true), 50);
            this.pushToast('success', `Audio BGM "${file.name}" siap di Track A2.`);
        },

        clearBgmFile(): void {
            const bgmEl = document.getElementById('editor-bgm-player') as HTMLAudioElement | null;
            if (bgmEl && !bgmEl.paused) {
                bgmEl.pause();
            }
            if (this.bgmUrl) {
                URL.revokeObjectURL(this.bgmUrl);
                this.bgmUrl = null;
            }
            this.bgmFile = null;
            this.bgmFilename = '';
            this.bgmDurationSeconds = 0;
        },

        onBgmLoadedMetadata(audioEl: HTMLAudioElement): void {
            if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
                this.bgmDurationSeconds = audioEl.duration;
            }
            this.syncBgmAudioPlayer(true);
        },

        syncBgmAudioPlayer(forceSeek = false): void {
            const bgmEl = document.getElementById('editor-bgm-player') as HTMLAudioElement | null;
            const mainEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!bgmEl) {
                return;
            }
            if (!mainEl || !this.bgmUrl) {
                if (!bgmEl.paused) {
                    bgmEl.pause();
                }
                return;
            }

            bgmEl.muted = this.isMuted;
            bgmEl.volume = Math.min(1, Math.max(0, this.activeAudioMix.bgmVolume * (this.volume ?? 1)));
            bgmEl.playbackRate = mainEl.playbackRate || 1;

            const bgmDur = Number.isFinite(bgmEl.duration) && bgmEl.duration > 0 ? bgmEl.duration : 0;
            const desiredTime = bgmDur > 0 ? (mainEl.currentTime || 0) % bgmDur : mainEl.currentTime || 0;
            if (forceSeek || Math.abs((bgmEl.currentTime || 0) - desiredTime) > 0.25) {
                try {
                    bgmEl.currentTime = desiredTime;
                } catch {
                    // ignore seek before BGM metadata is loaded
                }
            }

            if (!mainEl.paused && bgmEl.paused) {
                void bgmEl.play().catch(() => undefined);
            } else if (mainEl.paused && !bgmEl.paused) {
                bgmEl.pause();
            }
        },
    };
}

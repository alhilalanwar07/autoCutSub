import { timeToX } from '../../audio/timelineRenderer';
import {
    applyPointerDeltaToCamera,
    clamp,
    computeFitFrameSize,
    computePreviewVideoStyle,
    computeSplitPanelHeights,
    evaluateCameraAtTime,
    normalizeCameraBox,
    normalizeCameraKeyframes,
    normalizeReframeConfig,
} from '../../reframe/reframeMath';
import { formatDisplayTime } from '../../subtitles/srtClient';
import type { CameraBox, CameraKeyframe, ReframeConfig, ReframeLayoutMode } from '../../types';
import { resolveExportProfile, type ResolvedExportProfile } from '../../workers/exportOptions';
import { mergeClipperConfig } from '../../workers/renderPipeline';
import type { EditorState } from '../editorStore';

export type ReframeDragTarget = 'single' | 'top' | 'bottom';

export interface ReframeSliceFields {
    secondaryVideoFile: File | null;
    secondaryVideoUrl: string | null;
    secondaryVideoFilename: string;
    secondaryVideoWidth: number;
    secondaryVideoHeight: number;
    secondaryVideoDuration: number;
    monitorStageWidth: number;
    monitorStageHeight: number;
    isDraggingReframe: boolean;
    reframeDragTarget: ReframeDragTarget | null;
    activeSplitCameraSlot: 'top' | 'bottom';

    readonly activeReframe: ReframeConfig;
    readonly activeReframeMode: ReframeLayoutMode;
    readonly isSplitReframeMode: boolean;
    readonly isCustomCropPreview: boolean;
    readonly isDraggableReframeMode: boolean;
    readonly activeReframeKeyframes: CameraKeyframe[];
    readonly activeEvaluatedCamera: CameraBox;
    readonly activeOutputProfile: ResolvedExportProfile;
    readonly reframeFrameRenderHeight: number;
    readonly reframeFrameContainerStyle: Record<string, string>;
    readonly primaryViewportStyle: Record<string, string>;
    readonly bottomViewportStyle: Record<string, string>;
    readonly primaryVideoElementStyle: Record<string, string>;
    readonly bottomSplitVideoStyle: Record<string, string>;
    readonly reframeHudReadout: string;

    measureReframeStage(): void;
    setReframeMode(mode: ReframeLayoutMode): void;
    setReframeCamera(target: ReframeDragTarget, patch: Partial<CameraBox>, deferSave?: boolean): void;
    applyReframeFocusPreset(target: ReframeDragTarget, preset: 'left' | 'center' | 'right' | 'reset'): void;
    setReframeSplitRatio(ratio: number | string): void;
    swapSplitCameras(): void;
    addCameraKeyframeAtPlayhead(preset?: 'left' | 'center' | 'right'): void;
    removeCameraKeyframe(index: number): void;
    clearCameraKeyframes(): void;
    seekToCameraKeyframe(kf: CameraKeyframe): void;
    reframeKeyframeLeftPx(time: number): number;
    handleSecondaryVideoInput(event: Event): void;
    loadSecondaryVideo(file: File): void;
    clearSecondaryVideo(): void;
    onSecondaryVideoLoadedMetadata(videoEl: HTMLVideoElement): void;
    syncCompanionVideos(forceSeek?: boolean): void;
    handleMonitorBackgroundClick(): void;
    startReframeDrag(event: PointerEvent, target: ReframeDragTarget): void;
    moveReframeDrag(event: PointerEvent): void;
    endReframeDrag(event: PointerEvent): void;
}

/**
 * Slice state & aksi Interactive Reframe, Camera Keyframes, & Split-Screen Studio.
 */
export function createReframeSlice(): ReframeSliceFields & ThisType<EditorState> {
    let dragStartClientX = 0;
    let dragStartClientY = 0;
    let dragStartCamera: CameraBox = { cropX: 0.5, cropY: 0.5, zoom: 1.0 };
    let dragViewportWidth = 1;
    let dragViewportHeight = 1;
    let dragMoved = false;
    let dragPointerTarget: HTMLElement | null = null;

    return {
        secondaryVideoFile: null,
        secondaryVideoUrl: null,
        secondaryVideoFilename: '',
        secondaryVideoWidth: 1280,
        secondaryVideoHeight: 720,
        secondaryVideoDuration: 0,
        monitorStageWidth: 0,
        monitorStageHeight: 0,
        isDraggingReframe: false,
        reframeDragTarget: null,
        activeSplitCameraSlot: 'top',

        get activeReframe(): ReframeConfig {
            return normalizeReframeConfig(this.project.clipper_config?.reframe);
        },

        get activeReframeMode(): ReframeLayoutMode {
            return this.activeReframe.mode;
        },

        get isSplitReframeMode(): boolean {
            return this.activeReframeMode === 'dual-speaker' || this.activeReframeMode === 'dual-video';
        },

        get isCustomCropPreview(): boolean {
            const m = this.activeReframeMode;
            return m === '9:16-crop' || m === '1:1-crop' || m === 'dual-speaker' || m === 'dual-video';
        },

        get isDraggableReframeMode(): boolean {
            return this.isCustomCropPreview;
        },

        get activeReframeKeyframes(): CameraKeyframe[] {
            return this.activeReframe.keyframes;
        },

        get activeEvaluatedCamera(): CameraBox {
            return evaluateCameraAtTime(this.activeReframe, this.currentTime);
        },

        get activeOutputProfile(): ResolvedExportProfile {
            return resolveExportProfile(this.videoWidth, this.videoHeight, {
                quality: this.exportQuality,
                aspectRatio: this.activeReframeMode,
                normalizeAudio: this.exportNormalizeAudio,
            });
        },

        get reframeFrameRenderHeight(): number {
            if (this.activeReframeMode === 'original') {
                return this.videoRenderHeight;
            }
            const profile = this.activeOutputProfile;
            const box = computeFitFrameSize(
                this.monitorStageWidth,
                this.monitorStageHeight,
                profile.width / Math.max(1, profile.height)
            );
            return box.height;
        },

        get reframeFrameContainerStyle(): Record<string, string> {
            if (this.activeReframeMode === 'original') {
                return { width: '100%', height: '100%' };
            }
            const profile = this.activeOutputProfile;
            const box = computeFitFrameSize(
                this.monitorStageWidth,
                this.monitorStageHeight,
                profile.width / Math.max(1, profile.height)
            );
            return {
                width: `${box.width}px`,
                height: `${box.height}px`,
            };
        },

        get primaryViewportStyle(): Record<string, string> {
            if (!this.isSplitReframeMode) {
                return { height: '100%' };
            }
            const topPct = Math.round(this.activeReframe.splitRatio * 100);
            return { height: `${topPct}%` };
        },

        get bottomViewportStyle(): Record<string, string> {
            const topPct = Math.round(this.activeReframe.splitRatio * 100);
            return { height: `${100 - topPct}%` };
        },

        get primaryVideoElementStyle(): Record<string, string> {
            const mode = this.activeReframeMode;
            if (mode === 'original' || mode === '9:16-blur') {
                return {};
            }
            const profile = this.activeOutputProfile;
            if (this.isSplitReframeMode) {
                const { topHeight } = computeSplitPanelHeights(profile.height, this.activeReframe.splitRatio);
                return computePreviewVideoStyle(
                    this.videoWidth,
                    this.videoHeight,
                    profile.width,
                    topHeight,
                    this.activeReframe.topCamera
                );
            }
            return computePreviewVideoStyle(
                this.videoWidth,
                this.videoHeight,
                profile.width,
                profile.height,
                this.activeEvaluatedCamera
            );
        },

        get bottomSplitVideoStyle(): Record<string, string> {
            if (!this.isSplitReframeMode) {
                return {};
            }
            const profile = this.activeOutputProfile;
            const { bottomHeight } = computeSplitPanelHeights(profile.height, this.activeReframe.splitRatio);
            const isDualVideo = this.activeReframeMode === 'dual-video';
            const srcW = isDualVideo ? this.secondaryVideoWidth || 1280 : this.videoWidth;
            const srcH = isDualVideo ? this.secondaryVideoHeight || 720 : this.videoHeight;
            return computePreviewVideoStyle(
                srcW,
                srcH,
                profile.width,
                bottomHeight,
                this.activeReframe.bottomCamera
            );
        },

        get reframeHudReadout(): string {
            const mode = this.activeReframeMode;
            if (mode === 'original') {
                return 'Asli';
            }
            if (mode === '9:16-blur') {
                return '9:16 Blur';
            }

            let cam: CameraBox;
            let prefix = '';
            if (this.isSplitReframeMode) {
                const slot =
                    this.reframeDragTarget === 'top' || this.reframeDragTarget === 'bottom'
                        ? this.reframeDragTarget
                        : this.activeSplitCameraSlot;
                cam = slot === 'bottom' ? this.activeReframe.bottomCamera : this.activeReframe.topCamera;
                prefix = slot === 'bottom' ? 'Bawah · ' : 'Atas · ';
            } else {
                cam = this.activeEvaluatedCamera;
            }

            return `${prefix}X ${Math.round(cam.cropX * 100)}% • Y ${Math.round(cam.cropY * 100)}% • ${cam.zoom.toFixed(1)}x`;
        },

        measureReframeStage(): void {
            const stageEl = document.getElementById('editor-monitor-stage');
            if (!stageEl) {
                return;
            }
            const computed = window.getComputedStyle(stageEl);
            const padX = (parseFloat(computed.paddingLeft) || 0) + (parseFloat(computed.paddingRight) || 0);
            const padY = (parseFloat(computed.paddingTop) || 0) + (parseFloat(computed.paddingBottom) || 0);
            const innerW = Math.max(0, stageEl.clientWidth - padX);
            const innerH = Math.max(0, stageEl.clientHeight - padY);
            if (innerW > 0 && innerH > 0) {
                this.monitorStageWidth = innerW;
                this.monitorStageHeight = innerH;
            }
        },

        setReframeMode(mode: ReframeLayoutMode): void {
            const normalized = normalizeReframeConfig({
                ...this.activeReframe,
                mode,
            });
            this.exportAspectRatio = normalized.mode;
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                reframe: normalized,
            });
            this.scheduleSaveProject();
            window.setTimeout(() => {
                this.measureReframeStage();
                this.syncCompanionVideos(true);
            }, 30);
        },

        setReframeCamera(target: ReframeDragTarget, patch: Partial<CameraBox>, deferSave = false): void {
            const currentReframe = this.activeReframe;
            let nextReframe: ReframeConfig;

            if (target === 'top') {
                this.activeSplitCameraSlot = 'top';
                nextReframe = normalizeReframeConfig({
                    ...currentReframe,
                    topCamera: normalizeCameraBox(
                        { ...currentReframe.topCamera, ...patch },
                        currentReframe.topCamera
                    ),
                });
            } else if (target === 'bottom') {
                this.activeSplitCameraSlot = 'bottom';
                nextReframe = normalizeReframeConfig({
                    ...currentReframe,
                    bottomCamera: normalizeCameraBox(
                        { ...currentReframe.bottomCamera, ...patch },
                        currentReframe.bottomCamera
                    ),
                });
            } else {
                const nearIdx = currentReframe.keyframes.findIndex(
                    (kf) => Math.abs(kf.time - this.currentTime) <= 0.15
                );
                if (nearIdx >= 0) {
                    const updatedKeyframes = currentReframe.keyframes.map((kf, idx) =>
                        idx === nearIdx
                            ? {
                                  time: kf.time,
                                  ...normalizeCameraBox({ ...kf, ...patch }, kf),
                              }
                            : kf
                    );
                    nextReframe = normalizeReframeConfig({
                        ...currentReframe,
                        keyframes: updatedKeyframes,
                    });
                } else {
                    const nextBase = normalizeCameraBox({ ...currentReframe, ...patch }, currentReframe);
                    nextReframe = normalizeReframeConfig({
                        ...currentReframe,
                        ...nextBase,
                    });
                }
            }

            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                reframe: nextReframe,
            });
            if (!deferSave) {
                this.scheduleSaveProject();
            }
        },

        applyReframeFocusPreset(
            target: ReframeDragTarget,
            preset: 'left' | 'center' | 'right' | 'reset'
        ): void {
            if (preset === 'reset') {
                this.setReframeCamera(target, { cropX: 0.5, cropY: 0.5, zoom: 1.0 });
                return;
            }
            const cropX = preset === 'left' ? 0.15 : preset === 'right' ? 0.85 : 0.5;
            this.setReframeCamera(target, { cropX });
        },

        setReframeSplitRatio(ratio: number | string): void {
            const parsed = typeof ratio === 'string' ? Number.parseFloat(ratio) : ratio;
            const safeRatio = Math.round(clamp(Number.isFinite(parsed) ? parsed : 0.5, 0.3, 0.7) * 100) / 100;
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                reframe: {
                    ...current.reframe,
                    splitRatio: safeRatio,
                },
            });
            this.scheduleSaveProject();
        },

        swapSplitCameras(): void {
            const currentReframe = this.activeReframe;
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                reframe: {
                    ...currentReframe,
                    topCamera: { ...currentReframe.bottomCamera },
                    bottomCamera: { ...currentReframe.topCamera },
                },
            });
            this.scheduleSaveProject();
            this.pushToast('info', 'Posisi kamera atas & bawah ditukar.');
        },

        addCameraKeyframeAtPlayhead(preset?: 'left' | 'center' | 'right'): void {
            const time = Math.round(Math.max(0, this.currentTime) * 1000) / 1000;
            const currentCam = this.activeEvaluatedCamera;
            const cropX =
                preset === 'left'
                    ? 0.15
                    : preset === 'right'
                      ? 0.85
                      : preset === 'center'
                        ? 0.5
                        : currentCam.cropX;

            const newKf: CameraKeyframe = {
                time,
                cropX,
                cropY: currentCam.cropY,
                zoom: currentCam.zoom,
            };

            const nextKeyframes = normalizeCameraKeyframes([...this.activeReframe.keyframes, newKf]);
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                reframe: {
                    ...current.reframe,
                    keyframes: nextKeyframes,
                },
            });
            this.scheduleSaveProject();
            this.pushToast('success', `Keyframe kamera ditambahkan di ${formatDisplayTime(time)}.`);
        },

        removeCameraKeyframe(index: number): void {
            const nextKeyframes = this.activeReframe.keyframes.filter((_, idx) => idx !== index);
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                reframe: {
                    ...current.reframe,
                    keyframes: nextKeyframes,
                },
            });
            this.scheduleSaveProject();
        },

        clearCameraKeyframes(): void {
            if (this.activeReframe.keyframes.length === 0) {
                return;
            }
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                reframe: {
                    ...current.reframe,
                    keyframes: [],
                },
            });
            this.scheduleSaveProject();
            this.pushToast('info', 'Seluruh keyframe kamera dihapus.');
        },

        seekToCameraKeyframe(kf: CameraKeyframe): void {
            const targetTime = Math.max(0, Number(kf.time) || 0);
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (videoEl) {
                videoEl.currentTime = targetTime;
            }
            this.currentTime = targetTime;
            this.syncCompanionVideos(true);
            this.scheduleWaveformRedraw();
        },

        reframeKeyframeLeftPx(time: number): number {
            return Math.round(timeToX(time, this.timelineMetrics));
        },

        handleSecondaryVideoInput(event: Event): void {
            const input = event.target as HTMLInputElement;
            const file = input.files?.[0];
            input.value = '';
            if (file) {
                this.loadSecondaryVideo(file);
            }
        },

        loadSecondaryVideo(file: File): void {
            const isVideo =
                file.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(file.name);
            if (!isVideo) {
                this.pushToast('error', 'Pilih berkas video kedua yang didukung (MP4, MOV, WebM, MKV).');
                return;
            }

            if (this.secondaryVideoUrl) {
                URL.revokeObjectURL(this.secondaryVideoUrl);
                this.secondaryVideoUrl = null;
            }

            this.secondaryVideoFile = file;
            this.secondaryVideoFilename = file.name;
            this.secondaryVideoUrl = URL.createObjectURL(file);

            if (this.activeReframeMode !== 'dual-video') {
                this.setReframeMode('dual-video');
            } else {
                window.setTimeout(() => this.syncCompanionVideos(true), 50);
            }
            this.pushToast('success', `Video kedua "${file.name}" siap untuk Dual-Video Split.`);
        },

        clearSecondaryVideo(): void {
            if (this.secondaryVideoUrl) {
                URL.revokeObjectURL(this.secondaryVideoUrl);
                this.secondaryVideoUrl = null;
            }
            this.secondaryVideoFile = null;
            this.secondaryVideoFilename = '';
            this.secondaryVideoWidth = 1280;
            this.secondaryVideoHeight = 720;
            this.secondaryVideoDuration = 0;
        },

        onSecondaryVideoLoadedMetadata(videoEl: HTMLVideoElement): void {
            if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
                this.secondaryVideoWidth = videoEl.videoWidth;
                this.secondaryVideoHeight = videoEl.videoHeight;
            }
            if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
                this.secondaryVideoDuration = videoEl.duration;
            }
            this.syncCompanionVideos(true);
        },

        syncCompanionVideos(forceSeek = false): void {
            const mainEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!mainEl) {
                return;
            }

            const syncFollower = (el: HTMLVideoElement | null, loopVideo: boolean): void => {
                if (!el || !el.getAttribute('src')) {
                    return;
                }
                el.muted = true;
                el.playbackRate = mainEl.playbackRate || 1;
                const followerDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
                const desiredTime =
                    loopVideo && followerDur > 0
                        ? (mainEl.currentTime || 0) % followerDur
                        : mainEl.currentTime || 0;

                if (forceSeek || Math.abs((el.currentTime || 0) - desiredTime) > 0.25) {
                    try {
                        el.currentTime = desiredTime;
                    } catch {
                        // ignore seek before follower video metadata is ready
                    }
                }

                if (!mainEl.paused && el.paused) {
                    void el.play().catch(() => undefined);
                } else if (mainEl.paused && !el.paused) {
                    el.pause();
                }
            };

            const mode = this.activeReframeMode;
            if (mode === '9:16-blur') {
                syncFollower(
                    document.getElementById('editor-video-player-blur-bg') as HTMLVideoElement | null,
                    false
                );
            } else if (mode === 'dual-speaker') {
                syncFollower(
                    document.getElementById('editor-video-player-split-mirror') as HTMLVideoElement | null,
                    false
                );
            } else if (mode === 'dual-video') {
                syncFollower(
                    document.getElementById('editor-video-player-secondary') as HTMLVideoElement | null,
                    true
                );
            }
            this.syncBgmAudioPlayer(forceSeek);
        },

        handleMonitorBackgroundClick(): void {
            if (!this.isDraggableReframeMode) {
                this.togglePlay();
            }
        },

        startReframeDrag(event: PointerEvent, target: ReframeDragTarget): void {
            if (
                (event.button !== 0 && event.pointerType === 'mouse') ||
                !this.hasActiveVideo ||
                !this.isDraggableReframeMode
            ) {
                return;
            }

            const viewportEl = event.currentTarget as HTMLElement | null;
            if (!viewportEl) {
                return;
            }

            const rect = viewportEl.getBoundingClientRect();
            dragViewportWidth = Math.max(1, rect.width);
            dragViewportHeight = Math.max(1, rect.height);
            dragStartClientX = event.clientX;
            dragStartClientY = event.clientY;
            dragMoved = false;
            dragPointerTarget = viewportEl;

            if (target === 'top') {
                this.activeSplitCameraSlot = 'top';
                dragStartCamera = { ...this.activeReframe.topCamera };
            } else if (target === 'bottom') {
                this.activeSplitCameraSlot = 'bottom';
                dragStartCamera = { ...this.activeReframe.bottomCamera };
            } else {
                dragStartCamera = { ...this.activeEvaluatedCamera };
            }

            this.reframeDragTarget = target;
            this.isDraggingReframe = true;

            if (typeof viewportEl.setPointerCapture === 'function') {
                try {
                    viewportEl.setPointerCapture(event.pointerId);
                } catch {
                    // ignore if pointer capture is unavailable
                }
            }
        },

        moveReframeDrag(event: PointerEvent): void {
            if (!this.isDraggingReframe || !this.reframeDragTarget) {
                return;
            }

            const dx = event.clientX - dragStartClientX;
            const dy = event.clientY - dragStartClientY;
            if (!dragMoved && Math.hypot(dx, dy) < 4) {
                return;
            }
            dragMoved = true;

            const target = this.reframeDragTarget;
            const profile = this.activeOutputProfile;
            let srcW = this.videoWidth;
            let srcH = this.videoHeight;
            const targetW = profile.width;
            let targetH = profile.height;

            if (target === 'top') {
                const { topHeight } = computeSplitPanelHeights(profile.height, this.activeReframe.splitRatio);
                targetH = topHeight;
            } else if (target === 'bottom') {
                const { bottomHeight } = computeSplitPanelHeights(
                    profile.height,
                    this.activeReframe.splitRatio
                );
                targetH = bottomHeight;
                if (this.activeReframeMode === 'dual-video') {
                    srcW = this.secondaryVideoWidth || 1280;
                    srcH = this.secondaryVideoHeight || 720;
                }
            }

            const nextCam = applyPointerDeltaToCamera(
                dragStartCamera,
                dx,
                dy,
                dragViewportWidth,
                dragViewportHeight,
                srcW,
                srcH,
                targetW,
                targetH
            );
            this.setReframeCamera(target, nextCam, true);
        },

        endReframeDrag(event: PointerEvent): void {
            if (!this.isDraggingReframe) {
                return;
            }

            const didMove = dragMoved;
            if (dragPointerTarget && typeof dragPointerTarget.releasePointerCapture === 'function') {
                try {
                    dragPointerTarget.releasePointerCapture(event.pointerId);
                } catch {
                    // ignore if already released
                }
            }

            dragPointerTarget = null;
            dragMoved = false;
            this.isDraggingReframe = false;
            this.reframeDragTarget = null;

            if (didMove) {
                this.scheduleSaveProject();
            } else {
                this.togglePlay();
            }
        },
    };
}

import { ApiHttpError, ProjectApiClient } from '../api/projectApi';
import {
    decodeVideoAudio,
    detectSpeechSegments,
    drawWaveform,
    extractPcm16kMono,
} from '../audio/silenceDetector';
import {
    BUILT_IN_STYLE_PRESETS,
    computeOverlayStyle,
    getOverlayPositionClass,
} from '../subtitles/overlayStyle';
import { SegmentHistory, cloneSegments, validateSegment } from '../subtitles/segmentHistory';
import { buildSrt, formatDisplayTime, normalizeFontFamily } from '../subtitles/srtClient';
import { mergeAdjacentSegments, parseSrt, replaceInSegments, splitSegment } from '../subtitles/srtParser';
import type {
    BuiltInStyleTemplate,
    EditorEndpoints,
    ProjectPayload,
    SavedStylePreset,
    SegmentValidationIssue,
    SilenceAnalysisResult,
    SubtitleSegment,
    ToastAction,
    ToastItem,
    ToastType,
    TranscribeApiResponse,
} from '../types';
import { ffmpegService } from '../workers/ffmpegService';
import { WhisperWorkerClient } from '../workers/whisperClient';

function readJsonElement<T>(elementId: string, fallback: T): T {
    const el = document.getElementById(elementId);
    if (!el?.textContent) {
        return fallback;
    }
    try {
        return JSON.parse(el.textContent) as T;
    } catch {
        return fallback;
    }
}

function slugifyTitle(title: string): string {
    return (
        title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'autocutsub-video'
    );
}

function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
        return false;
    }
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return true;
    }
    return target.isContentEditable;
}

export interface EditorState {
    project: ProjectPayload;
    presets: SavedStylePreset[];
    builtInPresets: BuiltInStyleTemplate[];
    endpoints: EditorEndpoints;
    crossOriginIsolated: boolean;
    originalFile: File | null;
    originalUrl: string | null;
    cutBlob: Blob | null;
    cutUrl: string | null;
    previewMode: 'original' | 'cut';
    cutSkipped: boolean;
    videoWidth: number;
    videoHeight: number;
    videoRenderHeight: number;
    duration: number;
    currentTime: number;
    audioSampleRate: number | null;
    audioChannelData: Float32Array | null;
    waveformPeaks: Float32Array | null;
    analysis: SilenceAnalysisResult | null;
    isAnalyzingAudio: boolean;
    isCutting: boolean;
    cutStatus: string;
    cutProgress: number;
    isTranscribing: boolean;
    transcribeStatus: string;
    transcribeProgress: number;
    fallbackNotice: string;
    offerManualLocalFallback: boolean;
    isBurning: boolean;
    burnStatus: string;
    burnProgress: number;
    useMultiThreadFfmpeg: boolean;
    isSaving: boolean;
    saveStatusText: string;
    toasts: ToastItem[];
    dragOver: boolean;
    newPresetName: string;
    newPresetDefault: boolean;
    showFindReplace: boolean;
    findQuery: string;
    replaceQuery: string;
    findCaseSensitive: boolean;
    showShortcutsModal: boolean;
    historyVersion: number;

    readonly activeVideoUrl: string | null;
    readonly hasActiveVideo: boolean;
    readonly canTranscribe: boolean;
    readonly activeSubtitleText: string;
    readonly subtitleOverlayStyle: Record<string, string>;
    readonly overlayContainerPositionClass: string;
    readonly canUndo: boolean;
    readonly canRedo: boolean;
    readonly invalidSegmentCount: number;

    init(): void;
    destroy(): void;
    formatTime(seconds: number): string;
    pushToast(
        type: ToastType,
        message: string,
        options?: { action?: ToastAction; persistent?: boolean }
    ): void;
    dismissToast(id: number): void;
    handleToastAction(toast: ToastItem): void;
    handleFileInput(event: Event): void;
    handleDrop(event: DragEvent): void;
    loadLocalVideo(file: File): Promise<void>;
    onVideoLoadedMetadata(videoEl: HTMLVideoElement): void;
    onVideoTimeUpdate(videoEl: HTMLVideoElement): void;
    redrawWaveform(): void;
    scheduleWaveformRedraw(): void;
    seekFromWaveform(event: MouseEvent): void;
    reanalyzeSilence(): void;
    toggleFfmpegMode(): void;
    runAutoCut(): Promise<void>;
    skipAutoCut(): Promise<void>;
    switchPreviewMode(mode: 'original' | 'cut'): void;
    runAutoSubtitle(): Promise<void>;
    runManualLocalFallback(): Promise<void>;
    runLocalWhisper(targetBlob: Blob): Promise<void>;
    captureSegmentSnapshot(): void;
    undoSegments(): void;
    redoSegments(): void;
    addSegment(): void;
    removeSegment(index: number): void;
    splitSegmentAt(index: number): void;
    mergeSegmentWithNext(index: number): void;
    sortSegments(): void;
    applyFindReplace(): void;
    handleSrtImport(event: Event): Promise<void>;
    getSegmentIssue(index: number): SegmentValidationIssue | null;
    seekToSegment(segment: SubtitleSegment): void;
    scheduleSaveProject(): void;
    saveProjectNow(patch?: Partial<ProjectPayload>): Promise<void>;
    scheduleSyncSegments(): void;
    syncSegmentsNow(): Promise<void>;
    applySavedPreset(preset: SavedStylePreset): void;
    applyBuiltInPreset(template: BuiltInStyleTemplate): void;
    saveNewPreset(): Promise<void>;
    deletePreset(presetId: number): Promise<void>;
    exportSrt(): Promise<void>;
    burnInMp4(): Promise<void>;
    toggleShortcutsModal(): void;
    closeShortcutsModal(): void;
}

export function createEditorComponent(): EditorState {
    const rootEl = document.getElementById('autocutsub-editor-root');
    const endpoints: EditorEndpoints = {
        saveProjectUrl: rootEl?.dataset.saveProjectUrl ?? '',
        syncSegmentsUrl: rootEl?.dataset.syncSegmentsUrl ?? '',
        transcribeUrl: rootEl?.dataset.transcribeUrl ?? '',
        presetsUrl: rootEl?.dataset.presetsUrl ?? '',
        exportSrtUrl: rootEl?.dataset.exportSrtUrl ?? '',
    };
    const initialFlashStatus = rootEl?.dataset.flashStatus?.trim() ?? '';

    const initialProject = readJsonElement<ProjectPayload>('autocutsub-project-data', {
        id: 0,
        title: 'Proyek Baru',
        source_filename: null,
        source_duration_seconds: null,
        cut_duration_seconds: null,
        language: 'id',
        transcription_source: 'none',
        transcription_mode: 'auto',
        local_model: 'whisper-small',
        cut_settings: { enabled: true, thresholdDb: -35, minSilenceMs: 450, paddingMs: 120 },
        cut_segments: [],
        style_preset: {
            fontFamily: 'Poppins',
            fontSize: 28,
            primaryColor: '#FFFFFF',
            outlineColor: '#000000',
            outlineWidth: 3,
            backgroundColor: '#000000',
            backgroundOpacity: 0.45,
            position: 'bottom',
            marginV: 48,
            bold: true,
            uppercase: false,
        },
        status: 'draft',
        segments_count: 0,
        segments: [],
        updated_at: null,
    });

    initialProject.style_preset.fontFamily = normalizeFontFamily(initialProject.style_preset.fontFamily);
    const initialPresets = readJsonElement<SavedStylePreset[]>('autocutsub-presets-data', []);

    const apiClient = new ProjectApiClient(endpoints);
    const whisperClient = new WhisperWorkerClient();
    const segmentHistory = new SegmentHistory(30);

    let nextToastId = 1;
    let waveformRafId: number | null = null;
    let saveProjectTimer: number | null = null;
    let syncSegmentsTimer: number | null = null;
    let lastFocusedSegmentsJson = '';
    const toastTimers = new Map<number, number>();

    let resizeListener: (() => void) | null = null;
    let keydownListener: ((event: KeyboardEvent) => void) | null = null;
    let unloadListener: (() => void) | null = null;

    return {
        project: initialProject,
        presets: initialPresets,
        builtInPresets: BUILT_IN_STYLE_PRESETS,
        endpoints,
        crossOriginIsolated: typeof window !== 'undefined' && Boolean(window.crossOriginIsolated),
        originalFile: null,
        originalUrl: null,
        cutBlob: null,
        cutUrl: null,
        previewMode: 'original',
        cutSkipped: initialProject.cut_settings?.enabled === false,
        videoWidth: 1280,
        videoHeight: 720,
        videoRenderHeight: 360,
        duration: 0,
        currentTime: 0,
        audioSampleRate: null,
        audioChannelData: null,
        waveformPeaks: null,
        analysis: null,
        isAnalyzingAudio: false,
        isCutting: false,
        cutStatus: '',
        cutProgress: 0,
        isTranscribing: false,
        transcribeStatus: '',
        transcribeProgress: 0,
        fallbackNotice: '',
        offerManualLocalFallback: false,
        isBurning: false,
        burnStatus: '',
        burnProgress: 0,
        useMultiThreadFfmpeg: false,
        isSaving: false,
        saveStatusText: 'Siap',
        toasts: [],
        dragOver: false,
        newPresetName: '',
        newPresetDefault: false,
        showFindReplace: false,
        findQuery: '',
        replaceQuery: '',
        findCaseSensitive: false,
        showShortcutsModal: false,
        historyVersion: 0,

        get activeVideoUrl(): string | null {
            if (this.previewMode === 'cut' && this.cutUrl) {
                return this.cutUrl;
            }
            return this.originalUrl;
        },

        get hasActiveVideo(): boolean {
            return Boolean(this.originalFile);
        },

        get canTranscribe(): boolean {
            if (!this.originalFile) {
                return false;
            }
            return Boolean(this.cutBlob) || this.cutSkipped || !this.project.cut_settings.enabled;
        },

        get activeSubtitleText(): string {
            const t = this.currentTime;
            const cue = this.project.segments.find(
                (seg) =>
                    t >= Number(seg.start_seconds) && t <= Number(seg.end_seconds) && seg.text.trim() !== ''
            );
            if (!cue) {
                return '';
            }
            return this.project.style_preset.uppercase ? cue.text.toUpperCase() : cue.text;
        },

        get subtitleOverlayStyle(): Record<string, string> {
            return computeOverlayStyle(this.project.style_preset, this.videoHeight, this.videoRenderHeight);
        },

        get overlayContainerPositionClass(): string {
            return getOverlayPositionClass(this.project.style_preset.position);
        },

        get canUndo(): boolean {
            void this.historyVersion;
            return segmentHistory.canUndo;
        },

        get canRedo(): boolean {
            void this.historyVersion;
            return segmentHistory.canRedo;
        },

        get invalidSegmentCount(): number {
            let count = 0;
            for (let i = 0; i < this.project.segments.length; i++) {
                const issue = validateSegment(this.project.segments[i], this.project.segments[i + 1]);
                if (issue?.severity === 'error') {
                    count += 1;
                }
            }
            return count;
        },

        init(): void {
            if (initialFlashStatus) {
                this.pushToast('success', initialFlashStatus);
            }

            unloadListener = () => this.destroy();
            resizeListener = () => {
                const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
                if (videoEl?.clientHeight) {
                    this.videoRenderHeight = videoEl.clientHeight;
                }
                this.scheduleWaveformRedraw();
            };

            keydownListener = (event: KeyboardEvent) => {
                if (event.key === 'Escape' && this.showShortcutsModal) {
                    this.closeShortcutsModal();
                    return;
                }

                const isMod = event.ctrlKey || event.metaKey;
                const editable = isEditableTarget(event.target);

                if (isMod && event.key.toLowerCase() === 's') {
                    event.preventDefault();
                    void Promise.all([this.saveProjectNow(), this.syncSegmentsNow()]).then(() => {
                        this.pushToast('success', 'Perubahan proyek dan segmen tersimpan.');
                    });
                    return;
                }

                if (editable) {
                    return;
                }

                if (event.key === '?') {
                    event.preventDefault();
                    this.toggleShortcutsModal();
                    return;
                }

                if (event.code === 'Space' && this.hasActiveVideo) {
                    event.preventDefault();
                    const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
                    if (videoEl) {
                        if (videoEl.paused) {
                            void videoEl.play().catch(() => undefined);
                        } else {
                            videoEl.pause();
                        }
                    }
                    return;
                }

                if (
                    event.altKey &&
                    (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
                    this.hasActiveVideo
                ) {
                    event.preventDefault();
                    const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
                    if (videoEl) {
                        const delta = event.key === 'ArrowLeft' ? -2 : 2;
                        const maxTime = Number.isFinite(videoEl.duration) ? videoEl.duration : this.duration;
                        const nextTime = Math.min(
                            Math.max(0, maxTime || 0),
                            Math.max(0, videoEl.currentTime + delta)
                        );
                        videoEl.currentTime = nextTime;
                        this.currentTime = nextTime;
                        this.scheduleWaveformRedraw();
                    }
                    return;
                }

                if (isMod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
                    if (this.canUndo) {
                        event.preventDefault();
                        this.undoSegments();
                    }
                    return;
                }

                if (
                    isMod &&
                    ((event.key.toLowerCase() === 'z' && event.shiftKey) || event.key.toLowerCase() === 'y')
                ) {
                    if (this.canRedo) {
                        event.preventDefault();
                        this.redoSegments();
                    }
                }
            };

            window.addEventListener('beforeunload', unloadListener);
            window.addEventListener('resize', resizeListener);
            window.addEventListener('keydown', keydownListener);
        },

        destroy(): void {
            if (unloadListener) {
                window.removeEventListener('beforeunload', unloadListener);
                unloadListener = null;
            }
            if (resizeListener) {
                window.removeEventListener('resize', resizeListener);
                resizeListener = null;
            }
            if (keydownListener) {
                window.removeEventListener('keydown', keydownListener);
                keydownListener = null;
            }
            if (waveformRafId !== null) {
                window.cancelAnimationFrame(waveformRafId);
                waveformRafId = null;
            }
            if (saveProjectTimer !== null) {
                window.clearTimeout(saveProjectTimer);
                saveProjectTimer = null;
            }
            if (syncSegmentsTimer !== null) {
                window.clearTimeout(syncSegmentsTimer);
                syncSegmentsTimer = null;
            }
            toastTimers.forEach((timerId) => window.clearTimeout(timerId));
            toastTimers.clear();

            if (this.originalUrl) {
                URL.revokeObjectURL(this.originalUrl);
            }
            if (this.cutUrl) {
                URL.revokeObjectURL(this.cutUrl);
            }
            whisperClient.terminate();
        },

        formatTime(seconds: number): string {
            return formatDisplayTime(seconds);
        },

        pushToast(
            type: ToastType,
            message: string,
            options: { action?: ToastAction; persistent?: boolean } = {}
        ): void {
            const id = nextToastId++;
            const item: ToastItem = {
                id,
                type,
                message,
                action: options.action,
            };

            this.toasts.push(item);
            if (this.toasts.length > 4) {
                const removed = this.toasts.shift();
                if (removed) {
                    const oldTimer = toastTimers.get(removed.id);
                    if (oldTimer !== undefined) {
                        window.clearTimeout(oldTimer);
                        toastTimers.delete(removed.id);
                    }
                }
            }

            if (!options.persistent && !options.action) {
                const timerId = window.setTimeout(() => {
                    this.dismissToast(id);
                }, 5500);
                toastTimers.set(id, timerId);
            }
        },

        dismissToast(id: number): void {
            const timerId = toastTimers.get(id);
            if (timerId !== undefined) {
                window.clearTimeout(timerId);
                toastTimers.delete(id);
            }
            this.toasts = this.toasts.filter((t) => t.id !== id);
        },

        handleToastAction(toast: ToastItem): void {
            if (!toast.action) {
                return;
            }
            if (toast.action.handlerKey === 'manual-local-fallback') {
                this.dismissToast(toast.id);
                void this.runManualLocalFallback();
            }
        },

        handleFileInput(event: Event): void {
            const input = event.target as HTMLInputElement;
            const file = input.files?.[0];
            if (file) {
                void this.loadLocalVideo(file);
            }
        },

        handleDrop(event: DragEvent): void {
            this.dragOver = false;
            const file = event.dataTransfer?.files?.[0];
            if (file) {
                void this.loadLocalVideo(file);
            }
        },

        async loadLocalVideo(file: File): Promise<void> {
            const isVideo =
                file.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(file.name);
            if (!isVideo) {
                this.pushToast('error', 'Pilih berkas video yang didukung (MP4, MOV, WebM, atau MKV).');
                return;
            }

            if (this.originalUrl) {
                URL.revokeObjectURL(this.originalUrl);
            }
            if (this.cutUrl) {
                URL.revokeObjectURL(this.cutUrl);
            }

            this.originalFile = file;
            this.originalUrl = URL.createObjectURL(file);
            this.cutBlob = null;
            this.cutUrl = null;
            this.previewMode = 'original';
            this.cutSkipped = !this.project.cut_settings.enabled;
            this.fallbackNotice = '';
            this.offerManualLocalFallback = false;
            this.project.source_filename = file.name;
            this.isAnalyzingAudio = true;

            try {
                const decoded = await decodeVideoAudio(file);
                this.audioSampleRate = decoded.sampleRate;
                this.audioChannelData = decoded.channelData;
                this.waveformPeaks = decoded.peaks;
                this.duration = decoded.duration;
                this.project.source_duration_seconds = Number(decoded.duration.toFixed(3));
                this.reanalyzeSilence();
                void this.saveProjectNow({
                    source_filename: file.name,
                    source_duration_seconds: this.project.source_duration_seconds,
                });
                this.pushToast('info', `Audio "${file.name}" berhasil dianalisis.`);
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof Error
                        ? `Gagal membaca audio video: ${err.message}`
                        : 'Gagal membaca trek audio dari video lokal.'
                );
            } finally {
                this.isAnalyzingAudio = false;
                window.setTimeout(() => this.scheduleWaveformRedraw(), 50);
            }
        },

        onVideoLoadedMetadata(videoEl: HTMLVideoElement): void {
            if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
                this.videoWidth = videoEl.videoWidth;
                this.videoHeight = videoEl.videoHeight;
            }
            if (videoEl.clientHeight > 0) {
                this.videoRenderHeight = videoEl.clientHeight;
            }
            if (
                Number.isFinite(videoEl.duration) &&
                videoEl.duration > 0 &&
                this.previewMode === 'original'
            ) {
                this.duration = videoEl.duration;
            }
            this.scheduleWaveformRedraw();
        },

        onVideoTimeUpdate(videoEl: HTMLVideoElement): void {
            this.currentTime = videoEl.currentTime || 0;
            if (videoEl.clientHeight > 0) {
                this.videoRenderHeight = videoEl.clientHeight;
            }
            this.scheduleWaveformRedraw();
        },

        redrawWaveform(): void {
            const canvas = document.getElementById('editor-waveform-canvas') as HTMLCanvasElement | null;
            if (!canvas || !this.waveformPeaks || this.duration <= 0) {
                return;
            }
            const displayTime = this.previewMode === 'original' ? this.currentTime : 0;
            drawWaveform(
                canvas,
                this.waveformPeaks,
                this.duration,
                this.analysis?.speechSegments ?? [],
                displayTime
            );
        },

        scheduleWaveformRedraw(): void {
            if (waveformRafId !== null) {
                return;
            }
            waveformRafId = window.requestAnimationFrame(() => {
                waveformRafId = null;
                this.redrawWaveform();
            });
        },

        seekFromWaveform(event: MouseEvent): void {
            const canvas = event.currentTarget as HTMLCanvasElement;
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!canvas || !videoEl || this.duration <= 0) {
                return;
            }
            if (this.previewMode !== 'original') {
                this.switchPreviewMode('original');
            }
            const rect = canvas.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / Math.max(1, rect.width)));
            const targetTime = ratio * this.duration;
            videoEl.currentTime = targetTime;
            this.currentTime = targetTime;
            this.scheduleWaveformRedraw();
        },

        reanalyzeSilence(): void {
            if (!this.audioChannelData || !this.audioSampleRate || this.duration <= 0) {
                return;
            }
            this.analysis = detectSpeechSegments(
                this.audioChannelData,
                this.audioSampleRate,
                this.duration,
                this.project.cut_settings
            );
            this.project.cut_segments = this.analysis.speechSegments;
            this.scheduleWaveformRedraw();
            this.scheduleSaveProject();
        },

        toggleFfmpegMode(): void {
            ffmpegService.setPreferMultiThread(this.useMultiThreadFfmpeg);
            this.pushToast(
                'info',
                this.useMultiThreadFfmpeg
                    ? 'Engine FFmpeg beralih ke Multi-Thread (Eksperimental).'
                    : 'Engine FFmpeg beralih ke mode Stabil (Single-Thread).'
            );
        },

        async runAutoCut(): Promise<void> {
            if (!this.originalFile) {
                this.pushToast('error', 'Pilih video lokal terlebih dahulu sebelum menjalankan Auto Cut.');
                return;
            }
            if (!this.analysis || this.analysis.speechSegments.length === 0) {
                this.pushToast(
                    'error',
                    'Tidak ada segmen suara terdeteksi. Turunkan Threshold dB atau klik "Lewati Cut".'
                );
                return;
            }

            this.isCutting = true;
            this.cutStatus = 'Menyiapkan engine FFmpeg.wasm...';
            this.cutProgress = 5;

            try {
                const resultBlob = await ffmpegService.cutVideo(
                    this.originalFile,
                    this.analysis.speechSegments,
                    this.duration,
                    (pct) => {
                        this.cutProgress = pct;
                    },
                    (status) => {
                        this.cutStatus = status;
                    }
                );

                if (this.cutUrl) {
                    URL.revokeObjectURL(this.cutUrl);
                }

                this.cutBlob = resultBlob;
                this.cutUrl = URL.createObjectURL(resultBlob);
                this.previewMode = 'cut';
                this.cutSkipped = false;
                this.project.cut_settings.enabled = true;
                this.project.cut_duration_seconds = this.analysis.keptDuration;
                this.project.status = 'cut_ready';

                await this.saveProjectNow({
                    cut_settings: this.project.cut_settings,
                    cut_segments: this.analysis.speechSegments,
                    cut_duration_seconds: this.analysis.keptDuration,
                    status: 'cut_ready',
                });

                this.pushToast(
                    'success',
                    `Auto Cut selesai! Hemat ${this.analysis.savedPercent}% durasi hening.`
                );
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof Error ? err.message : 'Gagal menjalankan Auto Cut No Voice.'
                );
            } finally {
                this.isCutting = false;
            }
        },

        async skipAutoCut(): Promise<void> {
            if (!this.originalFile) {
                this.pushToast('error', 'Pilih video lokal terlebih dahulu.');
                return;
            }
            this.cutBlob = null;
            if (this.cutUrl) {
                URL.revokeObjectURL(this.cutUrl);
                this.cutUrl = null;
            }
            this.previewMode = 'original';
            this.cutSkipped = true;
            this.project.cut_settings.enabled = false;
            this.project.cut_duration_seconds = this.project.source_duration_seconds;
            this.project.status = 'cut_ready';

            await this.saveProjectNow({
                cut_settings: this.project.cut_settings,
                cut_duration_seconds: this.project.source_duration_seconds,
                status: 'cut_ready',
            });

            this.pushToast('info', 'Auto Cut dilewati. Langkah 2 akan memproses video asli secara utuh.');
        },

        switchPreviewMode(mode: 'original' | 'cut'): void {
            if (mode === 'cut' && !this.cutUrl) {
                return;
            }
            this.previewMode = mode;
            this.currentTime = 0;
            this.scheduleWaveformRedraw();
        },

        async runAutoSubtitle(): Promise<void> {
            this.fallbackNotice = '';
            this.offerManualLocalFallback = false;

            if (!this.originalFile) {
                this.pushToast('error', 'Pilih video lokal terlebih dahulu.');
                return;
            }

            if (!this.canTranscribe) {
                this.pushToast(
                    'error',
                    'Jalankan Langkah 1 (Auto Cut No Voice) atau klik "Lewati Cut" terlebih dahulu agar timestamp subtitle 100% sinkron.'
                );
                return;
            }

            const targetBlob = this.cutBlob ?? this.originalFile;
            const mode = this.project.transcription_mode;

            this.isTranscribing = true;
            this.transcribeProgress = 5;

            try {
                if (mode === 'local') {
                    await this.runLocalWhisper(targetBlob);
                    return;
                }

                this.transcribeStatus = 'Mengekstrak audio MP3 ringan (16 kHz mono)...';
                const mp3Blob = await ffmpegService.extractAudioMp3(
                    targetBlob,
                    (pct) => {
                        this.transcribeProgress = Math.max(5, Math.round(pct * 0.35));
                    },
                    (status) => {
                        this.transcribeStatus = status;
                    }
                );

                this.transcribeStatus = 'Mengirim audio ke Groq Whisper API (whisper-large-v3-turbo)...';
                this.transcribeProgress = 45;

                let payload: TranscribeApiResponse | null = null;
                let response: Response | null = null;
                let networkFailure: unknown = null;

                try {
                    const result = await apiClient.transcribeAudio(mp3Blob, this.project.language || '');
                    response = result.response;
                    payload = result.payload;
                } catch (fetchErr) {
                    networkFailure = fetchErr;
                }

                if (networkFailure) {
                    if (mode === 'auto') {
                        payload = {
                            fallback: true,
                            source: 'fallback',
                            message:
                                networkFailure instanceof Error
                                    ? `Gagal menghubungi API (${networkFailure.message}). Beralih ke Whisper lokal.`
                                    : 'Gagal menghubungi server. Beralih ke Whisper lokal.',
                        };
                    } else {
                        throw networkFailure instanceof Error
                            ? networkFailure
                            : new Error('Gagal menghubungi server.');
                    }
                } else if (response) {
                    if (!response.ok) {
                        const errMessage = (payload as { message?: string } | null)?.message;
                        if (response.status === 422) {
                            throw new Error(
                                errMessage || 'Berkas audio gagal validasi di server (HTTP 422).'
                            );
                        }
                        if (response.status === 429) {
                            if (mode === 'auto') {
                                payload = {
                                    fallback: true,
                                    source: 'fallback',
                                    message:
                                        errMessage ||
                                        'Batas permintaan API tercapai. Beralih ke Whisper lokal.',
                                };
                            } else {
                                throw new Error(errMessage || 'Batas permintaan API tercapai (HTTP 429).');
                            }
                        } else {
                            const errMsg = `Server mengembalikan HTTP ${response.status}.`;
                            if (mode === 'auto') {
                                payload = {
                                    fallback: true,
                                    source: 'fallback',
                                    message: errMsg,
                                };
                            } else {
                                this.offerManualLocalFallback = true;
                                throw new Error(`${errMsg} (Mode saat ini: Khusus API).`);
                            }
                        }
                    }
                }

                if (payload && !payload.fallback && Array.isArray(payload.segments)) {
                    if (this.project.segments.length > 0) {
                        segmentHistory.push(this.project.segments);
                        this.historyVersion += 1;
                    }
                    this.project.segments = payload.segments.map((seg, idx) => ({
                        sequence: idx + 1,
                        start_seconds: seg.start,
                        end_seconds: seg.end,
                        text: seg.text,
                    }));
                    this.project.transcription_source = 'groq';
                    this.transcribeProgress = 100;
                    await this.syncSegmentsNow();
                    this.pushToast(
                        'success',
                        `Transkripsi Groq berhasil (${this.project.segments.length} segmen).`
                    );
                    return;
                }

                const reasonMsg = payload?.message || 'Jalur Groq API tidak tersedia saat ini.';

                if (mode === 'api') {
                    this.offerManualLocalFallback = true;
                    throw new Error(`${reasonMsg} (Mode saat ini: Khusus API).`);
                }

                this.fallbackNotice = reasonMsg;
                await this.runLocalWhisper(targetBlob);
            } catch (err) {
                const message = err instanceof Error ? err.message : 'Proses Auto Subtitle gagal dijalankan.';
                this.pushToast('error', message, {
                    action: this.offerManualLocalFallback
                        ? { label: 'Jalankan Whisper Lokal', handlerKey: 'manual-local-fallback' }
                        : undefined,
                });
            } finally {
                this.isTranscribing = false;
            }
        },

        async runManualLocalFallback(): Promise<void> {
            const targetBlob = this.cutBlob ?? this.originalFile;
            if (!targetBlob) {
                return;
            }
            this.offerManualLocalFallback = false;
            this.isTranscribing = true;
            this.transcribeProgress = 5;

            try {
                await this.runLocalWhisper(targetBlob);
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof Error ? err.message : 'Transkripsi lokal gagal dijalankan.'
                );
            } finally {
                this.isTranscribing = false;
            }
        },

        async runLocalWhisper(targetBlob: Blob): Promise<void> {
            this.transcribeStatus = 'Menyiapkan audio PCM 16 kHz untuk Whisper lokal...';
            this.transcribeProgress = 20;

            const pcm16k = await extractPcm16kMono(targetBlob);
            const selectedModel = this.project.local_model || 'whisper-small';

            const result = await whisperClient.transcribe(
                pcm16k,
                selectedModel,
                this.project.language || 'id',
                {
                    onProgress: (pct, file) => {
                        this.transcribeProgress = pct;
                        if (file) {
                            this.transcribeStatus = `Mengunduh / memuat model (${file})...`;
                        }
                    },
                    onStatus: (message) => {
                        this.transcribeStatus = message;
                    },
                }
            );

            if (this.project.segments.length > 0) {
                segmentHistory.push(this.project.segments);
                this.historyVersion += 1;
            }

            this.project.segments = result.segments;
            this.project.transcription_source =
                result.model === 'whisper-base' ? 'local_base' : 'local_small';
            this.transcribeProgress = 100;

            await this.syncSegmentsNow();
            this.pushToast(
                'success',
                `Transkripsi lokal (${result.model} via ${result.device.toUpperCase()}) selesai: ${this.project.segments.length} segmen.`
            );
        },

        captureSegmentSnapshot(): void {
            const serialized = JSON.stringify(
                this.project.segments.map((s) => [s.start_seconds, s.end_seconds, s.text])
            );
            if (serialized === lastFocusedSegmentsJson) {
                return;
            }
            lastFocusedSegmentsJson = serialized;
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;
        },

        undoSegments(): void {
            const previous = segmentHistory.undo(this.project.segments);
            if (!previous) {
                return;
            }
            this.project.segments = previous;
            lastFocusedSegmentsJson = '';
            this.historyVersion += 1;
            this.scheduleSyncSegments();
            this.pushToast('info', 'Perubahan segmen dibatalkan (Undo).');
        },

        redoSegments(): void {
            const next = segmentHistory.redo(this.project.segments);
            if (!next) {
                return;
            }
            this.project.segments = next;
            lastFocusedSegmentsJson = '';
            this.historyVersion += 1;
            this.scheduleSyncSegments();
            this.pushToast('info', 'Perubahan segmen dikembalikan (Redo).');
        },

        addSegment(): void {
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            const last = this.project.segments[this.project.segments.length - 1];
            const start = last
                ? Number((Number(last.end_seconds) + 0.1).toFixed(3))
                : Number(this.currentTime.toFixed(3));
            const end = Number((start + 2.0).toFixed(3));

            this.project.segments.push({
                sequence: this.project.segments.length + 1,
                start_seconds: start,
                end_seconds: end,
                text: 'Teks subtitle baru',
            });
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
        },

        removeSegment(index: number): void {
            if (index < 0 || index >= this.project.segments.length) {
                return;
            }
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            this.project.segments.splice(index, 1);
            this.project.segments.forEach((seg, idx) => {
                seg.sequence = idx + 1;
            });
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
        },

        splitSegmentAt(index: number): void {
            if (index < 0 || index >= this.project.segments.length) {
                return;
            }
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            this.project.segments = splitSegment(this.project.segments, index);
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
            this.pushToast('info', `Segmen #${index + 1} dipecah menjadi dua.`);
        },

        mergeSegmentWithNext(index: number): void {
            if (index < 0 || index >= this.project.segments.length - 1) {
                return;
            }
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            this.project.segments = mergeAdjacentSegments(this.project.segments, index);
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
            this.pushToast('info', `Segmen #${index + 1} dan #${index + 2} digabungkan.`);
        },

        sortSegments(): void {
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            this.project.segments.sort((a, b) => Number(a.start_seconds) - Number(b.start_seconds));
            this.project.segments.forEach((seg, idx) => {
                seg.sequence = idx + 1;
            });
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
        },

        applyFindReplace(): void {
            const query = this.findQuery;
            if (!query) {
                this.pushToast('warning', 'Masukkan teks yang ingin dicari terlebih dahulu.');
                return;
            }

            const { segments, replacedCount } = replaceInSegments(
                this.project.segments,
                query,
                this.replaceQuery,
                this.findCaseSensitive
            );

            if (replacedCount === 0) {
                this.pushToast('info', `Tidak ditemukan kecocokan untuk "${query}".`);
                return;
            }

            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;
            this.project.segments = segments;
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
            this.pushToast('success', `${replacedCount} kecocokan berhasil diganti.`);
        },

        async handleSrtImport(event: Event): Promise<void> {
            const input = event.target as HTMLInputElement;
            const file = input.files?.[0];
            input.value = '';

            if (!file) {
                return;
            }

            try {
                const rawText = await file.text();
                const parsed = parseSrt(rawText);

                if (parsed.length === 0) {
                    this.pushToast('error', 'Berkas .SRT kosong atau format timestamp tidak valid.');
                    return;
                }

                segmentHistory.push(this.project.segments);
                this.historyVersion += 1;
                this.project.segments = parsed;
                this.project.transcription_source = 'manual';
                lastFocusedSegmentsJson = '';

                await this.syncSegmentsNow();
                this.pushToast('success', `Berhasil mengimpor ${parsed.length} segmen dari "${file.name}".`);
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof Error
                        ? `Gagal membaca .SRT: ${err.message}`
                        : 'Gagal mengimpor berkas .SRT.'
                );
            }
        },

        getSegmentIssue(index: number): SegmentValidationIssue | null {
            const seg = this.project.segments[index];
            if (!seg) {
                return null;
            }
            return validateSegment(seg, this.project.segments[index + 1]);
        },

        seekToSegment(segment: SubtitleSegment): void {
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!videoEl) {
                return;
            }
            const target = Math.max(0, Number(segment.start_seconds) || 0);
            videoEl.currentTime = target;
            this.currentTime = target;
            this.scheduleWaveformRedraw();
        },

        scheduleSaveProject(): void {
            if (saveProjectTimer !== null) {
                window.clearTimeout(saveProjectTimer);
            }
            this.saveStatusText = 'Menunggu simpan...';
            saveProjectTimer = window.setTimeout(() => {
                void this.saveProjectNow();
            }, 1000);
        },

        async saveProjectNow(patch?: Partial<ProjectPayload>): Promise<void> {
            if (saveProjectTimer !== null) {
                window.clearTimeout(saveProjectTimer);
                saveProjectTimer = null;
            }

            if (!this.endpoints.saveProjectUrl) {
                return;
            }

            this.isSaving = true;
            this.saveStatusText = 'Menyimpan...';

            const body = patch ?? {
                title: this.project.title,
                source_filename: this.project.source_filename,
                source_duration_seconds: this.project.source_duration_seconds,
                cut_duration_seconds: this.project.cut_duration_seconds,
                language: this.project.language,
                transcription_mode: this.project.transcription_mode,
                local_model: this.project.local_model,
                cut_settings: this.project.cut_settings,
                cut_segments: this.project.cut_segments,
                style_preset: this.project.style_preset,
                status: this.project.status,
            };

            try {
                const json = await apiClient.saveProject(body);
                if (json.data) {
                    this.project.status = json.data.status;
                }
                this.saveStatusText = 'Tersimpan';
            } catch {
                this.saveStatusText = 'Gagal simpan otomatis';
            } finally {
                this.isSaving = false;
            }
        },

        scheduleSyncSegments(): void {
            if (syncSegmentsTimer !== null) {
                window.clearTimeout(syncSegmentsTimer);
            }
            this.saveStatusText = 'Menunggu simpan segmen...';
            syncSegmentsTimer = window.setTimeout(() => {
                void this.syncSegmentsNow();
            }, 1200);
        },

        async syncSegmentsNow(): Promise<void> {
            if (syncSegmentsTimer !== null) {
                window.clearTimeout(syncSegmentsTimer);
                syncSegmentsTimer = null;
            }

            if (!this.endpoints.syncSegmentsUrl) {
                return;
            }

            this.isSaving = true;
            this.saveStatusText = 'Menyimpan segmen...';

            const normalized = this.project.segments
                .map((seg) => {
                    const start = Math.max(0, Number(seg.start_seconds) || 0);
                    const end = Math.max(start, Number(seg.end_seconds) || start);
                    return {
                        start_seconds: Number(start.toFixed(3)),
                        end_seconds: Number(end.toFixed(3)),
                        text: seg.text.trim(),
                    };
                })
                .filter((seg) => seg.text !== '');

            try {
                const json = await apiClient.syncSegments({
                    segments: normalized,
                    transcription_source: this.project.transcription_source,
                    language: this.project.language,
                });
                if (json.data) {
                    this.project.segments = json.data.segments;
                    this.project.status = json.data.status;
                }
                this.saveStatusText = 'Segmen tersimpan';
            } catch {
                this.saveStatusText = 'Gagal simpan segmen';
            } finally {
                this.isSaving = false;
            }
        },

        applySavedPreset(preset: SavedStylePreset): void {
            this.project.style_preset = {
                ...this.project.style_preset,
                ...preset.settings,
                fontFamily: normalizeFontFamily(preset.settings.fontFamily || 'Poppins'),
            };
            this.scheduleSaveProject();
            this.pushToast('info', `Preset "${preset.name}" diterapkan.`);
        },

        applyBuiltInPreset(template: BuiltInStyleTemplate): void {
            this.project.style_preset = {
                ...template.settings,
            };
            this.scheduleSaveProject();
            this.pushToast('info', `Template "${template.name}" diterapkan.`);
        },

        async saveNewPreset(): Promise<void> {
            const name = this.newPresetName.trim();
            if (!name) {
                this.pushToast('warning', 'Masukkan nama preset gaya terlebih dahulu.');
                return;
            }

            try {
                const created = await apiClient.createPreset({
                    name,
                    settings: this.project.style_preset,
                    is_default: this.newPresetDefault,
                });
                if (this.newPresetDefault) {
                    this.presets.forEach((p) => {
                        p.is_default = false;
                    });
                }
                this.presets.unshift(created);
                this.newPresetName = '';
                this.newPresetDefault = false;
                this.pushToast('success', `Preset "${created.name}" disimpan.`);
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof ApiHttpError || err instanceof Error
                        ? err.message
                        : 'Gagal menyimpan preset.'
                );
            }
        },

        async deletePreset(presetId: number): Promise<void> {
            try {
                await apiClient.deletePreset(presetId);
                this.presets = this.presets.filter((p) => p.id !== presetId);
                this.pushToast('info', 'Preset gaya dihapus.');
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof ApiHttpError || err instanceof Error
                        ? err.message
                        : 'Gagal menghapus preset.'
                );
            }
        },

        async exportSrt(): Promise<void> {
            await this.syncSegmentsNow();

            if (this.endpoints.exportSrtUrl) {
                window.location.href = this.endpoints.exportSrtUrl;
                return;
            }

            const srtContent = buildSrt(this.project.segments);
            const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${slugifyTitle(this.project.title)}.srt`;
            link.click();
            URL.revokeObjectURL(url);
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

            await this.syncSegmentsNow();
            this.isBurning = true;
            this.burnStatus = 'Menyiapkan engine FFmpeg.wasm...';
            this.burnProgress = 5;

            try {
                const outputBlob = await ffmpegService.burnSubtitles(
                    targetBlob,
                    this.project.segments,
                    this.project.style_preset,
                    { width: this.videoWidth, height: this.videoHeight },
                    (pct) => {
                        this.burnProgress = pct;
                    },
                    (status) => {
                        this.burnStatus = status;
                    }
                );

                const url = URL.createObjectURL(outputBlob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `${slugifyTitle(this.project.title)}-subtitled.mp4`;
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.setTimeout(() => URL.revokeObjectURL(url), 5000);

                this.project.status = 'exported';
                await this.saveProjectNow({
                    style_preset: this.project.style_preset,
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

        toggleShortcutsModal(): void {
            this.showShortcutsModal = !this.showShortcutsModal;
        },

        closeShortcutsModal(): void {
            this.showShortcutsModal = false;
        },
    };
}

export { cloneSegments };

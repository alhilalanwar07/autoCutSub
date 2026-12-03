import type {
    EditorEndpoints,
    LocalWhisperModel,
    ProjectPayload,
    SavedStylePreset,
    SilenceAnalysisResult,
    StylePreset,
    SubtitleSegment,
    TranscribeApiResponse,
    WhisperProgressPayload,
} from './types';
import {
    decodeVideoAudio,
    detectSpeechSegments,
    drawWaveform,
    extractPcm16kMono,
} from './audio/silenceDetector';
import { buildSrt, formatDisplayTime, normalizeFontFamily } from './subtitles/srtClient';
import { ffmpegService } from './workers/ffmpegService';
import { toCoiAssetUrl } from './workers/coiAssetUrl';
import whisperWorkerUrl from './workers/whisper.worker?worker&url';

function getCsrfToken(): string {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]');
    return meta?.content ?? '';
}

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

function hexToRgba(hex: string, opacity: number): string {
    const cleaned = hex.trim();
    const match = /^#([0-9a-fA-F]{6})$/.exec(cleaned);
    if (!match) {
        return `rgba(0, 0, 0, ${opacity})`;
    }
    const intVal = parseInt(match[1], 16);
    const r = (intVal >> 16) & 255;
    const g = (intVal >> 8) & 255;
    const b = intVal & 255;
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function slugifyTitle(title: string): string {
    return (
        title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'autocutsub-video'
    );
}

interface EditorState {
    project: ProjectPayload;
    presets: SavedStylePreset[];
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
    errorMessage: string;
    successMessage: string;
    dragOver: boolean;
    newPresetName: string;
    newPresetDefault: boolean;
    whisperWorker: Worker | null;
    saveProjectTimer: number | null;
    syncSegmentsTimer: number | null;

    readonly activeVideoUrl: string | null;
    readonly hasActiveVideo: boolean;
    readonly canTranscribe: boolean;
    readonly activeSubtitleText: string;
    readonly subtitleOverlayStyle: Record<string, string>;
    readonly overlayContainerPositionClass: string;

    init(): void;
    destroy(): void;
    formatTime(seconds: number): string;
    handleFileInput(event: Event): void;
    handleDrop(event: DragEvent): void;
    loadLocalVideo(file: File): Promise<void>;
    onVideoLoadedMetadata(videoEl: HTMLVideoElement): void;
    onVideoTimeUpdate(videoEl: HTMLVideoElement): void;
    redrawWaveform(): void;
    seekFromWaveform(event: MouseEvent): void;
    reanalyzeSilence(): void;
    toggleFfmpegMode(): void;
    runAutoCut(): Promise<void>;
    skipAutoCut(): Promise<void>;
    switchPreviewMode(mode: 'original' | 'cut'): void;
    runAutoSubtitle(): Promise<void>;
    runManualLocalFallback(): Promise<void>;
    runLocalWhisper(targetBlob: Blob): Promise<void>;
    addSegment(): void;
    removeSegment(index: number): void;
    sortSegments(): void;
    seekToSegment(segment: SubtitleSegment): void;
    scheduleSaveProject(): void;
    saveProjectNow(patch?: Partial<ProjectPayload>): Promise<void>;
    scheduleSyncSegments(): void;
    syncSegmentsNow(): Promise<void>;
    applySavedPreset(preset: SavedStylePreset): void;
    saveNewPreset(): Promise<void>;
    deletePreset(presetId: number): Promise<void>;
    exportSrt(): Promise<void>;
    burnInMp4(): Promise<void>;
    clearAlerts(): void;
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

    return {
        project: initialProject,
        presets: initialPresets,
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
        errorMessage: '',
        successMessage: '',
        dragOver: false,
        newPresetName: '',
        newPresetDefault: false,
        whisperWorker: null,
        saveProjectTimer: null,
        syncSegmentsTimer: null,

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
                (seg) => t >= Number(seg.start_seconds) && t <= Number(seg.end_seconds) && seg.text.trim() !== ''
            );
            if (!cue) {
                return '';
            }
            return this.project.style_preset.uppercase ? cue.text.toUpperCase() : cue.text;
        },

        get subtitleOverlayStyle(): Record<string, string> {
            const style: StylePreset = this.project.style_preset;
            const scale = this.videoHeight > 0 ? this.videoRenderHeight / this.videoHeight : 0.5;
            const scaledFontPx = Math.max(12, Math.round(style.fontSize * scale));
            const scaledMarginPx = Math.max(8, Math.round(style.marginV * scale));
            const stroke = Math.max(0, Math.round(style.outlineWidth * Math.max(0.6, scale * 1.4)));
            const outlineHex = style.outlineColor || '#000000';
            const textShadow =
                stroke > 0
                    ? `${stroke}px ${stroke}px 0 ${outlineHex}, -${stroke}px ${stroke}px 0 ${outlineHex}, ${stroke}px -${stroke}px 0 ${outlineHex}, -${stroke}px -${stroke}px 0 ${outlineHex}`
                    : 'none';

            return {
                fontFamily: `'${normalizeFontFamily(style.fontFamily)}', sans-serif`,
                fontSize: `${scaledFontPx}px`,
                fontWeight: style.bold ? '700' : '400',
                color: style.primaryColor || '#FFFFFF',
                backgroundColor: hexToRgba(style.backgroundColor || '#000000', Number(style.backgroundOpacity ?? 0.45)),
                textShadow,
                marginTop: style.position === 'top' ? `${scaledMarginPx}px` : '0px',
                marginBottom: style.position === 'bottom' ? `${scaledMarginPx}px` : '0px',
            };
        },

        get overlayContainerPositionClass(): string {
            if (this.project.style_preset.position === 'top') {
                return 'items-start';
            }
            if (this.project.style_preset.position === 'middle') {
                return 'items-center';
            }
            return 'items-end';
        },

        init(): void {
            window.addEventListener('beforeunload', () => this.destroy());
            window.addEventListener('resize', () => {
                const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
                if (videoEl?.clientHeight) {
                    this.videoRenderHeight = videoEl.clientHeight;
                }
                this.redrawWaveform();
            });
        },

        destroy(): void {
            if (this.originalUrl) {
                URL.revokeObjectURL(this.originalUrl);
            }
            if (this.cutUrl) {
                URL.revokeObjectURL(this.cutUrl);
            }
            if (this.whisperWorker) {
                this.whisperWorker.terminate();
                this.whisperWorker = null;
            }
        },

        formatTime(seconds: number): string {
            return formatDisplayTime(seconds);
        },

        clearAlerts(): void {
            this.errorMessage = '';
            this.successMessage = '';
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
            this.clearAlerts();

            const isVideo =
                file.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(file.name);
            if (!isVideo) {
                this.errorMessage = 'Pilih berkas video yang didukung (MP4, MOV, WebM, atau MKV).';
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
            } catch (err) {
                this.errorMessage =
                    err instanceof Error
                        ? `Gagal membaca audio video: ${err.message}`
                        : 'Gagal membaca trek audio dari video lokal.';
            } finally {
                this.isAnalyzingAudio = false;
                setTimeout(() => this.redrawWaveform(), 50);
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
            if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
                if (this.previewMode === 'original') {
                    this.duration = videoEl.duration;
                }
            }
            this.redrawWaveform();
        },

        onVideoTimeUpdate(videoEl: HTMLVideoElement): void {
            this.currentTime = videoEl.currentTime || 0;
            if (videoEl.clientHeight > 0) {
                this.videoRenderHeight = videoEl.clientHeight;
            }
            this.redrawWaveform();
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
            this.redrawWaveform();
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
            this.redrawWaveform();
            this.scheduleSaveProject();
        },

        toggleFfmpegMode(): void {
            ffmpegService.setPreferMultiThread(this.useMultiThreadFfmpeg);
        },

        async runAutoCut(): Promise<void> {
            this.clearAlerts();

            if (!this.originalFile) {
                this.errorMessage = 'Pilih video lokal terlebih dahulu sebelum menjalankan Auto Cut.';
                return;
            }
            if (!this.analysis || this.analysis.speechSegments.length === 0) {
                this.errorMessage = 'Tidak ada segmen suara terdeteksi. Turunkan Threshold dB atau klik "Lewati Cut".';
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

                this.successMessage = `Auto Cut selesai! Hemat ${this.analysis.savedPercent}% durasi hening.`;
            } catch (err) {
                this.errorMessage =
                    err instanceof Error ? err.message : 'Gagal menjalankan Auto Cut No Voice.';
            } finally {
                this.isCutting = false;
            }
        },

        async skipAutoCut(): Promise<void> {
            this.clearAlerts();
            if (!this.originalFile) {
                this.errorMessage = 'Pilih video lokal terlebih dahulu.';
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

            this.successMessage = 'Auto Cut dilewati. Langkah 2 akan memproses video asli secara utuh.';
        },

        switchPreviewMode(mode: 'original' | 'cut'): void {
            if (mode === 'cut' && !this.cutUrl) {
                return;
            }
            this.previewMode = mode;
            this.currentTime = 0;
            this.redrawWaveform();
        },

        async runAutoSubtitle(): Promise<void> {
            this.clearAlerts();
            this.fallbackNotice = '';
            this.offerManualLocalFallback = false;

            if (!this.originalFile) {
                this.errorMessage = 'Pilih video lokal terlebih dahulu.';
                return;
            }

            if (!this.canTranscribe) {
                this.errorMessage =
                    'Jalankan Langkah 1 (Auto Cut No Voice) atau klik "Lewati Cut" terlebih dahulu agar timestamp subtitle 100% sinkron.';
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

                const formData = new FormData();
                formData.append('audio', mp3Blob, 'audio.mp3');
                if (this.project.language) {
                    formData.append('language', this.project.language);
                }

                let response: Response | null = null;
                let payload: TranscribeApiResponse | null = null;
                let networkFailure: unknown = null;

                try {
                    response = await fetch(this.endpoints.transcribeUrl, {
                        method: 'POST',
                        headers: {
                            'X-CSRF-TOKEN': getCsrfToken(),
                            Accept: 'application/json',
                        },
                        body: formData,
                    });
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
                    if (response.ok) {
                        payload = (await response.json()) as TranscribeApiResponse;
                    } else if (response.status === 422) {
                        const errJson = (await response.json().catch(() => ({}))) as { message?: string };
                        throw new Error(errJson.message || 'Berkas audio gagal validasi di server (HTTP 422).');
                    } else if (response.status === 429) {
                        const errJson = (await response.json().catch(() => ({}))) as { message?: string };
                        if (mode === 'auto') {
                            payload = {
                                fallback: true,
                                source: 'fallback',
                                message: errJson.message || 'Batas permintaan API tercapai. Beralih ke Whisper lokal.',
                            };
                        } else {
                            throw new Error(errJson.message || 'Batas permintaan API tercapai (HTTP 429).');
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

                if (payload && !payload.fallback && Array.isArray(payload.segments)) {
                    this.project.segments = payload.segments.map((seg, idx) => ({
                        sequence: idx + 1,
                        start_seconds: seg.start,
                        end_seconds: seg.end,
                        text: seg.text,
                    }));
                    this.project.transcription_source = 'groq';
                    this.transcribeProgress = 100;
                    await this.syncSegmentsNow();
                    this.successMessage = `Transkripsi Groq berhasil (${this.project.segments.length} segmen).`;
                    return;
                }

                const reasonMsg =
                    payload?.message || 'Jalur Groq API tidak tersedia saat ini.';

                if (mode === 'api') {
                    this.offerManualLocalFallback = true;
                    throw new Error(`${reasonMsg} (Mode saat ini: Khusus API).`);
                }

                // Auto Hybrid seamless fallback
                this.fallbackNotice = reasonMsg;
                await this.runLocalWhisper(targetBlob);
            } catch (err) {
                this.errorMessage =
                    err instanceof Error ? err.message : 'Proses Auto Subtitle gagal dijalankan.';
            } finally {
                this.isTranscribing = false;
            }
        },

        async runManualLocalFallback(): Promise<void> {
            const targetBlob = this.cutBlob ?? this.originalFile;
            if (!targetBlob) {
                return;
            }
            this.clearAlerts();
            this.offerManualLocalFallback = false;
            this.isTranscribing = true;
            this.transcribeProgress = 5;

            try {
                await this.runLocalWhisper(targetBlob);
            } catch (err) {
                this.errorMessage =
                    err instanceof Error ? err.message : 'Transkripsi lokal gagal dijalankan.';
            } finally {
                this.isTranscribing = false;
            }
        },

        async runLocalWhisper(targetBlob: Blob): Promise<void> {
            this.transcribeStatus = 'Menyiapkan audio PCM 16 kHz untuk Whisper lokal...';
            this.transcribeProgress = 20;

            const pcm16k = await extractPcm16kMono(targetBlob);

            if (!this.whisperWorker) {
                this.whisperWorker = new Worker(toCoiAssetUrl(whisperWorkerUrl), {
                    type: 'module',
                });
            }

            const worker = this.whisperWorker;
            const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const selectedModel: LocalWhisperModel = this.project.local_model || 'whisper-small';

            const result = await new Promise<{
                segments: SubtitleSegment[];
                device: string;
                model: LocalWhisperModel;
            }>((resolve, reject) => {
                const onMessage = (event: MessageEvent) => {
                    const msg = event.data as {
                        type: string;
                        requestId?: string;
                        message?: string;
                        progress?: WhisperProgressPayload;
                        segments?: SubtitleSegment[];
                        device?: string;
                        model?: LocalWhisperModel;
                    };

                    if (msg.type === 'PROGRESS' && msg.progress) {
                        const pct = msg.progress.progress;
                        if (typeof pct === 'number' && Number.isFinite(pct)) {
                            this.transcribeProgress = Math.min(90, Math.max(25, Math.round(pct)));
                        }
                        if (msg.progress.file) {
                            this.transcribeStatus = `Mengunduh / memuat model (${msg.progress.file})...`;
                        }
                        return;
                    }

                    if (msg.requestId && msg.requestId !== requestId) {
                        return;
                    }

                    if (msg.type === 'STATUS' && msg.message) {
                        this.transcribeStatus = msg.message;
                    } else if (msg.type === 'RESULT') {
                        worker.removeEventListener('message', onMessage);
                        worker.removeEventListener('error', onError);
                        resolve({
                            segments: msg.segments ?? [],
                            device: msg.device ?? 'wasm',
                            model: msg.model ?? selectedModel,
                        });
                    } else if (msg.type === 'ERROR') {
                        worker.removeEventListener('message', onMessage);
                        worker.removeEventListener('error', onError);
                        reject(new Error(msg.message || 'Whisper lokal gagal memproses audio.'));
                    }
                };

                const onError = (err: ErrorEvent) => {
                    worker.removeEventListener('message', onMessage);
                    worker.removeEventListener('error', onError);
                    reject(new Error(err.message || 'Error pada Whisper Web Worker.'));
                };

                worker.addEventListener('message', onMessage);
                worker.addEventListener('error', onError);

                worker.postMessage(
                    {
                        type: 'TRANSCRIBE',
                        requestId,
                        audio: pcm16k,
                        model: selectedModel,
                        language: this.project.language || 'id',
                    },
                    [pcm16k.buffer]
                );
            });

            this.project.segments = result.segments;
            this.project.transcription_source =
                result.model === 'whisper-base' ? 'local_base' : 'local_small';
            this.transcribeProgress = 100;

            await this.syncSegmentsNow();
            this.successMessage = `Transkripsi lokal (${result.model} via ${result.device.toUpperCase()}) selesai: ${this.project.segments.length} segmen.`;
        },

        addSegment(): void {
            const last = this.project.segments[this.project.segments.length - 1];
            const start = last ? Number((Number(last.end_seconds) + 0.1).toFixed(3)) : Number(this.currentTime.toFixed(3));
            const end = Number((start + 2.0).toFixed(3));

            this.project.segments.push({
                sequence: this.project.segments.length + 1,
                start_seconds: start,
                end_seconds: end,
                text: 'Teks subtitle baru',
            });
            this.scheduleSyncSegments();
        },

        removeSegment(index: number): void {
            this.project.segments.splice(index, 1);
            this.project.segments.forEach((seg, idx) => {
                seg.sequence = idx + 1;
            });
            this.scheduleSyncSegments();
        },

        sortSegments(): void {
            this.project.segments.sort((a, b) => Number(a.start_seconds) - Number(b.start_seconds));
            this.project.segments.forEach((seg, idx) => {
                seg.sequence = idx + 1;
            });
            this.scheduleSyncSegments();
        },

        seekToSegment(segment: SubtitleSegment): void {
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!videoEl) {
                return;
            }
            const target = Math.max(0, Number(segment.start_seconds) || 0);
            videoEl.currentTime = target;
            this.currentTime = target;
            this.redrawWaveform();
        },

        scheduleSaveProject(): void {
            if (this.saveProjectTimer) {
                window.clearTimeout(this.saveProjectTimer);
            }
            this.saveStatusText = 'Menunggu simpan...';
            this.saveProjectTimer = window.setTimeout(() => {
                void this.saveProjectNow();
            }, 1000);
        },

        async saveProjectNow(patch?: Partial<ProjectPayload>): Promise<void> {
            if (this.saveProjectTimer) {
                window.clearTimeout(this.saveProjectTimer);
                this.saveProjectTimer = null;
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
                const res = await fetch(this.endpoints.saveProjectUrl, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': getCsrfToken(),
                        Accept: 'application/json',
                    },
                    body: JSON.stringify(body),
                });
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                const json = (await res.json()) as { data?: ProjectPayload };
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
            if (this.syncSegmentsTimer) {
                window.clearTimeout(this.syncSegmentsTimer);
            }
            this.saveStatusText = 'Menunggu simpan segmen...';
            this.syncSegmentsTimer = window.setTimeout(() => {
                void this.syncSegmentsNow();
            }, 1200);
        },

        async syncSegmentsNow(): Promise<void> {
            if (this.syncSegmentsTimer) {
                window.clearTimeout(this.syncSegmentsTimer);
                this.syncSegmentsTimer = null;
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
                const res = await fetch(this.endpoints.syncSegmentsUrl, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': getCsrfToken(),
                        Accept: 'application/json',
                    },
                    body: JSON.stringify({
                        segments: normalized,
                        transcription_source: this.project.transcription_source,
                        language: this.project.language,
                    }),
                });

                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }

                const json = (await res.json()) as { data?: ProjectPayload };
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
        },

        async saveNewPreset(): Promise<void> {
            const name = this.newPresetName.trim();
            if (!name) {
                this.errorMessage = 'Masukkan nama preset gaya terlebih dahulu.';
                return;
            }

            this.clearAlerts();
            try {
                const res = await fetch(this.endpoints.presetsUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': getCsrfToken(),
                        Accept: 'application/json',
                    },
                    body: JSON.stringify({
                        name,
                        settings: this.project.style_preset,
                        is_default: this.newPresetDefault,
                    }),
                });
                if (!res.ok) {
                    throw new Error(`Gagal menyimpan preset (HTTP ${res.status}).`);
                }
                const json = (await res.json()) as { data: SavedStylePreset };
                if (this.newPresetDefault) {
                    this.presets.forEach((p) => {
                        p.is_default = false;
                    });
                }
                this.presets.unshift(json.data);
                this.newPresetName = '';
                this.newPresetDefault = false;
                this.successMessage = `Preset "${json.data.name}" disimpan.`;
            } catch (err) {
                this.errorMessage = err instanceof Error ? err.message : 'Gagal menyimpan preset.';
            }
        },

        async deletePreset(presetId: number): Promise<void> {
            this.clearAlerts();
            try {
                const res = await fetch(`${this.endpoints.presetsUrl}/${presetId}`, {
                    method: 'DELETE',
                    headers: {
                        'X-CSRF-TOKEN': getCsrfToken(),
                        Accept: 'application/json',
                    },
                });
                if (!res.ok) {
                    throw new Error(`Gagal menghapus preset (HTTP ${res.status}).`);
                }
                this.presets = this.presets.filter((p) => p.id !== presetId);
            } catch (err) {
                this.errorMessage = err instanceof Error ? err.message : 'Gagal menghapus preset.';
            }
        },

        async exportSrt(): Promise<void> {
            this.clearAlerts();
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
            this.clearAlerts();

            const targetBlob = this.cutBlob ?? this.originalFile;
            if (!targetBlob) {
                this.errorMessage = 'Muat berkas video lokal terlebih dahulu untuk mengekspor burn-in MP4.';
                return;
            }

            if (this.project.segments.every((s) => s.text.trim() === '')) {
                this.errorMessage = 'Tambahkan minimal 1 segmen subtitle sebelum burn-in MP4.';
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
                setTimeout(() => URL.revokeObjectURL(url), 5000);

                this.project.status = 'exported';
                await this.saveProjectNow({
                    style_preset: this.project.style_preset,
                    status: 'exported',
                });

                this.successMessage = 'Ekspor MP4 burn-in subtitle selesai dan mulai diunduh.';
            } catch (err) {
                this.errorMessage =
                    err instanceof Error ? err.message : 'Gagal mengekspor video burn-in MP4.';
            } finally {
                this.isBurning = false;
            }
        },
    };
}

declare global {
    interface Window {
        autoCutSubEditor?: typeof createEditorComponent;
        Alpine?: {
            data: (name: string, callback: () => EditorState) => void;
        };
    }
}

window.autoCutSubEditor = createEditorComponent;

document.addEventListener('alpine:init', () => {
    window.Alpine?.data('autoCutSubEditor', createEditorComponent);
});

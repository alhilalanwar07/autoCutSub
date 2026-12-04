import { ApiHttpError, ProjectApiClient } from '../api/projectApi';
import {
    LARGE_VIDEO_GUARD_BYTES,
    estimateMp3Bytes,
    evaluateVideoMemoryGuard,
    shouldChunkAudio,
} from '../audio/chunkedTranscriber';
import { extractAudioEnergyPeaks } from '../audio/energyPeaks';
import {
    decodeVideoAudio,
    detectSpeechSegments,
    extractPcm16kMono,
    isFilePermissionOrReadError,
} from '../audio/silenceDetector';
import {
    calculateTimelineMetrics,
    clampTimelineZoom,
    drawTimeRuler,
    drawTimelineWaveform,
    timeToX,
    xToTime,
} from '../audio/timelineRenderer';
import {
    BUILT_IN_STYLE_PRESETS,
    computeActiveWordStyle,
    computeOverlayStyle,
    getOverlayPositionClass,
} from '../subtitles/overlayStyle';
import { SegmentHistory, validateSegment } from '../subtitles/segmentHistory';
import {
    getActiveWordIndex,
    remapSegmentWords,
    resolveSegmentWordLines,
    smartRebreakSegments,
    type RebreakMode,
} from '../subtitles/smartRebreak';
import { formatDisplayTime, normalizeFontFamily } from '../subtitles/srtClient';
import { mergeAdjacentSegments, parseSrt, replaceInSegments, splitSegment } from '../subtitles/srtParser';
import {
    buildEffectiveSpeechSegments,
    computeDraggedSegmentTimes,
    shiftSegmentsTime,
    silenceRangeKey,
    type CueDragMode,
} from '../subtitles/timelineEditing';
import {
    isExportAspectRatio,
    type AutoCutPreset,
    type BuiltInStyleTemplate,
    type CompactPanelTab,
    type EditorEndpoints,
    type ExportAspectRatio,
    type LayoutPreset,
    type LeftPanelTab,
    type ProjectPayload,
    type RightPanelTab,
    type SafeZoneMode,
    type SavedStylePreset,
    type SegmentValidationIssue,
    type SilenceAnalysisResult,
    type SubtitleSegment,
    type SubtitleWord,
    type TimeRange,
    type TimelineMetrics,
    type ToastAction,
    type ToastItem,
    type ToastType,
    type TranscribeApiResponse,
} from '../types';
import { ffmpegService } from '../workers/ffmpegService';
import { mergeClipperConfig } from '../workers/renderPipeline';
import { WhisperWorkerClient } from '../workers/whisperClient';
import { mergeAlpineSlices } from './slices/alpineSlices';
import { createBrandingSlice, type BrandingSliceFields } from './slices/brandingSlice';
import { createClipperShellSlice, type ClipperShellSliceFields } from './slices/clipperShellSlice';
import { createClipSlice, type ClipSliceFields } from './slices/clipSlice';
import { createExportSlice, type ExportSliceFields } from './slices/exportSlice';
import { createLongVideoSlice, type LongVideoSliceFields } from './slices/longVideoSlice';
import { createReframeSlice, type ReframeSliceFields } from './slices/reframeSlice';
import { createTextCutSlice, type TextCutSliceFields } from './slices/textCutSlice';
import { createTypographySlice, type TypographySliceFields } from './slices/typographySlice';

const AUTO_CUT_PRESETS: AutoCutPreset[] = [
    {
        id: 'tight-shorts',
        name: 'Ketat (Shorts)',
        description: 'Potong jeda pendek >= 250ms untuk ritme cepat.',
        settings: { thresholdDb: -32, minSilenceMs: 250, paddingMs: 80 },
    },
    {
        id: 'normal-tutorial',
        name: 'Normal (Tutorial)',
        description: 'Keseimbangan alami untuk tutorial & vlog.',
        settings: { thresholdDb: -35, minSilenceMs: 450, paddingMs: 120 },
    },
    {
        id: 'relaxed-podcast',
        name: 'Santai (Podcast)',
        description: 'Pertahankan napas & jeda wajar >= 700ms.',
        settings: { thresholdDb: -40, minSilenceMs: 700, paddingMs: 180 },
    },
];

function detectLayoutPreset(): LayoutPreset {
    if (typeof window === 'undefined') {
        return 'desktop';
    }
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (width >= 1024) {
        return 'desktop';
    }
    if (width >= 640 || height <= 520) {
        return 'compact-side';
    }
    return 'mobile-portrait';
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

function formatFileSize(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) {
        return '';
    }
    if (bytes >= 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }
    return `${Math.round(bytes / 1024)} KB`;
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

export interface EditorState
    extends
        ClipperShellSliceFields,
        ClipSliceFields,
        ExportSliceFields,
        ReframeSliceFields,
        TextCutSliceFields,
        BrandingSliceFields,
        TypographySliceFields,
        LongVideoSliceFields {
    project: ProjectPayload;
    presets: SavedStylePreset[];
    builtInPresets: BuiltInStyleTemplate[];
    autoCutPresets: AutoCutPreset[];
    endpoints: EditorEndpoints;
    crossOriginIsolated: boolean;
    layoutPreset: LayoutPreset;
    activeLeftTab: LeftPanelTab;
    activeRightTab: RightPanelTab;
    activeCompactTab: CompactPanelTab;
    mobileDrawerOpen: boolean;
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
    isPlaying: boolean;
    isMuted: boolean;
    volume: number;
    playbackRate: number;
    safeZoneMode: SafeZoneMode;
    timelineZoom: number;
    timelineViewportWidth: number;
    isScrubbingTimeline: boolean;
    snapEnabled: boolean;
    isDraggingCue: boolean;
    cueDragIndex: number | null;
    cueDragMode: CueDragMode | null;
    snapIndicatorLeftPx: number | null;
    selectedSegmentIndex: number | null;
    audioSampleRate: number | null;
    audioChannelData: Float32Array | null;
    waveformPeaks: Float32Array | null;
    baseAnalysis: SilenceAnalysisResult | null;
    keptSilenceKeys: string[];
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
    showTimeShift: boolean;
    timeShiftSeconds: number;
    showRebreakPanel: boolean;
    showShortcutsModal: boolean;
    historyVersion: number;

    readonly activeVideoUrl: string | null;
    readonly hasActiveVideo: boolean;
    readonly canTranscribe: boolean;
    readonly activeSubtitleText: string;
    readonly isKaraokeHighlightActive: boolean;
    readonly hasWordLevelTimings: boolean;
    readonly activeSubtitleLines: Array<Array<{ text: string; isActive: boolean; key: string }>>;
    readonly subtitleOverlayStyle: Record<string, string>;
    readonly overlayContainerPositionClass: string;
    readonly canUndo: boolean;
    readonly canRedo: boolean;
    readonly invalidSegmentCount: number;
    readonly fileSizeLabel: string;
    readonly effectiveTimelineDuration: number;
    readonly timelineMetrics: TimelineMetrics;
    readonly timelineTotalWidthPx: number;
    readonly playheadLeftPx: number;
    readonly keptSilenceRanges: TimeRange[];
    readonly keptSilenceCount: number;
    readonly cueDragReadout: string;
    readonly isLeftAreaVisible: boolean;
    readonly isRightAreaVisible: boolean;
    readonly showClipsTabContent: boolean;
    readonly showSegmentsTabContent: boolean;
    readonly showSubtitleTabContent: boolean;
    readonly showAutocutTabContent: boolean;
    readonly showFrameTabContent: boolean;
    readonly showStyleTabContent: boolean;

    init(): void;
    destroy(): void;
    formatTime(seconds: number): string;
    selectCompactTab(tab: CompactPanelTab): void;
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
    onVideoPlay(): void;
    onVideoPause(): void;
    togglePlay(): void;
    stepTime(deltaSeconds: number): void;
    jumpToStart(): void;
    jumpToEnd(): void;
    setPlaybackRate(rate: number): void;
    toggleMute(): void;
    updateVolume(): void;
    cycleSafeZone(): void;
    toggleMonitorFullscreen(): void;
    updateTimelineViewportWidth(): void;
    zoomInTimeline(): void;
    zoomOutTimeline(): void;
    fitTimeline(): void;
    segmentBlockStyle(seg: SubtitleSegment): Record<string, string>;
    startTimelineScrub(event: PointerEvent): void;
    moveTimelineScrub(event: PointerEvent): void;
    endTimelineScrub(event: PointerEvent): void;
    startCueDrag(event: PointerEvent, index: number, mode: CueDragMode): void;
    moveCueDrag(event: PointerEvent): void;
    endCueDrag(event: PointerEvent): void;
    handleCueClick(index: number): void;
    selectSegmentFromTimeline(index: number): void;
    redrawWaveform(): void;
    scheduleWaveformRedraw(): void;
    seekFromWaveform(event: MouseEvent): void;
    reanalyzeSilence(): void;
    recomputeEffectiveAnalysis(): void;
    isSilenceKept(range: TimeRange): boolean;
    silenceBlockWidthPx(range: TimeRange): number;
    silenceBlockStyle(range: TimeRange): Record<string, string>;
    toggleSilenceRegion(range: TimeRange): void;
    resetSilenceOverrides(): void;
    applyAutoCutPreset(preset: AutoCutPreset): void;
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
    addSegmentAtPlayhead(): void;
    removeSegment(index: number): void;
    splitSegmentAt(index: number): void;
    splitActiveSegmentAtPlayhead(): void;
    mergeSegmentWithNext(index: number): void;
    sortSegments(): void;
    applyBulkTimeShift(explicitOffset?: number): void;
    applySmartRebreak(mode: RebreakMode): void;
    wordOverlayStyle(isActive: boolean): Record<string, string>;
    setHighlightColor(hex: string): void;
    jumpToAdjacentSegment(direction: -1 | 1): void;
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
        exportVttUrl: rootEl?.dataset.exportVttUrl ?? '',
        exportTxtUrl: rootEl?.dataset.exportTxtUrl ?? '',
        clipsUrl: rootEl?.dataset.clipsUrl ?? '',
        discoverClipsUrl: rootEl?.dataset.discoverClipsUrl ?? '',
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
            highlightMode: 'none',
            highlightColor: '#FACC15',
        },
        clipper_config: mergeClipperConfig(),
        status: 'draft',
        segments_count: 0,
        segments: [],
        clips_count: 0,
        clips: [],
        updated_at: null,
    });

    initialProject.style_preset.fontFamily = normalizeFontFamily(initialProject.style_preset.fontFamily);
    initialProject.style_preset.highlightMode = initialProject.style_preset.highlightMode ?? 'none';
    initialProject.style_preset.highlightColor = initialProject.style_preset.highlightColor || '#FACC15';
    initialProject.style_preset.shadowDepth = initialProject.style_preset.shadowDepth ?? 0;
    initialProject.style_preset.popAnimation = Boolean(initialProject.style_preset.popAnimation);
    initialProject.style_preset.positionY = initialProject.style_preset.positionY ?? null;
    initialProject.clipper_config = mergeClipperConfig(initialProject.clipper_config);
    initialProject.clips = Array.isArray(initialProject.clips) ? initialProject.clips : [];
    const initialPresets = readJsonElement<SavedStylePreset[]>('autocutsub-presets-data', []);

    const apiClient = new ProjectApiClient(endpoints);
    const whisperClient = new WhisperWorkerClient();
    const segmentHistory = new SegmentHistory(30);

    let nextToastId = 1;
    let waveformRafId: number | null = null;
    let playbackRafId: number | null = null;
    let saveProjectTimer: number | null = null;
    let syncSegmentsTimer: number | null = null;
    let lastFocusedSegmentsJson = '';
    const toastTimers = new Map<number, number>();

    let resizeListener: (() => void) | null = null;
    let keydownListener: ((event: KeyboardEvent) => void) | null = null;
    let unloadListener: (() => void) | null = null;
    let cueDragStartClientX = 0;
    let cueDragInitialStart = 0;
    let cueDragInitialEnd = 0;
    let cueDragInitialWords: SubtitleWord[] | undefined;
    let cueDragThresholdPassed = false;
    let cueDragTargets: number[] = [];
    let cueDragPointerTarget: HTMLElement | null = null;
    let suppressNextCueClick = false;

    const stopPlaybackTicker = (): void => {
        if (playbackRafId !== null) {
            window.cancelAnimationFrame(playbackRafId);
            playbackRafId = null;
        }
    };

    type CoreEditorFields = Omit<
        EditorState,
        | keyof ClipperShellSliceFields
        | keyof ClipSliceFields
        | keyof ExportSliceFields
        | keyof ReframeSliceFields
        | keyof TextCutSliceFields
        | keyof BrandingSliceFields
        | keyof TypographySliceFields
        | keyof LongVideoSliceFields
    >;

    const coreState: CoreEditorFields & ThisType<EditorState> = {
        project: initialProject,
        presets: initialPresets,
        builtInPresets: BUILT_IN_STYLE_PRESETS,
        autoCutPresets: AUTO_CUT_PRESETS,
        endpoints,
        crossOriginIsolated: typeof window !== 'undefined' && Boolean(window.crossOriginIsolated),
        layoutPreset: detectLayoutPreset(),
        activeLeftTab: 'segments',
        activeRightTab: 'autocut',
        activeCompactTab: 'autocut',
        mobileDrawerOpen: true,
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
        isPlaying: false,
        isMuted: false,
        volume: 1,
        playbackRate: 1,
        safeZoneMode: 'none',
        timelineZoom: 1,
        timelineViewportWidth: 640,
        isScrubbingTimeline: false,
        snapEnabled: true,
        isDraggingCue: false,
        cueDragIndex: null,
        cueDragMode: null,
        snapIndicatorLeftPx: null,
        selectedSegmentIndex: null,
        audioSampleRate: null,
        audioChannelData: null,
        waveformPeaks: null,
        baseAnalysis: null,
        keptSilenceKeys: [],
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
        showTimeShift: false,
        timeShiftSeconds: 0.25,
        showRebreakPanel: false,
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
                (seg, idx) =>
                    !this.isSegmentExcluded(idx) &&
                    t >= Number(seg.start_seconds) &&
                    t <= Number(seg.end_seconds) &&
                    seg.text.trim() !== ''
            );
            if (!cue) {
                return '';
            }
            return this.project.style_preset.uppercase ? cue.text.toUpperCase() : cue.text;
        },

        get isKaraokeHighlightActive(): boolean {
            return (this.project.style_preset.highlightMode ?? 'none') !== 'none';
        },

        get hasWordLevelTimings(): boolean {
            return this.project.segments.some((seg) => Array.isArray(seg.words) && seg.words.length > 0);
        },

        get activeSubtitleLines(): Array<Array<{ text: string; isActive: boolean; key: string }>> {
            const t = this.currentTime;
            const cue = this.project.segments.find(
                (seg, idx) =>
                    !this.isSegmentExcluded(idx) &&
                    t >= Number(seg.start_seconds) &&
                    t <= Number(seg.end_seconds) &&
                    seg.text.trim() !== ''
            );
            if (!cue) {
                return [];
            }
            const lines = resolveSegmentWordLines(cue);
            if (lines.length === 0) {
                return [];
            }
            const flatWords = lines.flat().map((w) => ({
                word: w.word,
                start: w.start,
                end: w.end,
            }));
            const activeIdx = getActiveWordIndex(flatWords, t);
            const useUppercase = Boolean(this.project.style_preset.uppercase);

            return lines.map((line) =>
                line.map((w) => ({
                    text: useUppercase ? w.word.toUpperCase() : w.word,
                    isActive: w.wordIndex === activeIdx,
                    key: `${cue.sequence}-${w.wordIndex}`,
                }))
            );
        },

        get subtitleOverlayStyle(): Record<string, string> {
            const targetHeight =
                this.activeReframeMode === 'original' ? this.videoHeight : this.activeOutputProfile.height;
            const renderHeight =
                this.activeReframeMode === 'original'
                    ? this.videoRenderHeight
                    : this.reframeFrameRenderHeight;
            return computeOverlayStyle(this.project.style_preset, targetHeight, renderHeight);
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

        get fileSizeLabel(): string {
            return this.originalFile ? formatFileSize(this.originalFile.size) : '';
        },

        get effectiveTimelineDuration(): number {
            const segMax = this.project.segments.reduce(
                (maxEnd, seg) => Math.max(maxEnd, Number(seg.end_seconds) || 0),
                0
            );
            return Math.max(0, this.duration || this.project.source_duration_seconds || segMax);
        },

        get timelineMetrics(): TimelineMetrics {
            return calculateTimelineMetrics(
                this.effectiveTimelineDuration,
                this.timelineZoom,
                this.timelineViewportWidth
            );
        },

        get timelineTotalWidthPx(): number {
            return this.timelineMetrics.totalWidthPx;
        },

        get playheadLeftPx(): number {
            return timeToX(this.currentTime, this.timelineMetrics);
        },

        get keptSilenceRanges(): TimeRange[] {
            if (!this.baseAnalysis || this.keptSilenceKeys.length === 0) {
                return [];
            }
            const keptSet = new Set(this.keptSilenceKeys);
            return this.baseAnalysis.silenceSegments.filter((range) => keptSet.has(silenceRangeKey(range)));
        },

        get keptSilenceCount(): number {
            return this.keptSilenceRanges.length;
        },

        get cueDragReadout(): string {
            if (!this.isDraggingCue || this.cueDragIndex === null) {
                return '';
            }
            const seg = this.project.segments[this.cueDragIndex];
            if (!seg) {
                return '';
            }
            const snapTag = this.snapIndicatorLeftPx !== null ? ' · Snap' : '';
            return `#${this.cueDragIndex + 1} ${formatDisplayTime(Number(seg.start_seconds))} - ${formatDisplayTime(Number(seg.end_seconds))}${snapTag}`;
        },

        get isLeftAreaVisible(): boolean {
            if (this.layoutPreset === 'desktop') {
                return true;
            }
            const drawerVisible = this.layoutPreset === 'compact-side' || this.mobileDrawerOpen;
            return (
                drawerVisible &&
                (this.activeCompactTab === 'clips' ||
                    this.activeCompactTab === 'segments' ||
                    this.activeCompactTab === 'subtitle')
            );
        },

        get isRightAreaVisible(): boolean {
            if (this.layoutPreset === 'desktop') {
                return true;
            }
            const drawerVisible = this.layoutPreset === 'compact-side' || this.mobileDrawerOpen;
            return (
                drawerVisible &&
                (this.activeCompactTab === 'autocut' ||
                    this.activeCompactTab === 'frame' ||
                    this.activeCompactTab === 'style')
            );
        },

        get showClipsTabContent(): boolean {
            return this.layoutPreset === 'desktop'
                ? this.activeLeftTab === 'clips'
                : this.activeCompactTab === 'clips';
        },

        get showSegmentsTabContent(): boolean {
            return this.layoutPreset === 'desktop'
                ? this.activeLeftTab === 'segments'
                : this.activeCompactTab === 'segments';
        },

        get showSubtitleTabContent(): boolean {
            return this.layoutPreset === 'desktop'
                ? this.activeLeftTab === 'subtitle'
                : this.activeCompactTab === 'subtitle';
        },

        get showAutocutTabContent(): boolean {
            return this.layoutPreset === 'desktop'
                ? this.activeRightTab === 'autocut'
                : this.activeCompactTab === 'autocut';
        },

        get showFrameTabContent(): boolean {
            return this.layoutPreset === 'desktop'
                ? this.activeRightTab === 'frame'
                : this.activeCompactTab === 'frame';
        },

        get showStyleTabContent(): boolean {
            return this.layoutPreset === 'desktop'
                ? this.activeRightTab === 'style'
                : this.activeCompactTab === 'style';
        },

        init(): void {
            if (initialFlashStatus) {
                this.pushToast('success', initialFlashStatus);
            }

            this.layoutPreset = detectLayoutPreset();
            window.setTimeout(() => {
                this.measureReframeStage();
                this.updateTimelineViewportWidth();
                this.scheduleWaveformRedraw();
            }, 60);

            unloadListener = () => this.destroy();
            resizeListener = () => {
                this.layoutPreset = detectLayoutPreset();
                const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
                if (videoEl?.clientHeight) {
                    this.videoRenderHeight = videoEl.clientHeight;
                }
                this.measureReframeStage();
                this.updateTimelineViewportWidth();
                this.scheduleWaveformRedraw();
            };

            keydownListener = (event: KeyboardEvent) => {
                if (event.key === 'Escape') {
                    if (this.showExportModal) {
                        this.closeExportModal();
                        return;
                    }
                    if (this.showShortcutsModal) {
                        this.closeShortcutsModal();
                        return;
                    }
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

                if ((event.code === 'Space' || event.key.toLowerCase() === 'k') && this.hasActiveVideo) {
                    event.preventDefault();
                    this.togglePlay();
                    return;
                }

                if (event.key.toLowerCase() === 'j' && this.hasActiveVideo) {
                    event.preventDefault();
                    this.stepTime(-2);
                    return;
                }

                if (event.key.toLowerCase() === 'l' && this.hasActiveVideo) {
                    event.preventDefault();
                    this.stepTime(2);
                    return;
                }

                if (event.key.toLowerCase() === 'i' && this.hasActiveVideo) {
                    event.preventDefault();
                    this.setMarkIn();
                    return;
                }

                if (event.key.toLowerCase() === 'o' && this.hasActiveVideo) {
                    event.preventDefault();
                    this.setMarkOut();
                    return;
                }

                if (event.key.toLowerCase() === 'c' && !isMod && this.hasActiveVideo) {
                    event.preventDefault();
                    this.toggleRazorMode();
                    return;
                }

                if (event.key === '[' && this.project.segments.length > 0) {
                    event.preventDefault();
                    this.jumpToAdjacentSegment(-1);
                    return;
                }

                if (event.key === ']' && this.project.segments.length > 0) {
                    event.preventDefault();
                    this.jumpToAdjacentSegment(1);
                    return;
                }

                if (
                    event.altKey &&
                    (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
                    this.hasActiveVideo
                ) {
                    event.preventDefault();
                    this.stepTime(event.key === 'ArrowLeft' ? -2 : 2);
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
            stopPlaybackTicker();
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
            this.clearSecondaryVideo();
            this.clearWatermarkLogo();
            this.clearBgmFile();
            whisperClient.terminate();
        },

        formatTime(seconds: number): string {
            return formatDisplayTime(seconds);
        },

        selectCompactTab(tab: CompactPanelTab): void {
            this.activeCompactTab = tab;
            this.mobileDrawerOpen = true;
            window.setTimeout(() => {
                this.updateTimelineViewportWidth();
                this.scheduleWaveformRedraw();
            }, 30);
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
                const durationMs = type === 'error' ? 8500 : 5500;
                const timerId = window.setTimeout(() => {
                    this.dismissToast(id);
                }, durationMs);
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
            input.value = '';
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
                this.originalUrl = null;
            }
            if (this.cutUrl) {
                URL.revokeObjectURL(this.cutUrl);
                this.cutUrl = null;
            }

            this.originalFile = file;
            this.cutBlob = null;
            this.previewMode = 'original';
            this.isPlaying = false;
            stopPlaybackTicker();
            this.currentTime = 0;
            this.duration = 0;
            this.audioSampleRate = null;
            this.audioChannelData = null;
            this.waveformPeaks = null;
            this.audioEnergyPeaks = [];
            this.markInSeconds = null;
            this.markOutSeconds = null;
            this.resetAllTextAndRazorCuts();
            this.memoryGuardNotice = '';
            this.baseAnalysis = null;
            this.keptSilenceKeys = [];
            this.analysis = null;
            this.cutSkipped = !this.project.cut_settings.enabled;
            this.fallbackNotice = '';
            this.offerManualLocalFallback = false;
            this.project.source_filename = file.name;
            this.isAnalyzingAudio = true;

            try {
                const memoryGuard = evaluateVideoMemoryGuard(file.size);
                if (memoryGuard.level === 'block') {
                    this.originalUrl = URL.createObjectURL(file);
                    this.cutSkipped = true;
                    this.memoryGuardNotice = memoryGuard.message;
                    void this.saveProjectNow({ source_filename: file.name });
                    this.pushToast('warning', memoryGuard.message, { persistent: true });
                    if (this.layoutPreset === 'desktop') {
                        this.activeLeftTab = 'clips';
                    } else {
                        this.selectCompactTab('clips');
                    }
                    return;
                }

                // Dekode audio sebelum memasang objectURL ke <video> untuk mencegah konflik file handle di Android/Cloud Drive.
                const decoded = await decodeVideoAudio(file);
                this.audioSampleRate = decoded.sampleRate;
                this.audioChannelData = decoded.channelData;
                this.waveformPeaks = decoded.peaks;
                this.audioEnergyPeaks = extractAudioEnergyPeaks(decoded.peaks, decoded.duration);
                this.duration = decoded.duration;
                this.project.source_duration_seconds = Number(decoded.duration.toFixed(3));
                this.originalUrl = URL.createObjectURL(file);

                this.reanalyzeSilence();
                void this.saveProjectNow({
                    source_filename: file.name,
                    source_duration_seconds: this.project.source_duration_seconds,
                });
                this.pushToast('info', `Video "${file.name}" siap diedit (${formatFileSize(file.size)}).`);
            } catch (err) {
                if (isFilePermissionOrReadError(err)) {
                    this.originalFile = null;
                    this.pushToast(
                        'error',
                        err instanceof Error
                            ? err.message
                            : 'Berkas tidak dapat dibaca oleh browser (NotReadableError).'
                    );
                } else {
                    this.originalUrl = URL.createObjectURL(file);
                    this.cutSkipped = true;
                    const detail =
                        err instanceof Error ? err.message : 'Codec audio tidak dikenali Web Audio API.';
                    this.pushToast(
                        'warning',
                        `Waveform tidak dapat didekode (${detail}). Preview tetap aktif — gunakan "Lewati Cut" atau langsung buat Auto Subtitle.`
                    );
                }
            } finally {
                this.isAnalyzingAudio = false;
                window.setTimeout(() => {
                    this.updateTimelineViewportWidth();
                    this.scheduleWaveformRedraw();
                }, 60);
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
            videoEl.playbackRate = this.playbackRate;
            videoEl.muted = this.isMuted;
            videoEl.volume = this.volume;
            this.measureReframeStage();
            this.syncCompanionVideos(true);
            this.updateTimelineViewportWidth();
            this.scheduleWaveformRedraw();
        },

        onVideoTimeUpdate(videoEl: HTMLVideoElement): void {
            this.currentTime = videoEl.currentTime || 0;
            if (videoEl.clientHeight > 0) {
                this.videoRenderHeight = videoEl.clientHeight;
            }
            if (this.checkLiveSkipDuringPlayback(videoEl)) {
                return;
            }

            if (this.timelineZoom > 1 && !this.isScrubbingTimeline) {
                const scroller = document.getElementById('editor-timeline-scroll');
                if (scroller) {
                    const x = this.playheadLeftPx;
                    const leftBound = scroller.scrollLeft;
                    const rightBound = leftBound + scroller.clientWidth;
                    if (x < leftBound || x > rightBound - 24) {
                        scroller.scrollLeft = Math.max(0, x - scroller.clientWidth * 0.25);
                    }
                }
            }

            this.syncCompanionVideos(false);
            this.scheduleWaveformRedraw();
        },

        onVideoPlay(): void {
            this.isPlaying = true;
            this.syncCompanionVideos(false);
            stopPlaybackTicker();
            const tick = (): void => {
                const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
                if (!this.isPlaying || !videoEl || videoEl.paused) {
                    playbackRafId = null;
                    return;
                }
                this.currentTime = videoEl.currentTime || 0;
                this.checkLiveSkipDuringPlayback(videoEl);
                playbackRafId = window.requestAnimationFrame(tick);
            };
            playbackRafId = window.requestAnimationFrame(tick);
        },

        onVideoPause(): void {
            this.isPlaying = false;
            this.syncCompanionVideos(false);
            stopPlaybackTicker();
        },

        togglePlay(): void {
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!videoEl || !this.hasActiveVideo) {
                return;
            }
            if (videoEl.paused) {
                void videoEl.play().catch(() => undefined);
            } else {
                videoEl.pause();
            }
        },

        stepTime(deltaSeconds: number): void {
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!videoEl || !this.hasActiveVideo) {
                return;
            }
            const maxTime = Number.isFinite(videoEl.duration)
                ? videoEl.duration
                : this.effectiveTimelineDuration;
            const nextTime = Math.min(Math.max(0, maxTime), Math.max(0, videoEl.currentTime + deltaSeconds));
            videoEl.currentTime = nextTime;
            this.currentTime = nextTime;
            this.syncCompanionVideos(true);
            this.scheduleWaveformRedraw();
        },

        jumpToStart(): void {
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!videoEl) {
                return;
            }
            videoEl.currentTime = 0;
            this.currentTime = 0;
            this.syncCompanionVideos(true);
            this.scheduleWaveformRedraw();
        },

        jumpToEnd(): void {
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!videoEl) {
                return;
            }
            const target = Math.max(0, (videoEl.duration || this.effectiveTimelineDuration) - 0.05);
            videoEl.currentTime = target;
            this.currentTime = target;
            this.syncCompanionVideos(true);
            this.scheduleWaveformRedraw();
        },

        setPlaybackRate(rate: number): void {
            const safeRate = Math.min(2, Math.max(0.5, Number(rate) || 1));
            this.playbackRate = safeRate;
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (videoEl) {
                videoEl.playbackRate = safeRate;
            }
            this.syncCompanionVideos(false);
        },

        toggleMute(): void {
            this.isMuted = !this.isMuted;
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (videoEl) {
                videoEl.muted = this.isMuted;
            }
            this.syncBgmAudioPlayer(false);
        },

        updateVolume(): void {
            const safeVol = Math.min(1, Math.max(0, Number(this.volume) || 0));
            this.volume = safeVol;
            this.isMuted = safeVol === 0;
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (videoEl) {
                videoEl.volume = safeVol;
                videoEl.muted = this.isMuted;
            }
            this.syncBgmAudioPlayer(false);
        },

        cycleSafeZone(): void {
            const order: SafeZoneMode[] = ['none', '9:16', '16:9'];
            const nextIndex = (order.indexOf(this.safeZoneMode) + 1) % order.length;
            this.safeZoneMode = order[nextIndex];
        },

        toggleMonitorFullscreen(): void {
            const stageEl = document.getElementById('editor-monitor-stage');
            if (!stageEl) {
                return;
            }
            if (document.fullscreenElement) {
                void document.exitFullscreen().catch(() => undefined);
            } else if (typeof stageEl.requestFullscreen === 'function') {
                void stageEl.requestFullscreen().catch(() => undefined);
            }
        },

        updateTimelineViewportWidth(): void {
            const scroller = document.getElementById('editor-timeline-scroll');
            if (scroller && scroller.clientWidth > 0) {
                this.timelineViewportWidth = scroller.clientWidth;
            }
        },

        zoomInTimeline(): void {
            this.timelineZoom = clampTimelineZoom(this.timelineZoom + 0.5);
            this.scheduleWaveformRedraw();
        },

        zoomOutTimeline(): void {
            this.timelineZoom = clampTimelineZoom(this.timelineZoom - 0.5);
            this.scheduleWaveformRedraw();
        },

        fitTimeline(): void {
            this.timelineZoom = 1;
            const scroller = document.getElementById('editor-timeline-scroll');
            if (scroller) {
                scroller.scrollLeft = 0;
            }
            this.scheduleWaveformRedraw();
        },

        segmentBlockStyle(seg: SubtitleSegment): Record<string, string> {
            const metrics = this.timelineMetrics;
            if (metrics.duration <= 0) {
                return { left: '0px', width: '0px' };
            }
            const left = timeToX(Number(seg.start_seconds) || 0, metrics);
            const right = timeToX(Number(seg.end_seconds) || Number(seg.start_seconds) || 0, metrics);
            const width = Math.max(22, right - left);
            return {
                left: `${Math.round(left)}px`,
                width: `${Math.round(width)}px`,
            };
        },

        startTimelineScrub(event: PointerEvent): void {
            if (event.button !== 0 && event.pointerType === 'mouse') {
                return;
            }
            const target = event.currentTarget as HTMLElement | null;
            if (!target) {
                return;
            }
            this.isScrubbingTimeline = true;
            if (typeof target.setPointerCapture === 'function') {
                try {
                    target.setPointerCapture(event.pointerId);
                } catch {
                    // ignore if pointer capture not supported
                }
            }
            this.moveTimelineScrub(event);
        },

        moveTimelineScrub(event: PointerEvent): void {
            if (!this.isScrubbingTimeline) {
                return;
            }
            const target = event.currentTarget as HTMLElement | null;
            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (!target || this.effectiveTimelineDuration <= 0) {
                return;
            }
            const rect = target.getBoundingClientRect();
            const localX = event.clientX - rect.left;
            const targetTime = xToTime(localX, this.timelineMetrics);

            if (this.previewMode !== 'original' && this.waveformPeaks) {
                this.switchPreviewMode('original');
            }
            if (videoEl) {
                videoEl.currentTime = targetTime;
            }
            this.currentTime = targetTime;
            this.syncCompanionVideos(true);
            this.scheduleWaveformRedraw();
        },

        endTimelineScrub(event: PointerEvent): void {
            if (!this.isScrubbingTimeline) {
                return;
            }
            this.isScrubbingTimeline = false;
            const target = event.currentTarget as HTMLElement | null;
            if (target && typeof target.releasePointerCapture === 'function') {
                try {
                    target.releasePointerCapture(event.pointerId);
                } catch {
                    // ignore if already released
                }
            }
        },

        startCueDrag(event: PointerEvent, index: number, mode: CueDragMode): void {
            if (event.button !== 0 && event.pointerType === 'mouse') {
                return;
            }
            const seg = this.project.segments[index];
            if (!seg) {
                return;
            }

            cueDragStartClientX = event.clientX;
            cueDragInitialStart = Number(seg.start_seconds) || 0;
            cueDragInitialEnd = Number(seg.end_seconds) || cueDragInitialStart + 0.2;
            cueDragInitialWords =
                Array.isArray(seg.words) && seg.words.length > 0
                    ? seg.words.map((w) => ({ ...w }))
                    : undefined;
            cueDragThresholdPassed = false;
            cueDragPointerTarget = (event.currentTarget as HTMLElement | null) ?? null;

            const targets: number[] = [0, this.currentTime];
            if (this.effectiveTimelineDuration > 0) {
                targets.push(this.effectiveTimelineDuration);
            }
            this.project.segments.forEach((other, idx) => {
                if (idx !== index) {
                    targets.push(Number(other.start_seconds) || 0, Number(other.end_seconds) || 0);
                }
            });
            for (const speech of this.analysis?.speechSegments ?? []) {
                targets.push(speech.start, speech.end);
            }
            cueDragTargets = targets;

            this.isDraggingCue = true;
            this.cueDragIndex = index;
            this.cueDragMode = mode;
            this.snapIndicatorLeftPx = null;

            if (cueDragPointerTarget && typeof cueDragPointerTarget.setPointerCapture === 'function') {
                try {
                    cueDragPointerTarget.setPointerCapture(event.pointerId);
                } catch {
                    // ignore if pointer capture is unsupported
                }
            }
        },

        moveCueDrag(event: PointerEvent): void {
            if (!this.isDraggingCue || this.cueDragIndex === null || !this.cueDragMode) {
                return;
            }
            const seg = this.project.segments[this.cueDragIndex];
            if (!seg) {
                return;
            }

            const deltaPx = event.clientX - cueDragStartClientX;
            if (!cueDragThresholdPassed && Math.abs(deltaPx) < 4) {
                return;
            }

            if (!cueDragThresholdPassed) {
                cueDragThresholdPassed = true;
                segmentHistory.push(this.project.segments);
                this.historyVersion += 1;
                this.selectedSegmentIndex = this.cueDragIndex;
            }

            const metrics = this.timelineMetrics;
            const pps = Math.max(1, metrics.pixelsPerSecond);
            const deltaSeconds = deltaPx / pps;
            const snapThresholdSeconds = Math.min(0.45, Math.max(0.06, 10 / pps));

            const next = computeDraggedSegmentTimes({
                mode: this.cueDragMode,
                initialStart: cueDragInitialStart,
                initialEnd: cueDragInitialEnd,
                deltaSeconds,
                duration: this.effectiveTimelineDuration,
                snapEnabled: this.snapEnabled,
                snapThresholdSeconds,
                snapTargets: cueDragTargets,
            });

            seg.start_seconds = next.start_seconds;
            seg.end_seconds = next.end_seconds;
            seg.words = remapSegmentWords(
                cueDragInitialWords,
                cueDragInitialStart,
                cueDragInitialEnd,
                next.start_seconds,
                next.end_seconds
            );
            this.snapIndicatorLeftPx = next.snappedTo !== null ? timeToX(next.snappedTo, metrics) : null;
        },

        endCueDrag(event: PointerEvent): void {
            if (!this.isDraggingCue) {
                return;
            }

            const didMove = cueDragThresholdPassed;
            if (cueDragPointerTarget && typeof cueDragPointerTarget.releasePointerCapture === 'function') {
                try {
                    cueDragPointerTarget.releasePointerCapture(event.pointerId);
                } catch {
                    // ignore if already released
                }
            }

            cueDragPointerTarget = null;
            cueDragInitialWords = undefined;
            cueDragThresholdPassed = false;
            cueDragTargets = [];

            this.isDraggingCue = false;
            this.cueDragIndex = null;
            this.cueDragMode = null;
            this.snapIndicatorLeftPx = null;

            if (didMove) {
                suppressNextCueClick = true;
                window.setTimeout(() => {
                    suppressNextCueClick = false;
                }, 120);
                lastFocusedSegmentsJson = '';
                this.scheduleSyncSegments();
            }
        },

        handleCueClick(index: number): void {
            if (suppressNextCueClick) {
                return;
            }
            this.selectSegmentFromTimeline(index);
        },

        selectSegmentFromTimeline(index: number): void {
            const seg = this.project.segments[index];
            if (!seg) {
                return;
            }
            this.selectedSegmentIndex = index;
            if (this.layoutPreset === 'desktop') {
                this.activeLeftTab = 'segments';
            } else {
                this.selectCompactTab('segments');
            }
            this.seekToSegment(seg);
            window.setTimeout(() => {
                document.getElementById(`segment-card-${index}`)?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                });
            }, 60);
        },

        redrawWaveform(): void {
            this.updateTimelineViewportWidth();
            const metrics = this.timelineMetrics;

            const rulerCanvas = document.getElementById('editor-timeline-ruler') as HTMLCanvasElement | null;
            if (rulerCanvas) {
                drawTimeRuler(rulerCanvas, metrics);
            }

            const canvas = document.getElementById('editor-waveform-canvas') as HTMLCanvasElement | null;
            if (canvas) {
                drawTimelineWaveform(
                    canvas,
                    this.waveformPeaks,
                    metrics.duration,
                    this.analysis?.speechSegments ?? [],
                    this.analysis?.silenceSegments ?? [],
                    metrics.totalWidthPx,
                    this.keptSilenceRanges
                );
            }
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
            if (!canvas || this.effectiveTimelineDuration <= 0) {
                return;
            }
            if (this.previewMode !== 'original') {
                this.switchPreviewMode('original');
            }
            const rect = canvas.getBoundingClientRect();
            const targetTime = xToTime(event.clientX - rect.left, this.timelineMetrics);
            if (videoEl) {
                videoEl.currentTime = targetTime;
            }
            this.currentTime = targetTime;
            if (this.razorMode) {
                this.addRazorCutAt(targetTime);
            }
            this.syncCompanionVideos(true);
            this.scheduleWaveformRedraw();
        },

        reanalyzeSilence(): void {
            if (!this.audioChannelData || !this.audioSampleRate || this.duration <= 0) {
                return;
            }
            this.baseAnalysis = detectSpeechSegments(
                this.audioChannelData,
                this.audioSampleRate,
                this.duration,
                this.project.cut_settings
            );
            const validKeys = new Set(
                this.baseAnalysis.silenceSegments.map((range) => silenceRangeKey(range))
            );
            this.keptSilenceKeys = this.keptSilenceKeys.filter((key) => validKeys.has(key));
            this.recomputeEffectiveAnalysis();
        },

        recomputeEffectiveAnalysis(): void {
            if (!this.baseAnalysis) {
                this.analysis = null;
                this.project.cut_segments = [];
                return;
            }
            this.analysis = buildEffectiveSpeechSegments(this.baseAnalysis, this.keptSilenceKeys);
            this.project.cut_segments = this.analysis.speechSegments;
            this.scheduleWaveformRedraw();
            this.scheduleSaveProject();
        },

        isSilenceKept(range: TimeRange): boolean {
            return this.keptSilenceKeys.includes(silenceRangeKey(range));
        },

        silenceBlockWidthPx(range: TimeRange): number {
            const metrics = this.timelineMetrics;
            if (metrics.duration <= 0) {
                return 0;
            }
            return Math.max(0, timeToX(range.end, metrics) - timeToX(range.start, metrics));
        },

        silenceBlockStyle(range: TimeRange): Record<string, string> {
            const metrics = this.timelineMetrics;
            if (metrics.duration <= 0) {
                return { left: '0px', width: '0px' };
            }
            const left = timeToX(range.start, metrics);
            const right = timeToX(range.end, metrics);
            return {
                left: `${Math.round(left)}px`,
                width: `${Math.max(1, Math.round(right - left))}px`,
            };
        },

        toggleSilenceRegion(range: TimeRange): void {
            if (!this.baseAnalysis) {
                return;
            }
            const key = silenceRangeKey(range);
            const alreadyKept = this.keptSilenceKeys.includes(key);
            this.keptSilenceKeys = alreadyKept
                ? this.keptSilenceKeys.filter((item) => item !== key)
                : [...this.keptSilenceKeys, key];
            this.recomputeEffectiveAnalysis();
            this.pushToast(
                'info',
                alreadyKept
                    ? `Hening ${this.formatTime(range.start)} kembali ditandai untuk dipotong.`
                    : `Hening ${this.formatTime(range.start)} dipertahankan (tidak dipotong).`
            );
        },

        resetSilenceOverrides(): void {
            if (this.keptSilenceKeys.length === 0) {
                return;
            }
            this.keptSilenceKeys = [];
            this.recomputeEffectiveAnalysis();
            this.pushToast('info', 'Semua pengecualian Auto Cut dikembalikan ke default.');
        },

        applyAutoCutPreset(preset: AutoCutPreset): void {
            this.project.cut_settings = {
                ...this.project.cut_settings,
                enabled: true,
                ...preset.settings,
            };
            this.reanalyzeSilence();
            this.pushToast('info', `Preset Auto Cut "${preset.name}" diterapkan.`);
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
                this.resetAllTextAndRazorCuts();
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
            this.isPlaying = false;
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

            if (!this.cutBlob && targetBlob.size > LARGE_VIDEO_GUARD_BYTES) {
                this.pushToast(
                    'error',
                    'Video terlalu besar untuk ditranskripsi langsung. Potong rentang In/Out dengan Trim Cepat di tab Klip terlebih dahulu.'
                );
                return;
            }

            this.isTranscribing = true;
            this.transcribeProgress = 5;

            try {
                if (mode === 'local') {
                    await this.runLocalWhisper(targetBlob);
                    return;
                }

                const runChunkedOrFallback = async (): Promise<void> => {
                    const outcome = await this.runChunkedApiTranscription(targetBlob);
                    if (outcome.status === 'done') {
                        return;
                    }
                    if (mode === 'api') {
                        this.offerManualLocalFallback = true;
                        throw new Error(`${outcome.message} (Mode saat ini: Khusus API).`);
                    }
                    this.fallbackNotice = outcome.message;
                    await this.runLocalWhisper(targetBlob);
                };

                if (shouldChunkAudio(estimateMp3Bytes(this.effectiveTimelineDuration))) {
                    await runChunkedOrFallback();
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

                if (shouldChunkAudio(mp3Blob.size) && this.effectiveTimelineDuration > 0) {
                    await runChunkedOrFallback();
                    return;
                }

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
                        words: Array.isArray(seg.words) && seg.words.length > 0 ? seg.words : undefined,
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
            this.clearExcludedSegmentSelections();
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
            this.clearExcludedSegmentSelections();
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
            this.selectedSegmentIndex = this.project.segments.length - 1;
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
        },

        addSegmentAtPlayhead(): void {
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            const start = Number(Math.max(0, this.currentTime).toFixed(3));
            const end = Number((start + 2.0).toFixed(3));
            this.project.segments.push({
                sequence: this.project.segments.length + 1,
                start_seconds: start,
                end_seconds: end,
                text: 'Teks subtitle baru',
            });
            this.project.segments.sort((a, b) => Number(a.start_seconds) - Number(b.start_seconds));
            this.clearExcludedSegmentSelections();
            this.project.segments.forEach((seg, idx) => {
                seg.sequence = idx + 1;
                if (
                    seg.start_seconds === start &&
                    seg.end_seconds === end &&
                    seg.text === 'Teks subtitle baru'
                ) {
                    this.selectedSegmentIndex = idx;
                }
            });
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
            this.pushToast('info', `Cue baru ditambahkan di ${formatDisplayTime(start)}.`);
        },

        removeSegment(index: number): void {
            if (index < 0 || index >= this.project.segments.length) {
                return;
            }
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            this.project.segments.splice(index, 1);
            this.clearExcludedSegmentSelections();
            this.project.segments.forEach((seg, idx) => {
                seg.sequence = idx + 1;
            });
            if (this.selectedSegmentIndex === index) {
                this.selectedSegmentIndex = null;
            } else if (this.selectedSegmentIndex !== null && this.selectedSegmentIndex > index) {
                this.selectedSegmentIndex -= 1;
            }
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
            this.clearExcludedSegmentSelections();
            this.selectedSegmentIndex = index;
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
            this.pushToast('info', `Segmen #${index + 1} dipecah menjadi dua.`);
        },

        splitActiveSegmentAtPlayhead(): void {
            const t = this.currentTime;
            let targetIdx = this.project.segments.findIndex(
                (seg) => t >= Number(seg.start_seconds) && t <= Number(seg.end_seconds)
            );
            if (targetIdx === -1 && this.selectedSegmentIndex !== null) {
                targetIdx = this.selectedSegmentIndex;
            }
            if (targetIdx === -1) {
                this.pushToast(
                    'warning',
                    'Arahkan playhead ke salah satu cue atau klik cue terlebih dahulu.'
                );
                return;
            }
            this.splitSegmentAt(targetIdx);
        },

        mergeSegmentWithNext(index: number): void {
            if (index < 0 || index >= this.project.segments.length - 1) {
                return;
            }
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            this.project.segments = mergeAdjacentSegments(this.project.segments, index);
            this.clearExcludedSegmentSelections();
            this.selectedSegmentIndex = index;
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
            this.pushToast('info', `Segmen #${index + 1} dan #${index + 2} digabungkan.`);
        },

        sortSegments(): void {
            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            this.project.segments.sort((a, b) => Number(a.start_seconds) - Number(b.start_seconds));
            this.clearExcludedSegmentSelections();
            this.project.segments.forEach((seg, idx) => {
                seg.sequence = idx + 1;
            });
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
        },

        applyBulkTimeShift(explicitOffset?: number): void {
            if (this.project.segments.length === 0) {
                this.pushToast('warning', 'Belum ada segmen subtitle untuk digeser.');
                return;
            }
            const offset =
                typeof explicitOffset === 'number' && Number.isFinite(explicitOffset)
                    ? explicitOffset
                    : Number(this.timeShiftSeconds);
            if (!Number.isFinite(offset) || offset === 0) {
                this.pushToast('warning', 'Masukkan nilai geser waktu selain 0 detik.');
                return;
            }

            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            const maxDur = this.effectiveTimelineDuration > 0 ? this.effectiveTimelineDuration : undefined;
            this.project.segments = shiftSegmentsTime(this.project.segments, offset, maxDur);
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();
            const sign = offset > 0 ? '+' : '';
            this.pushToast(
                'success',
                `Semua ${this.project.segments.length} segmen digeser ${sign}${offset.toFixed(2)} detik.`
            );
        },

        applySmartRebreak(mode: RebreakMode): void {
            if (this.project.segments.length === 0) {
                this.pushToast('warning', 'Belum ada segmen subtitle untuk dipecah.');
                return;
            }

            segmentHistory.push(this.project.segments);
            this.historyVersion += 1;

            this.project.segments = smartRebreakSegments(this.project.segments, mode);
            this.clearExcludedSegmentSelections();
            this.selectedSegmentIndex = null;
            lastFocusedSegmentsJson = '';
            this.scheduleSyncSegments();

            const modeLabel =
                mode === 'shorts'
                    ? 'Shorts 9:16 (3 kata)'
                    : mode === 'balanced'
                      ? 'Reels 2 Baris'
                      : 'YouTube Standar (42 kar)';
            this.pushToast(
                'success',
                `Smart Re-Break "${modeLabel}" selesai: ${this.project.segments.length} segmen.`
            );
        },

        wordOverlayStyle(isActive: boolean): Record<string, string> {
            return computeActiveWordStyle(this.project.style_preset, isActive);
        },

        setHighlightColor(hex: string): void {
            this.project.style_preset.highlightColor = hex;
            this.scheduleSaveProject();
        },

        jumpToAdjacentSegment(direction: -1 | 1): void {
            const list = this.project.segments;
            if (list.length === 0) {
                return;
            }
            const t = this.currentTime;
            let targetIdx = 0;
            if (direction > 0) {
                const nextIdx = list.findIndex((seg) => Number(seg.start_seconds) > t + 0.05);
                targetIdx = nextIdx === -1 ? 0 : nextIdx;
            } else {
                let prevIdx = -1;
                for (let i = list.length - 1; i >= 0; i--) {
                    if (Number(list[i].start_seconds) < t - 0.1) {
                        prevIdx = i;
                        break;
                    }
                }
                targetIdx = prevIdx === -1 ? 0 : prevIdx;
            }
            this.selectedSegmentIndex = targetIdx;
            this.seekToSegment(list[targetIdx]);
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
                this.clearExcludedSegmentSelections();
                this.project.transcription_source = 'manual';
                this.selectedSegmentIndex = 0;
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
            const target = Math.max(0, Number(segment.start_seconds) || 0);
            if (videoEl) {
                videoEl.currentTime = target;
            }
            this.currentTime = target;
            this.syncCompanionVideos(true);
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
                clipper_config: this.project.clipper_config,
                status: this.project.status,
            };

            try {
                const json = await apiClient.saveProject(body);
                if (json.data) {
                    this.project.status = json.data.status;
                }
                this.saveStatusText = 'Tersimpan';
            } catch {
                this.saveStatusText = 'Gagal simpan';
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
                        words: Array.isArray(seg.words) && seg.words.length > 0 ? seg.words : undefined,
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
                highlightMode: preset.settings.highlightMode ?? 'none',
                highlightColor: preset.settings.highlightColor || '#FACC15',
                shadowDepth: preset.settings.shadowDepth ?? 0,
                popAnimation: Boolean(preset.settings.popAnimation),
                positionY: preset.settings.positionY ?? null,
            };
            this.scheduleSaveProject();
            this.pushToast('info', `Preset "${preset.name}" diterapkan.`);
        },

        applyBuiltInPreset(template: BuiltInStyleTemplate): void {
            this.project.style_preset = {
                ...template.settings,
                shadowDepth: template.settings.shadowDepth ?? 0,
                popAnimation: Boolean(template.settings.popAnimation),
                positionY: template.settings.positionY ?? null,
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

        toggleShortcutsModal(): void {
            this.showShortcutsModal = !this.showShortcutsModal;
        },

        closeShortcutsModal(): void {
            this.showShortcutsModal = false;
        },
    };

    const reframeMode = initialProject.clipper_config?.reframe?.mode ?? 'original';
    const initialAspectRatio: ExportAspectRatio = isExportAspectRatio(reframeMode) ? reframeMode : 'original';

    return mergeAlpineSlices<EditorState>(
        coreState,
        createClipperShellSlice(),
        createClipSlice(apiClient, (segments) => {
            segmentHistory.push(segments);
        }),
        createReframeSlice(),
        createTextCutSlice((segments) => {
            segmentHistory.push(segments);
        }),
        createBrandingSlice(),
        createTypographySlice(),
        createLongVideoSlice(apiClient, (segments) => {
            segmentHistory.push(segments);
        }),
        createExportSlice(initialAspectRatio)
    );
}

import type { ClipperConfig, ProjectClipDto, ReframeLayoutMode } from './types/clipper';

export * from './types/clipper';

export type TranscriptionMode = 'auto' | 'api' | 'local';
export type LocalWhisperModel = 'whisper-small' | 'whisper-base';
export type TranscriptionSource = 'none' | 'groq' | 'local_small' | 'local_base' | 'manual';
export type ProjectStatus = 'draft' | 'cut_ready' | 'subtitled' | 'exported';
export type SubtitlePosition = 'bottom' | 'middle' | 'top';
export type SubtitleHighlightMode = 'none' | 'word-color' | 'word-box';

export interface SubtitleWord {
    word: string;
    start: number;
    end: number;
}

export interface CutSettings {
    enabled: boolean;
    thresholdDb: number;
    minSilenceMs: number;
    paddingMs: number;
}

export interface TimeRange {
    start: number;
    end: number;
}

export interface StylePreset {
    fontFamily: string;
    fontSize: number;
    primaryColor: string;
    outlineColor: string;
    outlineWidth: number;
    backgroundColor: string;
    backgroundOpacity: number;
    position: SubtitlePosition;
    marginV: number;
    bold: boolean;
    uppercase: boolean;
    highlightMode?: SubtitleHighlightMode;
    highlightColor?: string;
    /** Kedalaman drop shadow (0 = mengikuti perilaku bawaan). */
    shadowDepth?: number;
    /** Animasi Pop/Bounce saat cue muncul. */
    popAnimation?: boolean;
    /** Posisi vertikal bebas (persen tinggi frame 5–95); null/undefined = ikut preset Atas/Tengah/Bawah. */
    positionY?: number | null;
}

export interface SubtitleSegment {
    id?: number;
    sequence: number;
    start_seconds: number;
    end_seconds: number;
    text: string;
    words?: SubtitleWord[];
}

export interface ProjectPayload {
    id: number;
    title: string;
    source_filename: string | null;
    source_duration_seconds: number | null;
    cut_duration_seconds: number | null;
    language: string;
    transcription_source: TranscriptionSource;
    transcription_mode: TranscriptionMode;
    local_model: LocalWhisperModel;
    cut_settings: CutSettings;
    cut_segments: TimeRange[];
    style_preset: StylePreset;
    clipper_config?: ClipperConfig;
    status: ProjectStatus;
    segments_count: number;
    segments: SubtitleSegment[];
    clips_count?: number;
    clips?: ProjectClipDto[];
    updated_at: string | null;
}

export interface SavedStylePreset {
    id: number;
    user_id: number;
    name: string;
    settings: StylePreset;
    is_default: boolean;
}

export interface EditorEndpoints {
    saveProjectUrl: string;
    syncSegmentsUrl: string;
    transcribeUrl: string;
    presetsUrl: string;
    exportSrtUrl: string;
    exportVttUrl?: string;
    exportTxtUrl?: string;
    clipsUrl?: string;
    discoverClipsUrl?: string;
}

export interface SilenceAnalysisResult {
    speechSegments: TimeRange[];
    silenceSegments: TimeRange[];
    originalDuration: number;
    keptDuration: number;
    removedDuration: number;
    savedPercent: number;
}

export interface TranscribeSegmentDto {
    sequence: number;
    start: number;
    end: number;
    text: string;
    words?: SubtitleWord[];
}

export interface TranscribeApiResponse {
    fallback: boolean;
    source: string;
    reason?: string;
    upstream_status?: number | null;
    message?: string;
    model?: string;
    language?: string;
    duration?: number | null;
    text?: string;
    segments?: TranscribeSegmentDto[];
}

export interface WhisperProgressPayload {
    status?: string;
    file?: string;
    progress?: number;
    loaded?: number;
    total?: number;
}

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
    label: string;
    handlerKey: 'manual-local-fallback';
}

export interface ToastItem {
    id: number;
    type: ToastType;
    message: string;
    action?: ToastAction;
}

export interface SegmentValidationIssue {
    severity: 'error' | 'warning';
    message: string;
}

export interface BuiltInStyleTemplate {
    id: string;
    name: string;
    description: string;
    settings: StylePreset;
}

export type LayoutPreset = 'mobile-portrait' | 'compact-side' | 'desktop';
export type SafeZoneMode = 'none' | '9:16' | '16:9';
export type LeftPanelTab = 'clips' | 'segments' | 'subtitle';
export type RightPanelTab = 'autocut' | 'frame' | 'style';
export type CompactPanelTab = 'clips' | 'autocut' | 'frame' | 'segments' | 'subtitle' | 'style';

export interface AutoCutPreset {
    id: string;
    name: string;
    description: string;
    settings: Pick<CutSettings, 'thresholdDb' | 'minSilenceMs' | 'paddingMs'>;
}

export interface TimelineMetrics {
    duration: number;
    zoom: number;
    pixelsPerSecond: number;
    totalWidthPx: number;
}

export type ExportQualityPreset = 'fast' | 'standard' | 'high';
export type ExportAspectRatio = ReframeLayoutMode;

export interface VideoExportOptions {
    quality: ExportQualityPreset;
    aspectRatio: ExportAspectRatio;
    normalizeAudio: boolean;
}

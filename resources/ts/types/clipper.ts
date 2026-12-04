import type { ExportAspectRatio, StylePreset, SubtitleSegment, VideoExportOptions } from '../types';

export type ClipStatus = 'draft' | 'ready' | 'exported';

export type ReframeLayoutMode =
    'original' | '9:16-crop' | '9:16-blur' | '1:1-crop' | 'dual-speaker' | 'dual-video';

export type HookBannerStyle = 'bold-pill' | 'twitter-card' | 'breaking-banner';
export type WatermarkPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type ProgressBarPosition = 'top' | 'bottom';

export interface CameraBox {
    cropX: number;
    cropY: number;
    zoom: number;
}

export interface CameraKeyframe {
    time: number;
    cropX: number;
    cropY: number;
    zoom: number;
}

export interface ReframeConfig {
    mode: ReframeLayoutMode;
    cropX: number;
    cropY: number;
    zoom: number;
    splitRatio: number;
    topCamera: CameraBox;
    bottomCamera: CameraBox;
    keyframes: CameraKeyframe[];
}

export interface BrandingConfig {
    hookEnabled: boolean;
    hookText: string;
    hookStyle: HookBannerStyle;
    hookDurationSeconds: number;
    watermarkText: string;
    watermarkPosition: WatermarkPosition;
    watermarkOpacity: number;
    progressBarEnabled: boolean;
    progressBarColor: string;
    progressBarPosition: ProgressBarPosition;
    punchInEnabled: boolean;
    punchInIntervalSeconds: number;
    punchInScale: number;
}

export interface AudioMixConfig {
    bgmVolume: number;
    bgmDucking: boolean;
    bgmFadeSeconds: number;
}

export interface ClipperConfig {
    speed: number;
    reframe: ReframeConfig;
    branding: BrandingConfig;
    audioMix: AudioMixConfig;
}

export interface ProjectClipDto {
    id: number;
    sequence: number;
    title: string;
    hook_text: string | null;
    start_seconds: number;
    end_seconds: number;
    viral_score: number | null;
    viral_reason: string | null;
    reframe_config: Partial<ReframeConfig> | null;
    branding_config: Partial<BrandingConfig> | null;
    status: ClipStatus;
}

export interface AudioEnergyPeak {
    time: number;
    energy: number;
}

export interface ProgressBarSpec {
    enabled: boolean;
    color: string;
    position: ProgressBarPosition;
}

export interface ClipperRenderSpec {
    sourceWidth: number;
    sourceHeight: number;
    durationSeconds: number;
    hasAudio: boolean;
    supportsAss: boolean;
    supportsLoudnorm: boolean;
    segments: SubtitleSegment[];
    style: StylePreset;
    exportOptions: VideoExportOptions;
    clipperConfig?: Partial<ClipperConfig> | null;
    subtitleFilterInputPad?: string;
    secondaryVideo?: { width: number; height: number } | null;
    hasHookOverlay?: boolean;
    hasWatermarkOverlay?: boolean;
    hasBgmAudio?: boolean;
    supportsSidechainCompress?: boolean;
}

export interface BurnExtraMedia {
    secondaryVideoBlob?: Blob | null;
    secondaryDimensions?: { width: number; height: number } | null;
    hookOverlayPng?: Uint8Array | null;
    watermarkOverlayPng?: Uint8Array | null;
    bgmAudioBlob?: Blob | null;
    customFontBlob?: Blob | null;
}

export function isExportAspectRatio(value: string): value is ExportAspectRatio {
    return (
        value === 'original' ||
        value === '9:16-crop' ||
        value === '9:16-blur' ||
        value === '1:1-crop' ||
        value === 'dual-speaker' ||
        value === 'dual-video'
    );
}

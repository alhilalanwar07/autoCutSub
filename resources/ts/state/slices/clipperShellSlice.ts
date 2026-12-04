import type { ExportAspectRatio } from '../../types';
import { mergeClipperConfig } from '../../workers/renderPipeline';
import type { EditorState } from '../editorStore';

export interface ClipperShellSliceFields {
    activeClipId: number | null;
    readonly clipsCount: number;
    readonly activeClipperSpeed: number;
    setClipperSpeed(speed: number | string): void;
    setReframeAspectPreset(aspect: ExportAspectRatio): void;
}

/**
 * Slice fondasi state Clipper Studio untuk manajemen klip aktif, kecepatan, dan rasio framing.
 */
export function createClipperShellSlice(): ClipperShellSliceFields & ThisType<EditorState> {
    return {
        activeClipId: null,

        get clipsCount(): number {
            return Array.isArray(this.project.clips) ? this.project.clips.length : 0;
        },

        get activeClipperSpeed(): number {
            return this.project.clipper_config?.speed ?? 1.0;
        },

        setClipperSpeed(speed: number | string): void {
            const parsed = typeof speed === 'string' ? Number.parseFloat(speed) : speed;
            const safeSpeed =
                Math.round(Math.min(2.0, Math.max(0.5, Number.isFinite(parsed) ? parsed : 1.0)) * 100) / 100;
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                speed: safeSpeed,
            });
            this.scheduleSaveProject();
        },

        setReframeAspectPreset(aspect: ExportAspectRatio): void {
            this.exportAspectRatio = aspect;
            const current = mergeClipperConfig(this.project.clipper_config);
            this.project.clipper_config = mergeClipperConfig(current, {
                reframe: {
                    ...current.reframe,
                    mode: aspect,
                },
            });
            this.scheduleSaveProject();
        },
    };
}

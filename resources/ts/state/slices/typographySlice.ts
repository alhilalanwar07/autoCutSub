import { CUSTOM_FONT_FAMILY, normalizeFontFamily } from '../../subtitles/fontCatalog';
import { registerCustomFontFace, validateCustomFontFile } from '../../subtitles/customFontLoader';
import type { EditorState } from '../editorStore';

export interface TypographySliceFields {
    customFontFile: File | null;
    customFontFilename: string;
    isDraggingSubtitle: boolean;

    readonly isCustomFontSelected: boolean;
    readonly customFontMissing: boolean;
    readonly subtitleHasCustomPosition: boolean;
    readonly subtitleContainerStyle: Record<string, string>;

    selectFontFamily(family: string): void;
    handleCustomFontInput(event: Event): Promise<void>;
    clearCustomFont(): void;
    setSubtitleShadow(depth: number | string): void;
    setSubtitlePop(enabled: boolean): void;
    setSubtitlePositionY(percent: number | null, deferSave?: boolean): void;
    resetSubtitlePosition(): void;
    startSubtitleDrag(event: PointerEvent): void;
    moveSubtitleDrag(event: PointerEvent): void;
    endSubtitleDrag(event: PointerEvent): void;
}

/**
 * Slice Pro Typography Studio: font viral, font kustom, drop shadow, Pop/Bounce, dan drag posisi subtitle.
 */
export function createTypographySlice(): TypographySliceFields & ThisType<EditorState> {
    let dragFrameTop = 0;
    let dragFrameHeight = 1;
    let dragPointerTarget: HTMLElement | null = null;

    return {
        customFontFile: null,
        customFontFilename: '',
        isDraggingSubtitle: false,

        get isCustomFontSelected(): boolean {
            return normalizeFontFamily(this.project.style_preset.fontFamily) === CUSTOM_FONT_FAMILY;
        },

        get customFontMissing(): boolean {
            return this.isCustomFontSelected && this.customFontFile === null;
        },

        get subtitleHasCustomPosition(): boolean {
            const y = this.project.style_preset.positionY;
            return typeof y === 'number' && Number.isFinite(y);
        },

        get subtitleContainerStyle(): Record<string, string> {
            const y = this.project.style_preset.positionY;
            if (typeof y !== 'number' || !Number.isFinite(y)) {
                return {};
            }
            return {
                top: `${Math.min(95, Math.max(5, y))}%`,
                bottom: 'auto',
                transform: 'translateY(-50%)',
            };
        },

        selectFontFamily(family: string): void {
            this.project.style_preset.fontFamily = normalizeFontFamily(family);
            this.scheduleSaveProject();
        },

        async handleCustomFontInput(event: Event): Promise<void> {
            const input = event.target as HTMLInputElement;
            const file = input.files?.[0];
            input.value = '';
            if (!file) {
                return;
            }

            const validation = validateCustomFontFile(file.name, file.size);
            if (!validation.ok) {
                this.pushToast('error', validation.message);
                return;
            }

            try {
                await registerCustomFontFace(file);
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof Error ? err.message : 'Font kustom tidak dapat dimuat oleh browser.'
                );
                return;
            }

            this.customFontFile = file;
            this.customFontFilename = file.name;
            this.project.style_preset.fontFamily = CUSTOM_FONT_FAMILY;
            this.scheduleSaveProject();
            this.pushToast('success', `Font kustom "${file.name}" dipakai untuk subtitle.`);
        },

        clearCustomFont(): void {
            this.customFontFile = null;
            this.customFontFilename = '';
            if (this.isCustomFontSelected) {
                this.project.style_preset.fontFamily = 'Poppins';
                this.scheduleSaveProject();
            }
        },

        setSubtitleShadow(depth: number | string): void {
            const parsed = typeof depth === 'string' ? Number.parseFloat(depth) : depth;
            this.project.style_preset.shadowDepth = Math.min(
                8,
                Math.max(0, Number.isFinite(parsed) ? Math.round(parsed) : 0)
            );
            this.scheduleSaveProject();
        },

        setSubtitlePop(enabled: boolean): void {
            this.project.style_preset.popAnimation = Boolean(enabled);
            this.scheduleSaveProject();
        },

        setSubtitlePositionY(percent: number | null, deferSave = false): void {
            this.project.style_preset.positionY =
                percent === null || !Number.isFinite(percent)
                    ? null
                    : Math.round(Math.min(95, Math.max(5, percent)) * 10) / 10;
            if (!deferSave) {
                this.scheduleSaveProject();
            }
        },

        resetSubtitlePosition(): void {
            this.setSubtitlePositionY(null);
        },

        startSubtitleDrag(event: PointerEvent): void {
            if (event.button !== 0 && event.pointerType === 'mouse') {
                return;
            }
            const frame = document.getElementById('editor-reframe-frame');
            const target = event.currentTarget as HTMLElement | null;
            if (!frame || !target) {
                return;
            }

            const rect = frame.getBoundingClientRect();
            dragFrameTop = rect.top;
            dragFrameHeight = Math.max(1, rect.height);
            dragPointerTarget = target;
            this.isDraggingSubtitle = true;

            if (typeof target.setPointerCapture === 'function') {
                try {
                    target.setPointerCapture(event.pointerId);
                } catch {
                    // ignore if pointer capture is unavailable
                }
            }
        },

        moveSubtitleDrag(event: PointerEvent): void {
            if (!this.isDraggingSubtitle) {
                return;
            }
            const percent = ((event.clientY - dragFrameTop) / dragFrameHeight) * 100;
            this.setSubtitlePositionY(percent, true);
        },

        endSubtitleDrag(event: PointerEvent): void {
            if (!this.isDraggingSubtitle) {
                return;
            }
            if (dragPointerTarget && typeof dragPointerTarget.releasePointerCapture === 'function') {
                try {
                    dragPointerTarget.releasePointerCapture(event.pointerId);
                } catch {
                    // ignore if already released
                }
            }
            dragPointerTarget = null;
            this.isDraggingSubtitle = false;
            this.scheduleSaveProject();
        },
    };
}

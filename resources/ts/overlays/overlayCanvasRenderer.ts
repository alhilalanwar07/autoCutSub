import type {
    AudioMixConfig,
    BrandingConfig,
    HookBannerStyle,
    ProgressBarPosition,
    WatermarkPosition,
} from '../types/clipper';

export interface HookBannerLayout {
    style: HookBannerStyle;
    lines: string[];
    boxX: number;
    boxY: number;
    boxW: number;
    boxH: number;
    fontSize: number;
    lineHeight: number;
    paddingX: number;
    paddingY: number;
    radius: number;
}

export interface WatermarkLayout {
    x: number;
    y: number;
    boxW: number;
    boxH: number;
    logoSize: number;
    fontSize: number;
    opacity: number;
    align: 'left' | 'right';
}

const DEFAULT_BRANDING: BrandingConfig = {
    hookEnabled: false,
    hookText: '',
    hookStyle: 'bold-pill',
    hookDurationSeconds: 4,
    watermarkText: '',
    watermarkPosition: 'top-right',
    watermarkOpacity: 0.8,
    progressBarEnabled: false,
    progressBarColor: '#6366F1',
    progressBarPosition: 'bottom',
    punchInEnabled: false,
    punchInIntervalSeconds: 5,
    punchInScale: 1.1,
};

const DEFAULT_AUDIO_MIX: AudioMixConfig = {
    bgmVolume: 0.2,
    bgmDucking: true,
    bgmFadeSeconds: 1.0,
};

function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) {
        return min;
    }
    return Math.min(max, Math.max(min, value));
}

function isHookStyle(value: unknown): value is HookBannerStyle {
    return value === 'bold-pill' || value === 'twitter-card' || value === 'breaking-banner';
}

function isWatermarkPosition(value: unknown): value is WatermarkPosition {
    return (
        value === 'top-left' || value === 'top-right' || value === 'bottom-left' || value === 'bottom-right'
    );
}

function isProgressPosition(value: unknown): value is ProgressBarPosition {
    return value === 'top' || value === 'bottom';
}

/**
 * Menormalkan konfigurasi branding & overlay retensi agar selalu berada dalam rentang aman.
 */
export function normalizeBrandingConfig(branding?: Partial<BrandingConfig> | null): BrandingConfig {
    const rawColor = typeof branding?.progressBarColor === 'string' ? branding.progressBarColor.trim() : '';
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor.toUpperCase() : '#6366F1';

    return {
        hookEnabled: Boolean(branding?.hookEnabled ?? DEFAULT_BRANDING.hookEnabled),
        hookText: typeof branding?.hookText === 'string' ? branding.hookText.slice(0, 220) : '',
        hookStyle: isHookStyle(branding?.hookStyle) ? branding.hookStyle : DEFAULT_BRANDING.hookStyle,
        hookDurationSeconds: Math.round(clamp(Number(branding?.hookDurationSeconds ?? 4), 0, 30) * 10) / 10,
        watermarkText: typeof branding?.watermarkText === 'string' ? branding.watermarkText.slice(0, 60) : '',
        watermarkPosition: isWatermarkPosition(branding?.watermarkPosition)
            ? branding.watermarkPosition
            : DEFAULT_BRANDING.watermarkPosition,
        watermarkOpacity: Math.round(clamp(Number(branding?.watermarkOpacity ?? 0.8), 0.15, 1.0) * 100) / 100,
        progressBarEnabled: Boolean(branding?.progressBarEnabled ?? DEFAULT_BRANDING.progressBarEnabled),
        progressBarColor: safeColor,
        progressBarPosition: isProgressPosition(branding?.progressBarPosition)
            ? branding.progressBarPosition
            : DEFAULT_BRANDING.progressBarPosition,
        punchInEnabled: Boolean(branding?.punchInEnabled ?? DEFAULT_BRANDING.punchInEnabled),
        punchInIntervalSeconds:
            Math.round(clamp(Number(branding?.punchInIntervalSeconds ?? 5), 2, 30) * 10) / 10,
        punchInScale: Math.round(clamp(Number(branding?.punchInScale ?? 1.1), 1.02, 1.3) * 100) / 100,
    };
}

/**
 * Menormalkan konfigurasi Track A2 Background Music + Auto-Ducking.
 */
export function normalizeAudioMixConfig(audioMix?: Partial<AudioMixConfig> | null): AudioMixConfig {
    return {
        bgmVolume:
            Math.round(clamp(Number(audioMix?.bgmVolume ?? DEFAULT_AUDIO_MIX.bgmVolume), 0, 1) * 100) / 100,
        bgmDucking: Boolean(audioMix?.bgmDucking ?? DEFAULT_AUDIO_MIX.bgmDucking),
        bgmFadeSeconds:
            Math.round(
                clamp(Number(audioMix?.bgmFadeSeconds ?? DEFAULT_AUDIO_MIX.bgmFadeSeconds), 0, 5) * 10
            ) / 10,
    };
}

/**
 * Memecah teks headline Hook agar muat rapi ke dalam 1-3 baris pada batas karakter per baris.
 */
export function wrapOverlayText(text: string, maxCharsPerLine: number, maxLines = 3): string[] {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
        return [];
    }

    const safeLimit = Math.max(8, Math.floor(maxCharsPerLine));
    const safeMaxLines = Math.max(1, Math.floor(maxLines));
    const words = cleaned.split(' ');
    const lines: string[] = [];
    let current = '';

    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        if (!current) {
            current = word;
            continue;
        }
        if (current.length + 1 + word.length <= safeLimit) {
            current = `${current} ${word}`;
            continue;
        }
        lines.push(current);
        current = word;

        if (lines.length === safeMaxLines - 1) {
            const rest = [current, ...words.slice(i + 1)].join(' ');
            if (rest.length <= safeLimit) {
                lines.push(rest);
            } else {
                lines.push(`${rest.slice(0, Math.max(1, safeLimit - 1)).trimEnd()}…`);
            }
            return lines;
        }
    }

    if (current) {
        if (lines.length < safeMaxLines) {
            lines.push(current.length <= safeLimit ? current : `${current.slice(0, safeLimit - 1)}…`);
        } else {
            const last = lines[lines.length - 1];
            lines[lines.length - 1] = last.endsWith('…')
                ? last
                : `${last.slice(0, Math.max(1, safeLimit - 1)).trimEnd()}…`;
        }
    }

    return lines;
}

/**
 * Menentukan apakah Hook Banner aktif pada timestamp video tertentu.
 */
export function isHookVisibleAtTime(currentTime: number, branding: BrandingConfig): boolean {
    if (!branding.hookEnabled || branding.hookText.trim() === '') {
        return false;
    }
    if (branding.hookDurationSeconds <= 0) {
        return true;
    }
    const safeT = Math.max(0, Number.isFinite(currentTime) ? currentTime : 0);
    return safeT <= branding.hookDurationSeconds;
}

/**
 * Menentukan apakah langkah interval ganjil Auto Zoom Punch-In sedang aktif pada timestamp tertentu.
 */
export function isPunchInZoomActive(currentTime: number, branding: BrandingConfig): boolean {
    if (!branding.punchInEnabled) {
        return false;
    }
    const interval = clamp(branding.punchInIntervalSeconds, 2, 30);
    const safeT = Math.max(0, Number.isFinite(currentTime) ? currentTime : 0);
    return Math.floor(safeT / interval) % 2 === 1;
}

/**
 * Menghitung tata letak piksel proporsional Hook Headline Banner di kanvas video target.
 */
export function computeHookBannerLayout(
    width: number,
    height: number,
    branding: BrandingConfig
): HookBannerLayout {
    const safeW = Math.max(320, Math.round(width || 1080));
    const safeH = Math.max(240, Math.round(height || 1920));
    const baseSide = Math.min(safeW, safeH);
    const lines = wrapOverlayText(branding.hookText, branding.hookStyle === 'twitter-card' ? 30 : 24, 3);
    const lineCount = Math.max(1, lines.length);

    const fontSize = Math.round(clamp(baseSide * 0.044, 18, 54));
    const lineHeight = Math.round(fontSize * 1.28);
    const paddingX = Math.round(clamp(baseSide * 0.036, 16, 44));
    const paddingY = Math.round(clamp(baseSide * 0.024, 12, 30));
    const headerExtra =
        branding.hookStyle === 'twitter-card'
            ? Math.round(fontSize * 1.35)
            : branding.hookStyle === 'breaking-banner'
              ? Math.round(fontSize * 0.95)
              : 0;

    const maxChars = Math.max(12, ...lines.map((l) => l.length));
    const estimatedTextWidth = maxChars * fontSize * 0.56 + paddingX * 2;
    const minCardW = Math.round(safeW * 0.54);
    const maxCardW = Math.round(safeW * 0.88);
    const boxW = Math.round(
        clamp(branding.hookStyle === 'bold-pill' ? estimatedTextWidth : maxCardW * 0.96, minCardW, maxCardW)
    );
    const boxH = Math.round(lineCount * lineHeight + paddingY * 2 + headerExtra);
    const boxX = Math.round((safeW - boxW) / 2);
    const boxY = Math.round(safeH * (safeH > safeW ? 0.11 : 0.07));
    const radius =
        branding.hookStyle === 'bold-pill'
            ? Math.round(Math.min(36, boxH * 0.28))
            : branding.hookStyle === 'twitter-card'
              ? Math.round(clamp(baseSide * 0.024, 12, 26))
              : Math.round(clamp(baseSide * 0.016, 8, 18));

    return {
        style: branding.hookStyle,
        lines,
        boxX,
        boxY,
        boxW,
        boxH,
        fontSize,
        lineHeight,
        paddingX,
        paddingY,
        radius,
    };
}

/**
 * Menghitung tata letak piksel Watermark Channel + opsional logo di salah satu dari 4 sudut video.
 */
export function computeWatermarkLayout(
    width: number,
    height: number,
    branding: BrandingConfig,
    hasLogo: boolean
): WatermarkLayout {
    const safeW = Math.max(320, Math.round(width || 1080));
    const safeH = Math.max(240, Math.round(height || 1920));
    const baseSide = Math.min(safeW, safeH);
    const marginX = Math.round(clamp(safeW * 0.04, 16, 48));
    const marginY = Math.round(clamp(safeH * (branding.progressBarEnabled ? 0.045 : 0.035), 18, 68));
    const fontSize = Math.round(clamp(baseSide * 0.026, 13, 30));
    const logoSize = hasLogo ? Math.round(fontSize * 1.45) : 0;
    const padX = Math.round(fontSize * 0.65);
    const padY = Math.round(fontSize * 0.42);
    const handle = branding.watermarkText.trim();
    const textW = handle ? Math.round(handle.length * fontSize * 0.56) : 0;
    const gap = hasLogo && handle ? Math.round(fontSize * 0.45) : 0;

    const boxW = Math.min(Math.round(safeW * 0.65), Math.max(40, padX * 2 + logoSize + gap + textW));
    const boxH = Math.max(logoSize, fontSize) + padY * 2;

    const isRight =
        branding.watermarkPosition === 'top-right' || branding.watermarkPosition === 'bottom-right';
    const isBottom =
        branding.watermarkPosition === 'bottom-left' || branding.watermarkPosition === 'bottom-right';

    return {
        x: isRight ? Math.max(marginX, safeW - marginX - boxW) : marginX,
        y: isBottom ? Math.max(marginY, safeH - marginY - boxH) : marginY,
        boxW,
        boxH,
        logoSize,
        fontSize,
        opacity: clamp(branding.watermarkOpacity, 0.15, 1.0),
        align: isRight ? 'right' : 'left',
    };
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array | null> {
    const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/png');
    });
    if (!blob) {
        return null;
    }
    return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Merender Hook Headline Banner menjadi PNG transparan beresolusi target penuh (WYSIWYG).
 */
export async function renderHookBannerPng(
    width: number,
    height: number,
    brandingInput: BrandingConfig
): Promise<Uint8Array | null> {
    const branding = normalizeBrandingConfig(brandingInput);
    if (!branding.hookEnabled || branding.hookText.trim() === '' || typeof document === 'undefined') {
        return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(320, Math.round(width || 1080));
    canvas.height = Math.max(240, Math.round(height || 1920));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        return null;
    }

    const layout = computeHookBannerLayout(canvas.width, canvas.height, branding);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.shadowColor = 'rgba(2, 6, 23, 0.45)';
    ctx.shadowBlur = Math.round(layout.fontSize * 0.55);
    ctx.shadowOffsetY = Math.round(layout.fontSize * 0.22);

    if (layout.style === 'twitter-card') {
        drawRoundedRect(ctx, layout.boxX, layout.boxY, layout.boxW, layout.boxH, layout.radius);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.shadowColor = 'transparent';

        const avatarR = Math.round(layout.fontSize * 0.48);
        const avatarCx = layout.boxX + layout.paddingX + avatarR;
        const avatarCy = layout.boxY + layout.paddingY + avatarR;

        ctx.beginPath();
        ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
        ctx.fillStyle = '#4F46E5';
        ctx.fill();

        const handleLabel = branding.watermarkText.trim() || '@AutoCutSub';
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 ${Math.round(layout.fontSize * 0.65)}px Poppins, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(handleLabel, avatarCx + avatarR + Math.round(layout.fontSize * 0.45), avatarCy);

        ctx.fillStyle = '#0F172A';
        ctx.font = `700 ${layout.fontSize}px Poppins, sans-serif`;
        ctx.textBaseline = 'top';
        const textStartY = layout.boxY + layout.paddingY + Math.round(layout.fontSize * 1.3);
        layout.lines.forEach((line, idx) => {
            ctx.fillText(
                line,
                layout.boxX + layout.paddingX,
                textStartY + idx * layout.lineHeight,
                layout.boxW - layout.paddingX * 2
            );
        });
    } else if (layout.style === 'breaking-banner') {
        drawRoundedRect(ctx, layout.boxX, layout.boxY, layout.boxW, layout.boxH, layout.radius);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = Math.max(2, Math.round(layout.fontSize * 0.08));
        ctx.strokeStyle = '#E11D48';
        ctx.stroke();

        const badgeH = Math.round(layout.fontSize * 0.95);
        drawRoundedRect(
            ctx,
            layout.boxX + layout.paddingX,
            layout.boxY + Math.round(layout.paddingY * 0.55),
            Math.round(layout.fontSize * 4.4),
            badgeH,
            Math.round(badgeH * 0.3)
        );
        ctx.fillStyle = '#E11D48';
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 ${Math.round(layout.fontSize * 0.52)}px Poppins, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
            'HIGHLIGHT',
            layout.boxX + layout.paddingX + Math.round(layout.fontSize * 2.2),
            layout.boxY + Math.round(layout.paddingY * 0.55) + badgeH / 2
        );

        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${layout.fontSize}px Poppins, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const textStartY = layout.boxY + layout.paddingY + badgeH;
        layout.lines.forEach((line, idx) => {
            ctx.fillText(
                line,
                layout.boxX + layout.paddingX,
                textStartY + idx * layout.lineHeight,
                layout.boxW - layout.paddingX * 2
            );
        });
    } else {
        drawRoundedRect(ctx, layout.boxX, layout.boxY, layout.boxW, layout.boxH, layout.radius);
        ctx.fillStyle = '#FACC15';
        ctx.fill();
        ctx.shadowColor = 'transparent';

        ctx.fillStyle = '#090D16';
        ctx.font = `800 ${layout.fontSize}px Poppins, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const centerX = layout.boxX + layout.boxW / 2;
        layout.lines.forEach((line, idx) => {
            ctx.fillText(
                line,
                centerX,
                layout.boxY + layout.paddingY + idx * layout.lineHeight,
                layout.boxW - layout.paddingX * 2
            );
        });
    }

    ctx.restore();
    return canvasToPngBytes(canvas);
}

function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () =>
            resolve({
                img,
                cleanup: () => URL.revokeObjectURL(url),
            });
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Gagal memuat gambar logo watermark.'));
        };
        img.src = url;
    });
}

/**
 * Merender Watermark Logo PNG + @handle menjadi layer PNG transparan penuh sesuai posisi sudut target.
 */
export async function renderWatermarkPng(
    width: number,
    height: number,
    brandingInput: BrandingConfig,
    logoFile?: File | null
): Promise<Uint8Array | null> {
    const branding = normalizeBrandingConfig(brandingInput);
    const handle = branding.watermarkText.trim();
    if ((!handle && !logoFile) || typeof document === 'undefined') {
        return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(320, Math.round(width || 1080));
    canvas.height = Math.max(240, Math.round(height || 1920));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        return null;
    }

    const layout = computeWatermarkLayout(canvas.width, canvas.height, branding, Boolean(logoFile));
    const padX = Math.round(layout.fontSize * 0.65);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.globalAlpha = layout.opacity;

    drawRoundedRect(ctx, layout.x, layout.y, layout.boxW, layout.boxH, Math.round(layout.boxH * 0.35));
    ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
    ctx.fill();

    let cursorX = layout.x + padX;
    if (logoFile) {
        let loaded: { img: HTMLImageElement; cleanup: () => void } | null = null;
        try {
            loaded = await loadImageFromFile(logoFile);
            const logoY = layout.y + Math.round((layout.boxH - layout.logoSize) / 2);
            ctx.drawImage(loaded.img, cursorX, logoY, layout.logoSize, layout.logoSize);
            cursorX += layout.logoSize + Math.round(layout.fontSize * 0.45);
        } catch {
            // fallback gracefully to text-only watermark
        } finally {
            loaded?.cleanup();
        }
    }

    if (handle) {
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${layout.fontSize}px Poppins, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
            handle,
            cursorX,
            layout.y + layout.boxH / 2,
            Math.max(24, layout.x + layout.boxW - padX - cursorX)
        );
    }

    ctx.restore();
    return canvasToPngBytes(canvas);
}

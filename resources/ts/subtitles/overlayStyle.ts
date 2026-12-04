import type { BuiltInStyleTemplate, StylePreset, SubtitlePosition } from '../types';
import { isSingleWeightFont } from './fontCatalog';
import { normalizeFontFamily } from './srtClient';

export function hexToRgba(hex: string, opacity: number): string {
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

export function computeOverlayStyle(
    style: StylePreset,
    videoHeight: number,
    videoRenderHeight: number
): Record<string, string> {
    const scale = videoHeight > 0 ? videoRenderHeight / videoHeight : 0.5;
    const scaledFontPx = Math.max(12, Math.round(style.fontSize * scale));
    const scaledMarginPx = Math.max(8, Math.round(style.marginV * scale));
    const stroke = Math.max(0, Math.round(style.outlineWidth * Math.max(0.6, scale * 1.4)));
    const outlineHex = style.outlineColor || '#000000';
    const strokeShadow =
        stroke > 0
            ? `${stroke}px ${stroke}px 0 ${outlineHex}, -${stroke}px ${stroke}px 0 ${outlineHex}, ${stroke}px -${stroke}px 0 ${outlineHex}, -${stroke}px -${stroke}px 0 ${outlineHex}`
            : '';
    const depth = Math.min(8, Math.max(0, Number(style.shadowDepth ?? 0)));
    const dropShadow =
        depth > 0
            ? `0 ${Math.max(1, Math.round(depth * scale * 1.6))}px ${Math.max(2, Math.round(depth * scale * 3))}px rgba(0, 0, 0, 0.7)`
            : '';
    const freePosition = typeof style.positionY === 'number' && Number.isFinite(style.positionY);
    const textShadow = [strokeShadow, dropShadow].filter(Boolean).join(', ') || 'none';

    return {
        fontFamily: `'${normalizeFontFamily(style.fontFamily)}', sans-serif`,
        fontSize: `${scaledFontPx}px`,
        fontWeight: style.bold && !isSingleWeightFont(style.fontFamily) ? '700' : '400',
        color: style.primaryColor || '#FFFFFF',
        backgroundColor: hexToRgba(
            style.backgroundColor || '#000000',
            Number(style.backgroundOpacity ?? 0.45)
        ),
        textShadow,
        marginTop: !freePosition && style.position === 'top' ? `${scaledMarginPx}px` : '0px',
        marginBottom: !freePosition && style.position === 'bottom' ? `${scaledMarginPx}px` : '0px',
    };
}

export function getContrastingTextColor(hex: string): '#0F172A' | '#FFFFFF' {
    const cleaned = hex.trim();
    const match = /^#([0-9a-fA-F]{6})$/.exec(cleaned);
    if (!match) {
        return '#0F172A';
    }
    const intVal = parseInt(match[1], 16);
    const r = (intVal >> 16) & 255;
    const g = (intVal >> 8) & 255;
    const b = intVal & 255;
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    return luminance >= 155 ? '#0F172A' : '#FFFFFF';
}

export function computeActiveWordStyle(style: StylePreset, isActive: boolean): Record<string, string> {
    if (!isActive || !style.highlightMode || style.highlightMode === 'none') {
        return {
            display: 'inline-block',
            transition: 'color 80ms ease, background-color 80ms ease, transform 80ms ease',
        };
    }

    const highlightHex = style.highlightColor || '#FACC15';

    if (style.highlightMode === 'word-box') {
        return {
            display: 'inline-block',
            backgroundColor: highlightHex,
            color: getContrastingTextColor(highlightHex),
            borderRadius: '0.2em',
            padding: '0.02em 0.18em',
            textShadow: 'none',
            transform: 'scale(1.04)',
            transition: 'color 80ms ease, background-color 80ms ease, transform 80ms ease',
        };
    }

    return {
        display: 'inline-block',
        color: highlightHex,
        transform: 'scale(1.07)',
        transition: 'color 80ms ease, background-color 80ms ease, transform 80ms ease',
    };
}

export function getOverlayPositionClass(position: SubtitlePosition): string {
    if (position === 'top') {
        return 'items-start';
    }
    if (position === 'middle') {
        return 'items-center';
    }
    return 'items-end';
}

export const BUILT_IN_STYLE_PRESETS: BuiltInStyleTemplate[] = [
    {
        id: 'studio-clean',
        name: 'Studio Clean',
        description: 'Putih tegas dengan kotak gelap seimbang untuk tutorial & edukasi.',
        settings: {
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
    },
    {
        id: 'shorts-bold-yellow',
        name: 'Shorts Bold Kuning',
        description: 'Kuning kontras tinggi di tengah layar tanpa kotak latar.',
        settings: {
            fontFamily: 'Poppins',
            fontSize: 36,
            primaryColor: '#FACC15',
            outlineColor: '#000000',
            outlineWidth: 5,
            backgroundColor: '#000000',
            backgroundOpacity: 0,
            position: 'middle',
            marginV: 40,
            bold: true,
            uppercase: true,
            highlightMode: 'none',
            highlightColor: '#FACC15',
        },
    },
    {
        id: 'shorts-karaoke-yellow',
        name: 'Viral Karaoke Kuning',
        description: 'Kata aktif menyala kuning terang ala video Shorts/TikTok viral.',
        settings: {
            fontFamily: 'Poppins',
            fontSize: 38,
            primaryColor: '#FFFFFF',
            outlineColor: '#000000',
            outlineWidth: 5,
            backgroundColor: '#000000',
            backgroundOpacity: 0,
            position: 'middle',
            marginV: 44,
            bold: true,
            uppercase: true,
            highlightMode: 'word-color',
            highlightColor: '#FACC15',
        },
    },
    {
        id: 'reels-pop-pill',
        name: 'Reels Pop Pill',
        description: 'Blok kapsul warna menyorot setiap kata aktif di area aman bawah Reels.',
        settings: {
            fontFamily: 'Poppins',
            fontSize: 34,
            primaryColor: '#FFFFFF',
            outlineColor: '#000000',
            outlineWidth: 3,
            backgroundColor: '#000000',
            backgroundOpacity: 0,
            position: 'bottom',
            marginV: 64,
            bold: true,
            uppercase: true,
            highlightMode: 'word-box',
            highlightColor: '#6366F1',
        },
    },
    {
        id: 'podcast-minimal',
        name: 'Podcast Minimal',
        description: 'Lato bersih dengan kotak latar solid halus untuk diskusi panjang.',
        settings: {
            fontFamily: 'Lato',
            fontSize: 24,
            primaryColor: '#F8FAFC',
            outlineColor: '#0F172A',
            outlineWidth: 2,
            backgroundColor: '#0F172A',
            backgroundOpacity: 0.7,
            position: 'bottom',
            marginV: 42,
            bold: false,
            uppercase: false,
            highlightMode: 'none',
            highlightColor: '#FACC15',
        },
    },
];

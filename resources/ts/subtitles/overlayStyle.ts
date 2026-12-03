import type { BuiltInStyleTemplate, StylePreset, SubtitlePosition } from '../types';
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
    const textShadow =
        stroke > 0
            ? `${stroke}px ${stroke}px 0 ${outlineHex}, -${stroke}px ${stroke}px 0 ${outlineHex}, ${stroke}px -${stroke}px 0 ${outlineHex}, -${stroke}px -${stroke}px 0 ${outlineHex}`
            : 'none';

    return {
        fontFamily: `'${normalizeFontFamily(style.fontFamily)}', sans-serif`,
        fontSize: `${scaledFontPx}px`,
        fontWeight: style.bold ? '700' : '400',
        color: style.primaryColor || '#FFFFFF',
        backgroundColor: hexToRgba(
            style.backgroundColor || '#000000',
            Number(style.backgroundOpacity ?? 0.45)
        ),
        textShadow,
        marginTop: style.position === 'top' ? `${scaledMarginPx}px` : '0px',
        marginBottom: style.position === 'bottom' ? `${scaledMarginPx}px` : '0px',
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
        },
    },
];

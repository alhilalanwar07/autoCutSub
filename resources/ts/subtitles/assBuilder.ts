import type { StylePreset, SubtitleSegment } from '../types';
import { getContrastingTextColor } from './overlayStyle';
import { resolveSegmentWordLines } from './smartRebreak';
import { normalizeFontFamily } from './srtClient';

function escapeAssText(text: string): string {
    return text.replace(/\{/g, '\\{').replace(/\}/g, '\\}');
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function normalizeHex(hex: string, fallback = '#FFFFFF'): string {
    const cleaned = hex.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
        return cleaned.toUpperCase();
    }
    if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
        const [, r, g, b] = cleaned;
        return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    return fallback;
}

const POP_ANIMATION_TAG = '\\fscx72\\fscy72\\t(0,90,\\fscx112\\fscy112)\\t(90,170,\\fscx100\\fscy100)';

/**
 * Membangun blok override ASS awal event: posisi bebas (\an5\pos) dan animasi Pop/Bounce opsional.
 */
function buildLeadTags(style: StylePreset, width: number, height: number, withPop: boolean): string {
    const parts: string[] = [];
    const y = style.positionY;
    if (typeof y === 'number' && Number.isFinite(y)) {
        const px = Math.round(width / 2);
        const py = Math.round((clamp(y, 5, 95) / 100) * height);
        parts.push(`\\an5\\pos(${px},${py})`);
    }
    if (withPop && style.popAnimation) {
        parts.push(POP_ANIMATION_TAG);
    }
    return parts.length > 0 ? `{${parts.join('')}}` : '';
}

/**
 * Convert #RRGGBB and opacity (0..1) to ASS &HAABBGGRR (00 = opaque, FF = transparent).
 */
export function hexToAssColor(hex: string, opacity: number): string {
    const safeHex = normalizeHex(hex);
    const rr = safeHex.slice(1, 3);
    const gg = safeHex.slice(3, 5);
    const bb = safeHex.slice(5, 7);
    const alpha = Math.round((1 - clamp(opacity, 0, 1)) * 255);
    const aa = alpha.toString(16).padStart(2, '0').toUpperCase();

    return `&H${aa}${bb}${gg}${rr}`;
}

function formatAssTimestamp(seconds: number): string {
    const totalCs = Math.round(Math.max(0, seconds) * 100);
    const hours = Math.floor(totalCs / 360_000);
    const remAfterHours = totalCs % 360_000;
    const minutes = Math.floor(remAfterHours / 6_000);
    const remAfterMinutes = remAfterHours % 6_000;
    const secs = Math.floor(remAfterMinutes / 100);
    const cs = remAfterMinutes % 100;

    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function buildAssContent(
    segments: SubtitleSegment[],
    style: StylePreset,
    width: number,
    height: number
): string {
    const playResX = Math.max(320, Math.round(width || 1280));
    const playResY = Math.max(240, Math.round(height || 720));
    const fontName = normalizeFontFamily(style.fontFamily);
    const fontSize = clamp(Math.round(style.fontSize || 28), 12, 120);
    const primaryColor = hexToAssColor(style.primaryColor, 1);
    const outlineColor = hexToAssColor(style.outlineColor, 1);
    const bgOpacity = clamp(Number(style.backgroundOpacity ?? 0.45), 0, 1);
    const backColor = hexToAssColor(style.backgroundColor || '#000000', bgOpacity);
    const boldFlag = style.bold ? -1 : 0;
    const borderStyle = bgOpacity > 0.05 ? 3 : 1;
    const outlineWidth = clamp(Number(style.outlineWidth ?? 3), 0, 12);
    const shadowDepth = clamp(Number(style.shadowDepth ?? 0), 0, 8);
    const shadow = shadowDepth > 0 ? shadowDepth : bgOpacity > 0.05 ? 0 : 1;
    const alignment = style.position === 'top' ? 8 : style.position === 'middle' ? 5 : 2;
    const marginV = clamp(Math.round(style.marginV ?? 48), 0, Math.round(playResY * 0.45));

    const lines = [
        '[Script Info]',
        'ScriptType: v4.00+',
        `PlayResX: ${playResX}`,
        `PlayResY: ${playResY}`,
        'WrapStyle: 0',
        'ScaledBorderAndShadow: yes',
        '',
        '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
        `Style: Default,${fontName},${fontSize},${primaryColor},${primaryColor},${outlineColor},${backColor},${boldFlag},0,0,0,100,100,0,0,${borderStyle},${outlineWidth},${shadow},${alignment},32,32,${marginV},1`,
        '',
        '[Events]',
        'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ];

    const highlightMode = style.highlightMode ?? 'none';

    if (highlightMode === 'word-color' || highlightMode === 'word-box') {
        const highlightHex = style.highlightColor || '#FACC15';
        const highlightAss = hexToAssColor(highlightHex, 1);
        const contrastAss = hexToAssColor(getContrastingTextColor(highlightHex), 1);
        const boxBorderW = clamp(Math.max(4, outlineWidth + 2), 2, 14);

        for (const seg of segments) {
            const wordLines = resolveSegmentWordLines(seg);
            if (wordLines.length === 0) {
                continue;
            }
            const flatWords = wordLines.flat();
            const segStart = Math.max(0, Number(seg.start_seconds) || 0);
            const segEnd = Math.max(segStart + 0.05, Number(seg.end_seconds) || segStart + 0.5);

            for (let activeIdx = 0; activeIdx < flatWords.length; activeIdx++) {
                const intervalStart =
                    activeIdx === 0 ? segStart : Math.max(segStart, flatWords[activeIdx].start);
                const nextWordStart =
                    activeIdx + 1 < flatWords.length ? flatWords[activeIdx + 1].start : segEnd;
                const intervalEnd =
                    activeIdx === flatWords.length - 1
                        ? segEnd
                        : Math.max(intervalStart + 0.02, Math.min(segEnd, nextWordStart));

                if (intervalEnd <= intervalStart) {
                    continue;
                }

                const renderedLines = wordLines.map((line) =>
                    line
                        .map((w) => {
                            const displayWord = style.uppercase ? w.word.toUpperCase() : w.word;
                            const escapedWord = escapeAssText(displayWord);
                            if (w.wordIndex !== activeIdx) {
                                return escapedWord;
                            }
                            if (highlightMode === 'word-box') {
                                return `{\\c${contrastAss}\\3c${highlightAss}\\4c${highlightAss}\\bord${boxBorderW}\\fscx106\\fscy106}${escapedWord}{\\r}`;
                            }
                            return `{\\c${highlightAss}\\fscx108\\fscy108}${escapedWord}{\\r}`;
                        })
                        .join(' ')
                );

                const leadTags = buildLeadTags(style, playResX, playResY, activeIdx === 0);

                lines.push(
                    `Dialogue: 0,${formatAssTimestamp(intervalStart)},${formatAssTimestamp(intervalEnd)},Default,,0,0,0,,${leadTags}${renderedLines.join('\\N')}`
                );
            }
        }

        return lines.join('\n') + '\n';
    }

    for (const seg of segments) {
        let text = seg.text.replace(/\r\n|\r/g, '\n').trim();
        if (!text) {
            continue;
        }
        if (style.uppercase) {
            text = text.toUpperCase();
        }
        text = escapeAssText(text).replace(/\n/g, '\\N');

        const start = Math.max(0, Number(seg.start_seconds) || 0);
        const end = Math.max(start + 0.05, Number(seg.end_seconds) || start + 0.5);

        const leadTags = buildLeadTags(style, playResX, playResY, true);

        lines.push(
            `Dialogue: 0,${formatAssTimestamp(start)},${formatAssTimestamp(end)},Default,,0,0,0,,${leadTags}${text}`
        );
    }

    return lines.join('\n') + '\n';
}

export function buildDrawtextFilterScript(
    segments: SubtitleSegment[],
    style: StylePreset,
    _width: number,
    height: number,
    inputPad = '0:v'
): { filterScript: string; textFiles: Array<{ filename: string; content: string }> } {
    const fontSize = clamp(Math.round(style.fontSize || 28), 12, 120);
    const fontColor = normalizeHex(style.primaryColor, '#FFFFFF');
    const borderColor = normalizeHex(style.outlineColor, '#000000');
    const borderW = clamp(Number(style.outlineWidth ?? 3), 0, 12);
    const bgOpacity = clamp(Number(style.backgroundOpacity ?? 0.45), 0, 1);
    const boxColor = normalizeHex(style.backgroundColor || '#000000', '#000000');
    const marginV = clamp(Math.round(style.marginV ?? 48), 0, Math.round((height || 720) * 0.45));

    const customY = style.positionY;
    const hasCustomY = typeof customY === 'number' && Number.isFinite(customY);
    const drawShadow = clamp(Number(style.shadowDepth ?? 0), 0, 8);

    const yExpr = hasCustomY
        ? `h*${(clamp(customY, 5, 95) / 100).toFixed(4)}-text_h/2`
        : style.position === 'top'
          ? String(marginV)
          : style.position === 'middle'
            ? '(h-text_h)/2'
            : `h-text_h-${marginV}`;

    const textFiles: Array<{ filename: string; content: string }> = [];
    const drawtextNodes: string[] = [];

    segments.forEach((seg, idx) => {
        let text = seg.text.replace(/\r\n|\r/g, '\n').trim();
        if (!text) {
            return;
        }
        if (style.uppercase) {
            text = text.toUpperCase();
        }

        const filename = `seg_${idx}.txt`;
        textFiles.push({ filename, content: text });

        const start = Math.max(0, Number(seg.start_seconds) || 0).toFixed(3);
        const end = Math.max(Number(start) + 0.05, Number(seg.end_seconds) || Number(start) + 0.5).toFixed(3);

        const parts = [
            'fontfile=/fonts/font.ttf',
            `textfile=${filename}`,
            `fontsize=${fontSize}`,
            `fontcolor=${fontColor}`,
            `borderw=${borderW}`,
            `bordercolor=${borderColor}`,
            'x=(w-text_w)/2',
            `y=${yExpr}`,
            `enable='between(t,${start},${end})'`,
        ];

        if (bgOpacity > 0.05) {
            parts.push('box=1', `boxcolor=${boxColor}@${bgOpacity.toFixed(2)}`, 'boxborderw=10');
        }

        if (drawShadow > 0) {
            parts.push(`shadowx=${drawShadow}`, `shadowy=${drawShadow}`, 'shadowcolor=black@0.6');
        }

        drawtextNodes.push(`drawtext=${parts.join(':')}`);
    });

    if (drawtextNodes.length === 0) {
        return { filterScript: `[${inputPad}]null[outv]`, textFiles: [] };
    }

    return {
        filterScript: `[${inputPad}]${drawtextNodes.join(',')}[outv]`,
        textFiles,
    };
}

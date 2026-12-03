import { describe, expect, it } from 'vitest';
import {
    buildAssContent,
    buildDrawtextFilterScript,
    hexToAssColor,
} from '../../resources/ts/subtitles/assBuilder';
import type { StylePreset, SubtitleSegment } from '../../resources/ts/types';

const baseStyle: StylePreset = {
    fontFamily: 'Poppins',
    fontSize: 32,
    primaryColor: '#FACC15',
    outlineColor: '#112233',
    outlineWidth: 4,
    backgroundColor: '#000000',
    backgroundOpacity: 0.5,
    position: 'bottom',
    marginV: 48,
    bold: true,
    uppercase: false,
};

const sampleSegments: SubtitleSegment[] = [
    { sequence: 1, start_seconds: 0.5, end_seconds: 2.5, text: 'Baris 1\nBaris {khusus}' },
];

describe('assBuilder', () => {
    it('mengonversi #RRGGBB dan opasitas ke format ASS &HAABBGGRR', () => {
        expect(hexToAssColor('#FF0000', 1)).toBe('&H000000FF');
        expect(hexToAssColor('#00FF00', 0)).toBe('&HFF00FF00');
        expect(hexToAssColor('#112233', 0.5)).toBe('&H80332211');
        expect(hexToAssColor('invalid', 1)).toBe('&H00FFFFFF');
    });

    it('membangun konten ASS dengan alignment, uppercase, dan escaping karakter khusus', () => {
        const ass = buildAssContent(
            sampleSegments,
            { ...baseStyle, position: 'top', uppercase: true, fontFamily: 'Lato' },
            1920,
            1080
        );

        expect(ass).toContain('PlayResX: 1920');
        expect(ass).toContain('PlayResY: 1080');
        expect(ass).toContain('Style: Default,Lato,32,');
        expect(ass).toContain(',8,32,32,48,1');
        expect(ass).toContain(
            'Dialogue: 0,0:00:00.50,0:00:02.50,Default,,0,0,0,,BARIS 1\\NBARIS \\{KHUSUS\\}'
        );
    });

    it('membangun filter drawtext untuk FFmpeg beserta textfile', () => {
        const { filterScript, textFiles } = buildDrawtextFilterScript(
            sampleSegments,
            { ...baseStyle, position: 'middle' },
            1280,
            720
        );

        expect(textFiles).toHaveLength(1);
        expect(textFiles[0].filename).toBe('seg_0.txt');
        expect(filterScript).toContain('drawtext=fontfile=/fonts/font.ttf:textfile=seg_0.txt:fontsize=32');
        expect(filterScript).toContain('y=(h-text_h)/2');
        expect(filterScript).toContain('box=1:boxcolor=#000000@0.50:boxborderw=10');
        expect(filterScript.endsWith('[outv]')).toBe(true);
    });

    it('mengembalikan null filter jika tidak ada segmen valid pada drawtext', () => {
        const { filterScript, textFiles } = buildDrawtextFilterScript(
            [{ sequence: 1, start_seconds: 0, end_seconds: 1, text: '   ' }],
            baseStyle,
            1280,
            720
        );

        expect(textFiles).toEqual([]);
        expect(filterScript).toBe('[0:v]null[outv]');
    });
});

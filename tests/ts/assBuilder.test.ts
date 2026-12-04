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

    it('menghasilkan event Dialogue per kata dengan tag highlight ASS pada mode word-color', () => {
        const ass = buildAssContent(
            [
                {
                    sequence: 1,
                    start_seconds: 0,
                    end_seconds: 2.0,
                    text: 'Halo\ndunia kita',
                    words: [
                        { word: 'Halo', start: 0.0, end: 0.6 },
                        { word: 'dunia', start: 0.7, end: 1.3 },
                        { word: 'kita', start: 1.4, end: 2.0 },
                    ],
                },
            ],
            {
                ...baseStyle,
                uppercase: true,
                highlightMode: 'word-color',
                highlightColor: '#FACC15',
            },
            1080,
            1920
        );

        expect(ass).toContain(
            'Dialogue: 0,0:00:00.00,0:00:00.70,Default,,0,0,0,,{\\c&H0015CCFA\\fscx108\\fscy108}HALO{\\r}\\NDUNIA KITA'
        );
        expect(ass).toContain(
            'Dialogue: 0,0:00:00.70,0:00:01.40,Default,,0,0,0,,HALO\\N{\\c&H0015CCFA\\fscx108\\fscy108}DUNIA{\\r} KITA'
        );
        expect(ass).toContain(
            'Dialogue: 0,0:00:01.40,0:00:02.00,Default,,0,0,0,,HALO\\NDUNIA {\\c&H0015CCFA\\fscx108\\fscy108}KITA{\\r}'
        );
    });

    it('menghasilkan kapsul kontras ASS pada mode word-box', () => {
        const ass = buildAssContent(
            [
                {
                    sequence: 1,
                    start_seconds: 1.0,
                    end_seconds: 2.0,
                    text: 'Teks Pop',
                    words: [
                        { word: 'Teks', start: 1.0, end: 1.5 },
                        { word: 'Pop', start: 1.5, end: 2.0 },
                    ],
                },
            ],
            {
                ...baseStyle,
                highlightMode: 'word-box',
                highlightColor: '#FACC15',
            },
            1080,
            1920
        );

        expect(ass).toContain(
            'Dialogue: 0,0:00:01.00,0:00:01.50,Default,,0,0,0,,{\\c&H002A170F\\3c&H0015CCFA\\4c&H0015CCFA\\bord6\\fscx106\\fscy106}Teks{\\r} Pop'
        );
    });

    it('menerapkan posisi vertikal bebas (\\an5\\pos) dan animasi Pop/Bounce pada cue biasa', () => {
        const ass = buildAssContent(
            [{ sequence: 1, start_seconds: 1, end_seconds: 2, text: 'Halo' }],
            { ...baseStyle, positionY: 80, popAnimation: true },
            1080,
            1920
        );

        expect(ass).toContain(
            'Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,{\\an5\\pos(540,1536)\\fscx72\\fscy72\\t(0,90,\\fscx112\\fscy112)\\t(90,170,\\fscx100\\fscy100)}Halo'
        );

        const plain = buildAssContent(
            [{ sequence: 1, start_seconds: 1, end_seconds: 2, text: 'Halo' }],
            baseStyle,
            1080,
            1920
        );
        expect(plain).toContain('Default,,0,0,0,,Halo');
        expect(plain).not.toContain('\\pos(');
    });

    it('menerapkan pop hanya pada kata pertama karaoke dan drop shadow ASS/drawtext', () => {
        const ass = buildAssContent(
            [
                {
                    sequence: 1,
                    start_seconds: 0,
                    end_seconds: 1,
                    text: 'Ayo gas',
                    words: [
                        { word: 'Ayo', start: 0, end: 0.5 },
                        { word: 'gas', start: 0.5, end: 1 },
                    ],
                },
            ],
            { ...baseStyle, highlightMode: 'word-color', popAnimation: true, shadowDepth: 4 },
            1080,
            1920
        );

        expect(ass).toContain(',3,4,4,2,32,32,48,1');
        const dialogues = ass.split('\n').filter((l) => l.startsWith('Dialogue:'));
        expect(dialogues[0]).toContain('{\\fscx72\\fscy72');
        expect(dialogues[1]).not.toContain('\\fscx72');

        const { filterScript } = buildDrawtextFilterScript(
            sampleSegments,
            { ...baseStyle, positionY: 50, shadowDepth: 3 },
            1280,
            720
        );
        expect(filterScript).toContain('y=h*0.5000-text_h/2');
        expect(filterScript).toContain('shadowx=3:shadowy=3:shadowcolor=black@0.6');
    });
});

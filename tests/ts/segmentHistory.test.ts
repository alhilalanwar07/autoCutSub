import { describe, expect, it } from 'vitest';
import { SegmentHistory, validateSegment } from '../../resources/ts/subtitles/segmentHistory';
import type { SubtitleSegment } from '../../resources/ts/types';

function makeSeg(text: string, start = 0, end = 1): SubtitleSegment {
    return { sequence: 1, start_seconds: start, end_seconds: end, text };
}

describe('SegmentHistory & validateSegment', () => {
    it('mendukung undo dan redo dengan snapshot immutable', () => {
        const history = new SegmentHistory(30);
        const s0 = [makeSeg('Awal')];
        const s1 = [makeSeg('Edit 1')];
        const s2 = [makeSeg('Edit 2')];

        expect(history.canUndo).toBe(false);
        expect(history.canRedo).toBe(false);

        history.push(s0);
        s0[0].text = 'Mutasi eksternal';
        history.push(s1);

        expect(history.canUndo).toBe(true);
        const undo1 = history.undo(s2);
        expect(undo1?.[0].text).toBe('Edit 1');
        expect(history.canRedo).toBe(true);

        const undo2 = history.undo(undo1 ?? []);
        expect(undo2?.[0].text).toBe('Awal');
        expect(history.canUndo).toBe(false);

        const redo1 = history.redo(undo2 ?? []);
        expect(redo1?.[0].text).toBe('Edit 1');

        // Push baru setelah undo mengosongkan redo stack
        history.push(redo1 ?? []);
        expect(history.canRedo).toBe(false);
    });

    it('membatasi riwayat undo maksimal sesuai maxSteps (30)', () => {
        const history = new SegmentHistory(30);
        for (let i = 0; i < 35; i++) {
            history.push([makeSeg(`Step ${i}`)]);
        }

        let count = 0;
        let current = [makeSeg('Final')];
        let oldestText = '';
        while (history.canUndo) {
            const prev = history.undo(current);
            if (!prev) {
                break;
            }
            current = prev;
            oldestText = current[0].text;
            count += 1;
        }

        expect(count).toBe(30);
        expect(oldestText).toBe('Step 5');
    });

    it('memvalidasi error waktu, teks kosong, dan warning tumpang tindih', () => {
        expect(validateSegment(makeSeg('Ok', -1, 2))).toEqual({
            severity: 'error',
            message: 'Waktu mulai tidak boleh negatif.',
        });

        expect(validateSegment(makeSeg('Ok', 3, 3))).toEqual({
            severity: 'error',
            message: 'Waktu selesai harus lebih besar dari waktu mulai.',
        });

        expect(validateSegment(makeSeg('   ', 1, 2))).toEqual({
            severity: 'error',
            message: 'Teks subtitle tidak boleh kosong.',
        });

        expect(validateSegment(makeSeg('Pertama', 1, 3), makeSeg('Kedua', 2.5, 4))).toEqual({
            severity: 'warning',
            message: 'Waktu selesai tumpang tindih dengan segmen berikutnya.',
        });

        expect(validateSegment(makeSeg('Valid', 1, 2.5), makeSeg('Berikutnya', 2.6, 4))).toBeNull();
    });
});

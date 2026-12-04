import { describe, expect, it } from 'vitest';
import { extractAudioEnergyPeaks } from '../../resources/ts/audio/energyPeaks';

describe('extractAudioEnergyPeaks', () => {
    it('mengembalikan array kosong jika peaks null, kosong, atau duration tidak valid', () => {
        expect(extractAudioEnergyPeaks(null, 30)).toEqual([]);
        expect(extractAudioEnergyPeaks(new Float32Array(0), 30)).toEqual([]);
        expect(extractAudioEnergyPeaks(new Float32Array([0.5, 0.8]), 0)).toEqual([]);
    });

    it('mendeteksi puncak energi audio dengan jarak minimum dan urutan waktu menaik', () => {
        const peaks = new Float32Array(60).fill(0.2);
        peaks[10] = 0.92;
        peaks[11] = 0.88; // berdekatan dengan index 10 -> harus tersupresi
        peaks[32] = 0.81;
        peaks[50] = 0.96;

        const detected = extractAudioEnergyPeaks(peaks, 60, {
            maxPeaks: 5,
            minSpacingSeconds: 4,
        });

        expect(detected.length).toBe(3);
        expect(detected[0].energy).toBeCloseTo(0.92, 2);
        expect(detected[1].energy).toBeCloseTo(0.81, 2);
        expect(detected[2].energy).toBeCloseTo(0.96, 2);
        expect(detected[0].time).toBeLessThan(detected[1].time);
        expect(detected[1].time).toBeLessThan(detected[2].time);
    });

    it('membatasi jumlah puncak sesuai opsi maxPeaks dengan energi tertinggi', () => {
        const peaks = new Float32Array(100).fill(0.15);
        peaks[10] = 0.72;
        peaks[30] = 0.95;
        peaks[55] = 0.68;
        peaks[80] = 0.91;

        const topTwo = extractAudioEnergyPeaks(peaks, 100, {
            maxPeaks: 2,
            minSpacingSeconds: 5,
        });

        expect(topTwo).toHaveLength(2);
        expect(topTwo.map((p) => p.energy)).toEqual([0.95, 0.91]);
    });
});

import { extractAudioEnergyPeaks } from '../../audio/energyPeaks';
import { decodeVideoAudio } from '../../audio/silenceDetector';
import { timeToX } from '../../audio/timelineRenderer';
import { formatDisplayTime } from '../../subtitles/srtClient';
import {
    buildRazorRegions,
    collectCombinedExclusionRanges,
    computeEstimatedPacingSummary,
    computeKeepRangesFromExclusions,
    cutRangeKey,
    findLiveSkipTarget,
    remapKeyframesAfterCut,
    remapSegmentsAfterCut,
    roundTime,
    type PacingSummary,
} from '../../subtitles/textCutMapper';
import type { SubtitleSegment, TimeRange } from '../../types';
import { ffmpegService } from '../../workers/ffmpegService';
import { mergeClipperConfig } from '../../workers/renderPipeline';
import type { EditorState } from '../editorStore';

export interface TextCutSliceFields {
    excludedSegmentIndices: number[];
    razorMode: boolean;
    razorCutPoints: number[];
    excludedRazorKeys: string[];
    liveSkipEnabled: boolean;
    isApplyingTextCut: boolean;
    textCutStatus: string;
    textCutProgress: number;

    readonly razorRegions: TimeRange[];
    readonly combinedExclusionRanges: TimeRange[];
    readonly combinedKeepRanges: TimeRange[];
    readonly excludedSegmentCount: number;
    readonly excludedRazorCount: number;
    readonly hasPendingTextOrRazorCuts: boolean;
    readonly pacingSummary: PacingSummary;

    isSegmentExcluded(index: number): boolean;
    toggleSegmentExcluded(index: number): void;
    restoreAllExcludedSegments(): void;
    toggleRazorMode(): void;
    addRazorCutAt(seconds?: number): void;
    removeRazorCutPoint(pointSeconds: number): void;
    isRazorRegionExcluded(region: TimeRange): boolean;
    toggleRazorRegionExcluded(region: TimeRange): void;
    clearRazorCuts(): void;
    resetAllTextAndRazorCuts(): void;
    clearExcludedSegmentSelections(): void;
    razorPointLeftPx(time: number): number;
    exclusionBlockStyle(range: TimeRange): Record<string, string>;
    razorRegionWidthPx(range: TimeRange): number;
    checkLiveSkipDuringPlayback(videoEl: HTMLVideoElement): boolean;
    applyTextAndRazorCut(): Promise<void>;
}

/**
 * Slice state & aksi Text-Based Video Cut (ala Descript), Timeline Razor, Live Skip & Speed Pacing.
 */
export function createTextCutSlice(
    pushSegmentHistorySnapshot: (segments: SubtitleSegment[]) => void
): TextCutSliceFields & ThisType<EditorState> {
    return {
        excludedSegmentIndices: [],
        razorMode: false,
        razorCutPoints: [],
        excludedRazorKeys: [],
        liveSkipEnabled: true,
        isApplyingTextCut: false,
        textCutStatus: '',
        textCutProgress: 0,

        get razorRegions(): TimeRange[] {
            return buildRazorRegions(this.effectiveTimelineDuration, this.razorCutPoints);
        },

        get combinedExclusionRanges(): TimeRange[] {
            return collectCombinedExclusionRanges({
                totalDuration: this.effectiveTimelineDuration,
                segments: this.project.segments,
                excludedSegmentIndices: this.excludedSegmentIndices,
                razorRegions: this.razorRegions,
                excludedRazorKeys: this.excludedRazorKeys,
            });
        },

        get combinedKeepRanges(): TimeRange[] {
            return computeKeepRangesFromExclusions(
                this.effectiveTimelineDuration,
                this.combinedExclusionRanges
            );
        },

        get excludedSegmentCount(): number {
            return this.excludedSegmentIndices.length;
        },

        get excludedRazorCount(): number {
            const validKeys = new Set(this.razorRegions.map((r) => cutRangeKey(r)));
            return this.excludedRazorKeys.filter((k) => validKeys.has(k)).length;
        },

        get hasPendingTextOrRazorCuts(): boolean {
            return this.combinedExclusionRanges.length > 0;
        },

        get pacingSummary(): PacingSummary {
            return computeEstimatedPacingSummary(
                this.effectiveTimelineDuration,
                this.combinedExclusionRanges,
                this.activeClipperSpeed
            );
        },

        isSegmentExcluded(index: number): boolean {
            return this.excludedSegmentIndices.includes(index);
        },

        toggleSegmentExcluded(index: number): void {
            if (index < 0 || index >= this.project.segments.length) {
                return;
            }

            const exists = this.excludedSegmentIndices.includes(index);
            this.excludedSegmentIndices = exists
                ? this.excludedSegmentIndices.filter((i) => i !== index)
                : [...this.excludedSegmentIndices, index].sort((a, b) => a - b);

            this.scheduleWaveformRedraw();
            this.pushToast(
                'info',
                exists
                    ? `Cue #${index + 1} dipulihkan kembali ke video.`
                    : `Cue #${index + 1} ditandai dibuang dari video.`
            );
        },

        restoreAllExcludedSegments(): void {
            if (this.excludedSegmentIndices.length === 0) {
                return;
            }
            this.excludedSegmentIndices = [];
            this.scheduleWaveformRedraw();
            this.pushToast('info', 'Semua cue teks yang dibuang dipulihkan.');
        },

        toggleRazorMode(): void {
            this.razorMode = !this.razorMode;
            if (this.razorMode) {
                this.pushToast(
                    'info',
                    'Mode Razor aktif — klik pada Track A1 atau tombol "Belah" untuk memotong timeline (C).'
                );
            }
        },

        addRazorCutAt(seconds?: number): void {
            const totalDur = this.effectiveTimelineDuration;
            if (totalDur <= 0.25) {
                this.pushToast('warning', 'Muat video terlebih dahulu sebelum memotong dengan Razor.');
                return;
            }

            const candidate = roundTime(seconds ?? this.currentTime);
            if (candidate <= 0.1 || candidate >= totalDur - 0.1) {
                this.pushToast('warning', 'Titik potong Razor harus berada di antara awal dan akhir video.');
                return;
            }

            if (this.razorCutPoints.some((pt) => Math.abs(pt - candidate) < 0.1)) {
                this.pushToast('warning', 'Terlalu dekat dengan titik potong Razor yang sudah ada.');
                return;
            }

            this.razorCutPoints = [...this.razorCutPoints, candidate].sort((a, b) => a - b);
            const validKeys = new Set(
                buildRazorRegions(totalDur, this.razorCutPoints).map((reg) => cutRangeKey(reg))
            );
            this.excludedRazorKeys = this.excludedRazorKeys.filter((k) => validKeys.has(k));
            this.scheduleWaveformRedraw();
            this.pushToast('info', `Titik potong Razor ditambahkan di ${formatDisplayTime(candidate)}.`);
        },

        removeRazorCutPoint(pointSeconds: number): void {
            const nextPoints = this.razorCutPoints.filter((pt) => Math.abs(pt - pointSeconds) >= 0.05);
            if (nextPoints.length === this.razorCutPoints.length) {
                return;
            }
            this.razorCutPoints = nextPoints;
            const validKeys = new Set(
                buildRazorRegions(this.effectiveTimelineDuration, nextPoints).map((reg) => cutRangeKey(reg))
            );
            this.excludedRazorKeys = this.excludedRazorKeys.filter((k) => validKeys.has(k));
            this.scheduleWaveformRedraw();
        },

        isRazorRegionExcluded(region: TimeRange): boolean {
            return this.excludedRazorKeys.includes(cutRangeKey(region));
        },

        toggleRazorRegionExcluded(region: TimeRange): void {
            const key = cutRangeKey(region);
            const alreadyExcluded = this.excludedRazorKeys.includes(key);
            this.excludedRazorKeys = alreadyExcluded
                ? this.excludedRazorKeys.filter((k) => k !== key)
                : [...this.excludedRazorKeys, key];
            this.scheduleWaveformRedraw();
            this.pushToast(
                'info',
                alreadyExcluded
                    ? `Bagian ${formatDisplayTime(region.start)} - ${formatDisplayTime(region.end)} dipertahankan.`
                    : `Bagian ${formatDisplayTime(region.start)} - ${formatDisplayTime(region.end)} ditandai dibuang.`
            );
        },

        clearRazorCuts(): void {
            this.razorCutPoints = [];
            this.excludedRazorKeys = [];
            this.razorMode = false;
            this.scheduleWaveformRedraw();
        },

        resetAllTextAndRazorCuts(): void {
            this.excludedSegmentIndices = [];
            this.razorCutPoints = [];
            this.excludedRazorKeys = [];
            this.razorMode = false;
            this.scheduleWaveformRedraw();
        },

        clearExcludedSegmentSelections(): void {
            if (this.excludedSegmentIndices.length > 0) {
                this.excludedSegmentIndices = [];
            }
        },

        razorPointLeftPx(time: number): number {
            return Math.round(timeToX(time, this.timelineMetrics));
        },

        exclusionBlockStyle(range: TimeRange): Record<string, string> {
            const metrics = this.timelineMetrics;
            if (metrics.duration <= 0) {
                return { left: '0px', width: '0px' };
            }
            const left = timeToX(range.start, metrics);
            const right = timeToX(range.end, metrics);
            return {
                left: `${Math.round(left)}px`,
                width: `${Math.max(2, Math.round(right - left))}px`,
            };
        },

        razorRegionWidthPx(range: TimeRange): number {
            const metrics = this.timelineMetrics;
            if (metrics.duration <= 0) {
                return 0;
            }
            return Math.max(0, timeToX(range.end, metrics) - timeToX(range.start, metrics));
        },

        checkLiveSkipDuringPlayback(videoEl: HTMLVideoElement): boolean {
            if (!this.liveSkipEnabled || !this.hasPendingTextOrRazorCuts) {
                return false;
            }

            const totalDur = this.effectiveTimelineDuration;
            const target = findLiveSkipTarget(
                videoEl.currentTime || 0,
                this.combinedExclusionRanges,
                totalDur
            );
            if (target === null) {
                return false;
            }

            if (target >= totalDur - 0.05) {
                videoEl.pause();
            }
            videoEl.currentTime = target;
            this.currentTime = target;
            this.syncCompanionVideos(true);
            return true;
        },

        async applyTextAndRazorCut(): Promise<void> {
            const sourceBlob = this.cutBlob ?? this.originalFile;
            if (!sourceBlob) {
                this.pushToast('error', 'Muat video lokal terlebih dahulu.');
                return;
            }
            if (!this.hasPendingTextOrRazorCuts) {
                this.pushToast('info', 'Tandai minimal 1 segmen teks atau potongan Razor untuk diterapkan.');
                return;
            }

            const keepRanges = this.combinedKeepRanges;
            if (keepRanges.length === 0) {
                this.pushToast('error', 'Minimal satu bagian video harus dipertahankan.');
                return;
            }

            const totalDur = this.effectiveTimelineDuration;
            const keptDurationSeconds = keepRanges.reduce((acc, r) => acc + Math.max(0, r.end - r.start), 0);
            const sourceFile =
                sourceBlob instanceof File
                    ? sourceBlob
                    : new File([sourceBlob], 'active-source.mp4', { type: 'video/mp4' });

            this.isApplyingTextCut = true;
            this.textCutProgress = 5;
            this.textCutStatus = 'Memotong bagian Teks & Razor via FFmpeg.wasm...';

            try {
                const resultBlob = await ffmpegService.cutVideo(
                    sourceFile,
                    keepRanges,
                    totalDur,
                    (pct) => {
                        this.textCutProgress = pct;
                    },
                    (status) => {
                        this.textCutStatus = status;
                    }
                );

                if (this.project.segments.length > 0) {
                    pushSegmentHistorySnapshot(this.project.segments);
                    this.historyVersion += 1;
                }

                const remappedSegments = remapSegmentsAfterCut(this.project.segments, keepRanges, 1.0);
                const remappedKeyframes = remapKeyframesAfterCut(this.activeReframe.keyframes, keepRanges);

                this.project.segments = remappedSegments;
                this.selectedSegmentIndex = null;
                const currentCfg = mergeClipperConfig(this.project.clipper_config);
                this.project.clipper_config = mergeClipperConfig(currentCfg, {
                    reframe: {
                        ...currentCfg.reframe,
                        keyframes: remappedKeyframes,
                    },
                });

                if (this.cutUrl) {
                    URL.revokeObjectURL(this.cutUrl);
                }

                this.cutBlob = resultBlob;
                this.cutUrl = URL.createObjectURL(resultBlob);
                this.previewMode = 'cut';
                this.cutSkipped = false;
                this.currentTime = 0;
                this.markInSeconds = null;
                this.markOutSeconds = null;
                this.excludedSegmentIndices = [];
                this.razorCutPoints = [];
                this.excludedRazorKeys = [];
                this.razorMode = false;
                this.baseAnalysis = null;
                this.keptSilenceKeys = [];
                this.analysis = null;

                const resultFile = new File([resultBlob], 'text-cut.mp4', { type: 'video/mp4' });
                try {
                    const decoded = await decodeVideoAudio(resultFile);
                    this.audioSampleRate = decoded.sampleRate;
                    this.audioChannelData = decoded.channelData;
                    this.waveformPeaks = decoded.peaks;
                    this.audioEnergyPeaks = extractAudioEnergyPeaks(decoded.peaks, decoded.duration);
                    this.duration = decoded.duration;
                    this.project.cut_duration_seconds = Number(decoded.duration.toFixed(3));
                } catch {
                    const fallbackDur = Number(keptDurationSeconds.toFixed(3));
                    this.duration = fallbackDur;
                    this.project.cut_duration_seconds = fallbackDur;
                    this.waveformPeaks = null;
                    this.audioEnergyPeaks = [];
                }

                this.scheduleWaveformRedraw();
                await this.syncSegmentsNow();
                await this.saveProjectNow({
                    clipper_config: this.project.clipper_config,
                    cut_duration_seconds: this.project.cut_duration_seconds,
                    status: 'cut_ready',
                });

                const savedSec = Math.max(
                    0,
                    totalDur - (this.project.cut_duration_seconds ?? keptDurationSeconds)
                );
                this.pushToast(
                    'success',
                    `Potongan Teks & Razor diterapkan! Berkurang ${savedSec.toFixed(1)}s.`
                );
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof Error ? err.message : 'Gagal menerapkan potongan Teks & Razor.'
                );
            } finally {
                this.isApplyingTextCut = false;
            }
        },
    };
}

import type { ProjectApiClient } from '../../api/projectApi';
import { ApiHttpError } from '../../api/projectApi';
import { timeToX } from '../../audio/timelineRenderer';
import { remapSegmentWords } from '../../subtitles/smartRebreak';
import { formatDisplayTime } from '../../subtitles/srtClient';
import type { AudioEnergyPeak, ProjectClipDto, SubtitleSegment } from '../../types';
import { ffmpegService } from '../../workers/ffmpegService';
import type { EditorState } from '../editorStore';
import { slugifyTitle, triggerBlobDownload } from './alpineSlices';

export interface ClipSliceFields {
    markInSeconds: number | null;
    markOutSeconds: number | null;
    newClipTitle: string;
    isTrimmingClip: boolean;
    trimClipStatus: string;
    trimClipProgress: number;
    isDiscoveringClips: boolean;
    discoverMaxClips: number;
    audioEnergyPeaks: AudioEnergyPeak[];
    readonly hasValidClipRange: boolean;
    readonly clipRangeDuration: number;
    readonly clipRangeStyle: Record<string, string>;
    energyPeakLeftPx(time: number): number;
    setMarkIn(seconds?: number): void;
    setMarkOut(seconds?: number): void;
    clearClipRange(): void;
    saveCurrentRangeAsClip(): Promise<void>;
    selectClip(clip: ProjectClipDto): void;
    deleteClip(clipId: number): Promise<void>;
    fastTrimActiveRange(mode: 'download' | 'load', customTitle?: string): Promise<void>;
    loadClipIntoWorkspace(clip: ProjectClipDto): Promise<void>;
    downloadClipFast(clip: ProjectClipDto): Promise<void>;
    discoverViralClips(): Promise<void>;
}

function roundTime(seconds: number): number {
    return Math.round(Math.max(0, seconds) * 1000) / 1000;
}

/**
 * Menyaring segmen yang berada dalam rentang [start, end] dan menggesernya ke basis 0 detik.
 */
function sliceSegmentsForClipRange(
    segments: SubtitleSegment[],
    rangeStart: number,
    rangeEnd: number
): SubtitleSegment[] {
    const clipDur = Math.max(0.2, rangeEnd - rangeStart);
    const sliced: SubtitleSegment[] = [];

    for (const seg of segments) {
        const segStart = Number(seg.start_seconds) || 0;
        const segEnd = Number(seg.end_seconds) || 0;
        if (segEnd <= rangeStart + 0.05 || segStart >= rangeEnd - 0.05) {
            continue;
        }

        const clampedOldStart = Math.max(rangeStart, segStart);
        const clampedOldEnd = Math.min(rangeEnd, Math.max(clampedOldStart + 0.05, segEnd));
        const newStart = roundTime(clampedOldStart - rangeStart);
        const newEnd = roundTime(Math.min(clipDur, Math.max(newStart + 0.05, clampedOldEnd - rangeStart)));

        sliced.push({
            sequence: sliced.length + 1,
            start_seconds: newStart,
            end_seconds: newEnd,
            text: seg.text,
            words: remapSegmentWords(seg.words, segStart, segEnd, newStart, newEnd),
        });
    }

    return sliced;
}

/**
 * Slice state & aksi Multi-Clip Studio: Mark In/Out, Fast Range Trim, Clip Queue & AI Viral Finder.
 */
export function createClipSlice(
    apiClient: ProjectApiClient,
    pushSegmentHistorySnapshot: (segments: SubtitleSegment[]) => void
): ClipSliceFields & ThisType<EditorState> {
    return {
        markInSeconds: null,
        markOutSeconds: null,
        newClipTitle: '',
        isTrimmingClip: false,
        trimClipStatus: '',
        trimClipProgress: 0,
        isDiscoveringClips: false,
        discoverMaxClips: 5,
        audioEnergyPeaks: [],

        get hasValidClipRange(): boolean {
            return (
                this.markInSeconds !== null &&
                this.markOutSeconds !== null &&
                this.markOutSeconds - this.markInSeconds >= 0.5
            );
        },

        get clipRangeDuration(): number {
            if (!this.hasValidClipRange) {
                return 0;
            }
            return Math.round(((this.markOutSeconds ?? 0) - (this.markInSeconds ?? 0)) * 100) / 100;
        },

        get clipRangeStyle(): Record<string, string> {
            const metrics = this.timelineMetrics;
            if (!this.hasValidClipRange || metrics.duration <= 0) {
                return { left: '0px', width: '0px' };
            }
            const left = timeToX(this.markInSeconds ?? 0, metrics);
            const right = timeToX(this.markOutSeconds ?? 0, metrics);
            return {
                left: `${Math.round(left)}px`,
                width: `${Math.max(4, Math.round(right - left))}px`,
            };
        },

        energyPeakLeftPx(time: number): number {
            return Math.round(timeToX(time, this.timelineMetrics));
        },

        setMarkIn(seconds?: number): void {
            const t = roundTime(seconds ?? this.currentTime);
            this.markInSeconds = t;
            if (this.markOutSeconds !== null && this.markOutSeconds <= t + 0.2) {
                this.markOutSeconds = null;
            }
            this.pushToast('info', `Mark In ditetapkan di ${formatDisplayTime(t)}.`);
        },

        setMarkOut(seconds?: number): void {
            const maxDur =
                this.effectiveTimelineDuration > 0 ? this.effectiveTimelineDuration : Number.MAX_SAFE_INTEGER;
            const t = roundTime(Math.min(maxDur, seconds ?? this.currentTime));

            if (this.markInSeconds === null) {
                this.markInSeconds = 0;
            }
            if (t <= this.markInSeconds + 0.2) {
                this.pushToast('warning', 'Mark Out harus berada setelah Mark In (min +0.2 detik).');
                return;
            }
            this.markOutSeconds = t;
            this.pushToast(
                'info',
                `Mark Out di ${formatDisplayTime(t)} (durasi ${this.clipRangeDuration.toFixed(1)}s).`
            );
        },

        clearClipRange(): void {
            this.markInSeconds = null;
            this.markOutSeconds = null;
            this.activeClipId = null;
        },

        async saveCurrentRangeAsClip(): Promise<void> {
            if (!this.hasValidClipRange) {
                this.pushToast(
                    'warning',
                    'Tentukan rentang Mark In dan Mark Out (minimal 0.5s) terlebih dahulu.'
                );
                return;
            }
            const start = this.markInSeconds ?? 0;
            const end = this.markOutSeconds ?? start + 1;
            const title =
                this.newClipTitle.trim() || `Klip ${formatDisplayTime(start)} - ${formatDisplayTime(end)}`;

            try {
                const created = await apiClient.createClip({
                    title,
                    start_seconds: start,
                    end_seconds: end,
                });
                const currentClips = Array.isArray(this.project.clips) ? this.project.clips : [];
                this.project.clips = [...currentClips, created];
                this.project.clips_count = this.project.clips.length;
                this.activeClipId = created.id;
                this.newClipTitle = '';
                this.pushToast('success', `Klip "${created.title}" disimpan ke antrean.`);
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof ApiHttpError || err instanceof Error
                        ? err.message
                        : 'Gagal menyimpan klip ke antrean.'
                );
            }
        },

        selectClip(clip: ProjectClipDto): void {
            this.activeClipId = clip.id;
            this.markInSeconds = Number(clip.start_seconds);
            this.markOutSeconds = Number(clip.end_seconds);

            const videoEl = document.getElementById('editor-video-player') as HTMLVideoElement | null;
            if (videoEl) {
                videoEl.currentTime = Number(clip.start_seconds);
            }
            this.currentTime = Number(clip.start_seconds);
            this.syncCompanionVideos(true);
            this.scheduleWaveformRedraw();
        },

        async deleteClip(clipId: number): Promise<void> {
            try {
                await apiClient.deleteClip(clipId);
                const next = (this.project.clips ?? [])
                    .filter((c) => c.id !== clipId)
                    .map((c, idx) => ({ ...c, sequence: idx + 1 }));
                this.project.clips = next;
                this.project.clips_count = next.length;
                if (this.activeClipId === clipId) {
                    this.activeClipId = null;
                }
                this.pushToast('info', 'Klip dihapus dari antrean.');
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof ApiHttpError || err instanceof Error
                        ? err.message
                        : 'Gagal menghapus klip.'
                );
            }
        },

        async fastTrimActiveRange(mode: 'download' | 'load', customTitle?: string): Promise<void> {
            const sourceBlob = this.cutBlob ?? this.originalFile;
            if (!sourceBlob) {
                this.pushToast('error', 'Muat video lokal terlebih dahulu sebelum memotong rentang klip.');
                return;
            }
            if (!this.hasValidClipRange) {
                this.pushToast('warning', 'Tandai Mark In dan Mark Out minimal 0.5 detik.');
                return;
            }

            const start = this.markInSeconds ?? 0;
            const end = this.markOutSeconds ?? start;
            const labelSlug = slugifyTitle(customTitle || this.newClipTitle || this.project.title);

            this.isTrimmingClip = true;
            this.trimClipProgress = 5;
            this.trimClipStatus = 'Memotong rentang klip...';

            try {
                const trimmedBlob = await ffmpegService.fastTrimVideo(
                    sourceBlob,
                    start,
                    end,
                    (pct) => {
                        this.trimClipProgress = pct;
                    },
                    (status) => {
                        this.trimClipStatus = status;
                    }
                );

                if (mode === 'download') {
                    triggerBlobDownload(trimmedBlob, `${labelSlug}-clip.mp4`);
                    this.pushToast('success', 'Potongan klip instan mulai diunduh.');
                    return;
                }

                const shiftedSegments = sliceSegmentsForClipRange(this.project.segments, start, end);
                if (this.project.segments.length > 0) {
                    pushSegmentHistorySnapshot(this.project.segments);
                    this.historyVersion += 1;
                }

                this.project.segments = shiftedSegments;
                this.markInSeconds = null;
                this.markOutSeconds = null;

                const trimmedFile = new File([trimmedBlob], `${labelSlug}.mp4`, {
                    type: 'video/mp4',
                });
                await this.loadLocalVideo(trimmedFile);
                if (shiftedSegments.length > 0) {
                    this.scheduleSyncSegments();
                }
                this.pushToast('success', `Klip ${this.formatTime(end - start)} siap diedit di workspace.`);
            } catch (err) {
                this.pushToast('error', err instanceof Error ? err.message : 'Gagal memotong rentang klip.');
            } finally {
                this.isTrimmingClip = false;
            }
        },

        async loadClipIntoWorkspace(clip: ProjectClipDto): Promise<void> {
            this.selectClip(clip);
            await this.fastTrimActiveRange('load', clip.title);
        },

        async downloadClipFast(clip: ProjectClipDto): Promise<void> {
            this.selectClip(clip);
            await this.fastTrimActiveRange('download', clip.title);
        },

        async discoverViralClips(): Promise<void> {
            if (this.project.segments.length === 0) {
                this.pushToast(
                    'warning',
                    'Jalankan Auto Subtitle terlebih dahulu agar AI Viral Finder dapat membaca transkrip.'
                );
                return;
            }

            this.isDiscoveringClips = true;
            try {
                await this.syncSegmentsNow();
                const res = await apiClient.discoverClips({
                    max_clips: this.discoverMaxClips,
                    audio_peaks: this.audioEnergyPeaks,
                });
                this.project.clips = res.data;
                this.project.clips_count = res.data.length;
                this.pushToast(
                    'success',
                    `AI menemukan ${res.created} momen viral (${res.model || 'Groq LLM'}).`
                );
            } catch (err) {
                this.pushToast(
                    'error',
                    err instanceof ApiHttpError || err instanceof Error
                        ? err.message
                        : 'AI Viral Finder gagal dijalankan.'
                );
            } finally {
                this.isDiscoveringClips = false;
            }
        },
    };
}

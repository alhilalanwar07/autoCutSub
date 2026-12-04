import type { ProjectApiClient } from '../../api/projectApi';
import { planAudioChunks, transcribeInChunks } from '../../audio/chunkedTranscriber';
import { formatDisplayTime } from '../../subtitles/srtClient';
import type { SubtitleSegment } from '../../types';
import { ffmpegService } from '../../workers/ffmpegService';
import type { EditorState } from '../editorStore';

export type ChunkedTranscriptionOutcome = { status: 'done' } | { status: 'failed'; message: string };

export interface LongVideoSliceFields {
    memoryGuardNotice: string;
    runChunkedApiTranscription(targetBlob: Blob): Promise<ChunkedTranscriptionOutcome>;
}

/**
 * Slice Long-Video Scale Engine: transkripsi audio panjang per potongan 12 menit & notifikasi memory guard.
 */
export function createLongVideoSlice(
    apiClient: ProjectApiClient,
    pushSegmentHistorySnapshot: (segments: SubtitleSegment[]) => void
): LongVideoSliceFields & ThisType<EditorState> {
    return {
        memoryGuardNotice: '',

        async runChunkedApiTranscription(targetBlob: Blob): Promise<ChunkedTranscriptionOutcome> {
            const plans = planAudioChunks(this.effectiveTimelineDuration);
            if (plans.length === 0) {
                return {
                    status: 'failed',
                    message: 'Durasi video belum terbaca untuk transkripsi bertahap.',
                };
            }

            this.transcribeStatus = `Audio panjang (${formatDisplayTime(this.effectiveTimelineDuration)}) dipecah menjadi ${plans.length} bagian...`;
            this.transcribeProgress = 8;

            let blobs: Blob[];
            try {
                blobs = await ffmpegService.extractAudioMp3Chunks(
                    targetBlob,
                    plans,
                    (pct) => {
                        this.transcribeProgress = Math.max(8, Math.round(pct * 0.35));
                    },
                    (status) => {
                        this.transcribeStatus = status;
                    }
                );
            } catch (err) {
                return {
                    status: 'failed',
                    message:
                        err instanceof Error ? err.message : 'Gagal memecah audio menjadi beberapa bagian.',
                };
            }

            const result = await transcribeInChunks({
                chunks: plans.map((plan, idx) => ({ plan, blob: blobs[idx] })),
                language: this.project.language || '',
                transcribe: (blob, language) => apiClient.transcribeAudio(blob, language),
                onChunkStart: (index, total) => {
                    this.transcribeStatus = `Mengirim bagian ${index + 1}/${total} ke Groq Whisper API...`;
                    this.transcribeProgress = 40 + Math.round((index / total) * 55);
                },
            });

            if (!result.ok) {
                return { status: 'failed', message: result.message };
            }

            if (this.project.segments.length > 0) {
                pushSegmentHistorySnapshot(this.project.segments);
                this.historyVersion += 1;
            }

            this.project.segments = result.segments.map((seg, idx) => ({
                sequence: idx + 1,
                start_seconds: seg.start,
                end_seconds: seg.end,
                text: seg.text,
                words: Array.isArray(seg.words) && seg.words.length > 0 ? seg.words : undefined,
            }));
            this.project.transcription_source = 'groq';
            this.transcribeProgress = 100;
            await this.syncSegmentsNow();
            this.pushToast(
                'success',
                `Transkripsi bertahap berhasil (${plans.length} bagian, ${this.project.segments.length} segmen).`
            );

            return { status: 'done' };
        },
    };
}

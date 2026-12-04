import type { TranscribeApiResponse, TranscribeSegmentDto } from '../types';

export const CHUNK_UPLOAD_THRESHOLD_BYTES = 18 * 1024 * 1024;
export const DEFAULT_CHUNK_SECONDS = 720;
export const MP3_BYTES_PER_SECOND = 6000; // 48 kbps mono
export const LARGE_VIDEO_GUARD_BYTES = 350 * 1024 * 1024;

export interface AudioChunkPlan {
    index: number;
    startSeconds: number;
    durationSeconds: number;
}

export interface MemoryGuardResult {
    level: 'ok' | 'block';
    message: string;
}

export interface TranscribedChunk {
    offsetSeconds: number;
    segments: TranscribeSegmentDto[];
}

export type ChunkTranscribeFn = (
    blob: Blob,
    language: string
) => Promise<{ response: Response; payload: TranscribeApiResponse | null }>;

export type ChunkedTranscriptionResult =
    { ok: true; segments: TranscribeSegmentDto[] } | { ok: false; message: string; failedChunk: number };

function round3(value: number): number {
    return Math.round(Math.max(0, value) * 1000) / 1000;
}

/**
 * Memperkirakan ukuran MP3 16 kHz mono 48 kbps dari durasi video (detik).
 */
export function estimateMp3Bytes(durationSeconds: number): number {
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        return 0;
    }
    return Math.ceil(durationSeconds * MP3_BYTES_PER_SECOND * 1.04);
}

export function shouldChunkAudio(audioBytes: number): boolean {
    return Number.isFinite(audioBytes) && audioBytes > CHUNK_UPLOAD_THRESHOLD_BYTES;
}

/**
 * Membagi durasi total menjadi potongan berurutan (default 12 menit); sisa < 30 detik digabung ke potongan terakhir.
 */
export function planAudioChunks(
    totalSeconds: number,
    chunkSeconds: number = DEFAULT_CHUNK_SECONDS
): AudioChunkPlan[] {
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
        return [];
    }

    const size = Math.max(60, chunkSeconds);
    const plans: AudioChunkPlan[] = [];
    let cursor = 0;

    while (cursor < totalSeconds - 0.001) {
        const remaining = totalSeconds - cursor;
        const isLast = remaining <= size + 30;
        const duration = isLast ? remaining : size;
        plans.push({
            index: plans.length,
            startSeconds: round3(cursor),
            durationSeconds: round3(duration),
        });
        cursor += duration;
    }

    return plans;
}

/**
 * Menjaga browser dari OOM saat video sangat besar didekode penuh oleh Web Audio API.
 */
export function evaluateVideoMemoryGuard(sizeBytes: number): MemoryGuardResult {
    if (Number.isFinite(sizeBytes) && sizeBytes > LARGE_VIDEO_GUARD_BYTES) {
        const mb = Math.round(sizeBytes / (1024 * 1024));
        return {
            level: 'block',
            message: `Video ${mb} MB terlalu besar untuk dianalisis penuh di browser. Tandai rentang In/Out lalu gunakan Trim Cepat di tab Klip, kemudian lanjutkan dengan klip hasil potongan.`,
        };
    }
    return { level: 'ok', message: '' };
}

/**
 * Menggabungkan hasil transkripsi per potongan dengan offset waktu presisi (termasuk words[] karaoke).
 */
export function mergeChunkSegments(chunks: TranscribedChunk[]): TranscribeSegmentDto[] {
    const merged: TranscribeSegmentDto[] = [];

    for (const chunk of chunks) {
        const offset = Math.max(0, chunk.offsetSeconds);
        for (const seg of chunk.segments) {
            if (!seg.text || seg.text.trim() === '') {
                continue;
            }
            const start = round3(seg.start + offset);
            const end = round3(Math.max(start, seg.end + offset));
            merged.push({
                sequence: merged.length + 1,
                start,
                end,
                text: seg.text,
                words:
                    Array.isArray(seg.words) && seg.words.length > 0
                        ? seg.words.map((w) => ({
                              word: w.word,
                              start: round3(w.start + offset),
                              end: round3(Math.max(w.start + offset, w.end + offset)),
                          }))
                        : undefined,
            });
        }
    }

    return merged;
}

/**
 * Mengirim potongan audio secara berurutan ke /api/transcribe lalu menggabungkan seluruh segmen.
 */
export async function transcribeInChunks(params: {
    chunks: Array<{ plan: AudioChunkPlan; blob: Blob }>;
    language: string;
    transcribe: ChunkTranscribeFn;
    onChunkStart?: (index: number, total: number) => void;
}): Promise<ChunkedTranscriptionResult> {
    const total = params.chunks.length;
    const collected: TranscribedChunk[] = [];

    for (let i = 0; i < total; i++) {
        const { plan, blob } = params.chunks[i];
        params.onChunkStart?.(i, total);
        const label = `Bagian ${i + 1}/${total}`;

        let result: { response: Response; payload: TranscribeApiResponse | null };
        try {
            result = await params.transcribe(blob, params.language);
        } catch (err) {
            return {
                ok: false,
                failedChunk: i,
                message: `${label} gagal dikirim: ${err instanceof Error ? err.message : 'koneksi terputus'}.`,
            };
        }

        const { response, payload } = result;
        if (!response.ok) {
            return {
                ok: false,
                failedChunk: i,
                message: `${label} ditolak server (HTTP ${response.status})${payload?.message ? `: ${payload.message}` : '.'}`,
            };
        }

        if (!payload || payload.fallback || !Array.isArray(payload.segments)) {
            return {
                ok: false,
                failedChunk: i,
                message: `${label}: ${payload?.message || 'Groq API tidak tersedia saat ini.'}`,
            };
        }

        collected.push({ offsetSeconds: plan.startSeconds, segments: payload.segments });
    }

    return { ok: true, segments: mergeChunkSegments(collected) };
}

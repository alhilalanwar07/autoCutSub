import type { LocalWhisperModel, SubtitleSegment, WhisperProgressPayload } from '../types';
import { toCoiAssetUrl } from './coiAssetUrl';
import whisperWorkerUrl from './whisper.worker?worker&url';

export interface WhisperTranscribeCallbacks {
    onProgress?: (pct: number, file?: string) => void;
    onStatus?: (message: string) => void;
}

export interface WhisperTranscribeResult {
    segments: SubtitleSegment[];
    device: string;
    model: LocalWhisperModel;
}

export class WhisperWorkerClient {
    private worker: Worker | null = null;

    private ensureWorker(): Worker {
        if (!this.worker) {
            this.worker = new Worker(toCoiAssetUrl(whisperWorkerUrl), {
                type: 'module',
            });
        }
        return this.worker;
    }

    async transcribe(
        audio: Float32Array,
        model: LocalWhisperModel,
        language: string,
        callbacks: WhisperTranscribeCallbacks = {}
    ): Promise<WhisperTranscribeResult> {
        const worker = this.ensureWorker();
        const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        return new Promise<WhisperTranscribeResult>((resolve, reject) => {
            const cleanup = () => {
                worker.removeEventListener('message', onMessage);
                worker.removeEventListener('error', onError);
            };

            const onMessage = (event: MessageEvent) => {
                const msg = event.data as {
                    type: string;
                    requestId?: string;
                    message?: string;
                    progress?: WhisperProgressPayload;
                    segments?: SubtitleSegment[];
                    device?: string;
                    model?: LocalWhisperModel;
                };

                if (msg.type === 'PROGRESS' && msg.progress) {
                    const pct = msg.progress.progress;
                    if (typeof pct === 'number' && Number.isFinite(pct)) {
                        callbacks.onProgress?.(
                            Math.min(90, Math.max(25, Math.round(pct))),
                            msg.progress.file
                        );
                    } else if (msg.progress.file) {
                        callbacks.onProgress?.(25, msg.progress.file);
                    }
                    return;
                }

                if (msg.requestId && msg.requestId !== requestId) {
                    return;
                }

                if (msg.type === 'STATUS' && msg.message) {
                    callbacks.onStatus?.(msg.message);
                } else if (msg.type === 'RESULT') {
                    cleanup();
                    resolve({
                        segments: msg.segments ?? [],
                        device: msg.device ?? 'wasm',
                        model: msg.model ?? model,
                    });
                } else if (msg.type === 'ERROR') {
                    cleanup();
                    reject(new Error(msg.message || 'Whisper lokal gagal memproses audio.'));
                }
            };

            const onError = (err: ErrorEvent) => {
                cleanup();
                reject(new Error(err.message || 'Error pada Whisper Web Worker.'));
            };

            worker.addEventListener('message', onMessage);
            worker.addEventListener('error', onError);

            worker.postMessage(
                {
                    type: 'TRANSCRIBE',
                    requestId,
                    audio,
                    model,
                    language,
                },
                [audio.buffer]
            );
        });
    }

    terminate(): void {
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
        }
    }
}

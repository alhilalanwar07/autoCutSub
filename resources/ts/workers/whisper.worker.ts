import {
    env,
    pipeline,
    type AutomaticSpeechRecognitionOutput,
    type ProgressInfo,
} from '@huggingface/transformers';
import type { LocalWhisperModel, SubtitleSegment } from '../types';

env.allowLocalModels = false;
env.useBrowserCache = true;

interface TranscribeRequestMessage {
    type: 'TRANSCRIBE';
    requestId: string;
    audio: Float32Array;
    model: LocalWhisperModel;
    language: string;
}

type AsrInvoker = (
    audio: Float32Array,
    options?: Record<string, unknown>
) => Promise<AutomaticSpeechRecognitionOutput>;

const MODEL_MAP: Record<LocalWhisperModel, string> = {
    'whisper-small': 'onnx-community/whisper-small',
    'whisper-base': 'onnx-community/whisper-base',
};

const LANGUAGE_MAP: Record<string, string | undefined> = {
    id: 'indonesian',
    en: 'english',
    ms: 'malay',
    auto: undefined,
};

const pipelineCache = new Map<string, { transcriber: AsrInvoker; device: 'webgpu' | 'wasm' }>();

async function supportsWebGpu(): Promise<boolean> {
    try {
        const nav = navigator as unknown as {
            gpu?: { requestAdapter(): Promise<unknown | null> };
        };
        if (!nav.gpu) {
            return false;
        }
        const adapter = await nav.gpu.requestAdapter();
        return Boolean(adapter);
    } catch {
        return false;
    }
}

async function loadPipelineForModel(
    modelKey: LocalWhisperModel,
    onStatus: (message: string) => void
): Promise<{ transcriber: AsrInvoker; device: 'webgpu' | 'wasm' }> {
    const cached = pipelineCache.get(modelKey);
    if (cached) {
        return cached;
    }

    const modelId = MODEL_MAP[modelKey] ?? MODEL_MAP['whisper-small'];
    const hasWebGpu = await supportsWebGpu();

    const progressCallback = (info: ProgressInfo) => {
        self.postMessage({
            type: 'PROGRESS',
            progress: info,
        });
    };

    if (hasWebGpu) {
        try {
            onStatus(`Memuat ${modelId} (WebGPU)...`);
            const createPipeline = pipeline as unknown as (
                task: string,
                model: string,
                options: Record<string, unknown>
            ) => Promise<AsrInvoker>;

            const transcriber = await createPipeline('automatic-speech-recognition', modelId, {
                device: 'webgpu',
                dtype: {
                    encoder_model: 'fp32',
                    decoder_model_merged: 'q4',
                },
                progress_callback: progressCallback,
            });

            const entry = { transcriber, device: 'webgpu' as const };
            pipelineCache.set(modelKey, entry);
            return entry;
        } catch {
            onStatus(`WebGPU gagal untuk ${modelId}, beralih ke WASM...`);
        }
    }

    onStatus(`Memuat ${modelId} (WASM q8)...`);
    const createPipeline = pipeline as unknown as (
        task: string,
        model: string,
        options: Record<string, unknown>
    ) => Promise<AsrInvoker>;

    const transcriber = await createPipeline('automatic-speech-recognition', modelId, {
        device: 'wasm',
        dtype: 'q8',
        progress_callback: progressCallback,
    });

    const entry = { transcriber, device: 'wasm' as const };
    pipelineCache.set(modelKey, entry);
    return entry;
}

self.onmessage = async (event: MessageEvent<TranscribeRequestMessage>) => {
    const data = event.data;
    if (!data || data.type !== 'TRANSCRIBE') {
        return;
    }

    const { requestId, audio, model, language } = data;
    const durationSeconds = Math.max(0.5, audio.length / 16_000);

    try {
        const { transcriber, device } = await loadPipelineForModel(model, (message) => {
            self.postMessage({
                type: 'STATUS',
                requestId,
                message,
            });
        });

        self.postMessage({
            type: 'STATUS',
            requestId,
            message: `Menjalankan transkripsi lokal (${model} / ${device.toUpperCase()})...`,
        });

        const whisperLang = LANGUAGE_MAP[language.toLowerCase()];
        const options: Record<string, unknown> = {
            chunk_length_s: 30,
            stride_length_s: 5,
            return_timestamps: true,
            task: 'transcribe',
        };

        if (whisperLang) {
            options.language = whisperLang;
        }

        const output = await transcriber(audio, options);
        const segments: SubtitleSegment[] = [];
        let sequence = 1;

        if (Array.isArray(output.chunks) && output.chunks.length > 0) {
            for (const chunk of output.chunks) {
                const text = (chunk.text ?? '').trim();
                if (!text) {
                    continue;
                }

                const rawStart = Number(chunk.timestamp?.[0] ?? 0);
                const rawEnd =
                    chunk.timestamp?.[1] !== null && chunk.timestamp?.[1] !== undefined
                        ? Number(chunk.timestamp[1])
                        : durationSeconds;

                const start = Math.max(0, Number(rawStart.toFixed(3)));
                const end = Math.max(start + 0.1, Number(rawEnd.toFixed(3)));

                segments.push({
                    sequence,
                    start_seconds: start,
                    end_seconds: end,
                    text,
                });
                sequence += 1;
            }
        }

        const fullText = (output.text ?? '').trim();
        if (segments.length === 0 && fullText) {
            segments.push({
                sequence: 1,
                start_seconds: 0,
                end_seconds: Number(durationSeconds.toFixed(3)),
                text: fullText,
            });
        }

        self.postMessage({
            type: 'RESULT',
            requestId,
            device,
            model,
            text: fullText,
            segments,
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Transkripsi Whisper lokal gagal.';
        self.postMessage({
            type: 'ERROR',
            requestId,
            message,
        });
    }
};

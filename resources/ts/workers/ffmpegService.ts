import { FFmpeg } from '@ffmpeg/ffmpeg';
import ffmpegWorkerUrl from './ffmpegClassWorker?worker&url';
import { toCoiAssetUrl } from './coiAssetUrl';
import type {
    BurnExtraMedia,
    ClipperConfig,
    StylePreset,
    SubtitleSegment,
    TimeRange,
    VideoExportOptions,
} from '../types';
import { resolveFontFile } from '../subtitles/fontCatalog';
import { DEFAULT_VIDEO_EXPORT_OPTIONS } from './exportOptions';
import { compileClipperRenderPlan } from './renderPipeline';

export class FfmpegService {
    private ffmpeg: FFmpeg | null = null;
    private loadingPromise: Promise<{ multiThread: boolean }> | null = null;
    private isMultiThread = false;
    private preferMultiThread = false;
    private filterListCache: string[] | null = null;
    private logCollector: ((message: string) => void) | null = null;

    reset(): void {
        if (this.ffmpeg) {
            try {
                this.ffmpeg.terminate();
            } catch {
                // ignore worker termination errors
            }
            this.ffmpeg = null;
        }
        this.loadingPromise = null;
        this.isMultiThread = false;
        this.filterListCache = null;
    }

    setPreferMultiThread(enabled: boolean): void {
        if (this.preferMultiThread === enabled) {
            return;
        }
        this.preferMultiThread = enabled;
        this.reset();
    }

    async load(
        onLog?: (message: string) => void,
        onStatus?: (message: string) => void
    ): Promise<{ multiThread: boolean }> {
        if (this.ffmpeg && this.ffmpeg.loaded) {
            return { multiThread: this.isMultiThread };
        }

        if (this.loadingPromise) {
            return this.loadingPromise;
        }

        this.loadingPromise = this.initialize(onLog, onStatus);

        try {
            return await this.loadingPromise;
        } catch (error) {
            this.loadingPromise = null;
            throw error;
        }
    }

    private async loadInstanceWithTimeout(
        instance: FFmpeg,
        config: { classWorkerURL?: string; coreURL: string; wasmURL: string; workerURL?: string },
        timeoutMs: number
    ): Promise<void> {
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | null = null;

        const timeoutPromise = new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
                controller.abort();
                reject(
                    new Error(`Timeout memuat FFmpeg.wasm setelah ${Math.round(timeoutMs / 1000)} detik.`)
                );
            }, timeoutMs);
        });

        try {
            await Promise.race([instance.load(config, { signal: controller.signal }), timeoutPromise]);
        } catch (error) {
            try {
                instance.terminate();
            } catch {
                // ignore worker termination errors
            }
            throw error;
        } finally {
            if (timer !== null) {
                clearTimeout(timer);
            }
        }
    }

    private attachLogListener(instance: FFmpeg, onLog?: (message: string) => void): void {
        instance.on('log', ({ message }) => {
            if (this.logCollector) {
                this.logCollector(message);
            }
            if (onLog) {
                onLog(message);
            }
        });
    }

    private async initialize(
        onLog?: (message: string) => void,
        onStatus?: (message: string) => void
    ): Promise<{ multiThread: boolean }> {
        const canMultiThread =
            typeof window !== 'undefined' &&
            window.crossOriginIsolated === true &&
            typeof SharedArrayBuffer !== 'undefined';

        const classWorkerURL = toCoiAssetUrl(ffmpegWorkerUrl);

        if (this.preferMultiThread && canMultiThread) {
            const mtInstance = new FFmpeg();
            this.attachLogListener(mtInstance, onLog);

            try {
                onStatus?.('Memuat engine FFmpeg.wasm (Multi-Thread)...');
                await this.loadInstanceWithTimeout(
                    mtInstance,
                    {
                        classWorkerURL,
                        coreURL: toCoiAssetUrl('/vendor/ffmpeg/mt/ffmpeg-core.js'),
                        wasmURL: toCoiAssetUrl('/vendor/ffmpeg/mt/ffmpeg-core.wasm'),
                        workerURL: toCoiAssetUrl('/vendor/ffmpeg/mt/ffmpeg-core.worker.js'),
                    },
                    8_000
                );
                this.ffmpeg = mtInstance;
                this.isMultiThread = true;
                return { multiThread: true };
            } catch {
                onStatus?.('Multi-Thread gagal/timeout, beralih ke engine Stabil (Single-Thread)...');
            }
        }

        const stInstance = new FFmpeg();
        this.attachLogListener(stInstance, onLog);
        onStatus?.('Memuat engine FFmpeg.wasm (Stabil)...');

        try {
            await this.loadInstanceWithTimeout(
                stInstance,
                {
                    classWorkerURL,
                    coreURL: toCoiAssetUrl('/vendor/ffmpeg/st/ffmpeg-core.js'),
                    wasmURL: toCoiAssetUrl('/vendor/ffmpeg/st/ffmpeg-core.wasm'),
                },
                25_000
            );
        } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            throw new Error(`Gagal memuat engine FFmpeg.wasm: ${detail}`);
        }

        this.ffmpeg = stInstance;
        this.isMultiThread = false;
        return { multiThread: false };
    }

    private async getFilterLines(): Promise<string[]> {
        if (this.filterListCache !== null) {
            return this.filterListCache;
        }

        await this.load();
        const ffmpeg = this.requireInstance();

        const lines: string[] = [];
        this.logCollector = (msg) => lines.push(msg);

        try {
            await ffmpeg.exec(['-filters']);
        } catch {
            // Some builds return non-zero on query commands; log output is still collected
        } finally {
            this.logCollector = null;
        }

        this.filterListCache = lines;
        return lines;
    }

    async supportsAssFilter(): Promise<boolean> {
        const lines = await this.getFilterLines();
        return lines.some((line) => /\s+ass\s+V->V/i.test(line) || /\bass\b.*ASS/i.test(line));
    }

    async supportsLoudnormFilter(): Promise<boolean> {
        const lines = await this.getFilterLines();
        return lines.some((line) => /\s+loudnorm\s+A->A/i.test(line) || /\bloudnorm\b/i.test(line));
    }

    async supportsSidechainCompressFilter(): Promise<boolean> {
        const lines = await this.getFilterLines();
        return lines.some((line) => /\bsidechaincompress\b/i.test(line));
    }

    private async hasAudioStream(inputName: string): Promise<boolean> {
        const ffmpeg = this.requireInstance();
        const lines: string[] = [];
        this.logCollector = (msg) => lines.push(msg);

        try {
            await ffmpeg.exec(['-i', inputName]);
        } catch {
            // -i without output exits non-zero by design; logs contain stream details
        } finally {
            this.logCollector = null;
        }

        return lines.some((line) => /Stream\s+#\d+:\d+.*Audio:/i.test(line));
    }

    async cutVideo(
        videoFile: File,
        keptSegments: TimeRange[],
        originalDuration?: number,
        onProgress?: (pct: number) => void,
        onStatus?: (message: string) => void
    ): Promise<Blob> {
        if (keptSegments.length === 0) {
            throw new Error(
                'Tidak ada segmen suara untuk dipertahankan. Turunkan threshold dB atau lewati Auto Cut.'
            );
        }

        if (
            keptSegments.length === 1 &&
            originalDuration &&
            keptSegments[0].start <= 0.05 &&
            originalDuration - keptSegments[0].end <= 0.05
        ) {
            onProgress?.(100);
            return videoFile;
        }

        await this.load(undefined, onStatus);
        const ffmpeg = this.requireInstance();
        const ext = this.extractExtension(videoFile.name, 'mp4');
        const inputName = `cut_input.${ext}`;
        const outputName = 'cut_output.mp4';
        const tempFiles: string[] = [inputName, outputName];

        const progressHandler = ({ progress }: { progress: number }) => {
            onProgress?.(Math.min(99, Math.max(0, Math.round(progress * 100))));
        };
        ffmpeg.on('progress', progressHandler);

        try {
            onStatus?.('Menulis video ke memori browser...');
            const bytes = new Uint8Array(await videoFile.arrayBuffer());
            await ffmpeg.writeFile(inputName, bytes);

            onStatus?.('Memeriksa trek audio dan memotong segmen video...');
            const hasAudio = await this.hasAudioStream(inputName);

            onStatus?.('Memotong & menggabungkan video...');
            if (keptSegments.length <= 30) {
                await this.renderConcatBatch(
                    ffmpeg,
                    inputName,
                    outputName,
                    keptSegments,
                    hasAudio,
                    tempFiles
                );
            } else {
                const batchSize = 20;
                const batchOutputs: string[] = [];
                const totalBatches = Math.ceil(keptSegments.length / batchSize);

                for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
                    const slice = keptSegments.slice(batchIdx * batchSize, (batchIdx + 1) * batchSize);
                    const batchName = `cut_batch_${batchIdx}.mp4`;
                    tempFiles.push(batchName);
                    await this.renderConcatBatch(
                        ffmpeg,
                        inputName,
                        batchName,
                        slice,
                        hasAudio,
                        tempFiles,
                        `batch_${batchIdx}`
                    );
                    batchOutputs.push(batchName);
                    onProgress?.(Math.min(92, Math.round(((batchIdx + 1) / totalBatches) * 90)));
                }

                const listScript = batchOutputs.map((name) => `file '${name}'`).join('\n');
                tempFiles.push('cut_concat_list.txt');
                await ffmpeg.writeFile('cut_concat_list.txt', new TextEncoder().encode(listScript));

                const exitCode = await ffmpeg.exec([
                    '-f',
                    'concat',
                    '-safe',
                    '0',
                    '-i',
                    'cut_concat_list.txt',
                    '-c',
                    'copy',
                    '-movflags',
                    '+faststart',
                    outputName,
                ]);

                if (exitCode !== 0) {
                    throw new Error(`FFmpeg gagal menggabungkan batch video (kode ${exitCode}).`);
                }
            }

            const data = await ffmpeg.readFile(outputName);
            onProgress?.(100);
            return this.toBlob(data, 'video/mp4');
        } finally {
            ffmpeg.off('progress', progressHandler);
            await this.cleanupFiles(ffmpeg, tempFiles);
        }
    }

    private async renderConcatBatch(
        ffmpeg: FFmpeg,
        inputName: string,
        outputName: string,
        segments: TimeRange[],
        hasAudio: boolean,
        tempFiles: string[],
        prefix = 'main'
    ): Promise<void> {
        const filterLines: string[] = [];
        const concatInputs: string[] = [];

        segments.forEach((seg, idx) => {
            const start = Math.max(0, seg.start).toFixed(3);
            const end = Math.max(seg.start + 0.05, seg.end).toFixed(3);
            filterLines.push(`[0:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS[v${idx}]`);
            concatInputs.push(`[v${idx}]`);

            if (hasAudio) {
                filterLines.push(`[0:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS[a${idx}]`);
                concatInputs.push(`[a${idx}]`);
            }
        });

        const n = segments.length;
        if (hasAudio) {
            filterLines.push(`${concatInputs.join('')}concat=n=${n}:v=1:a=1[outv][outa]`);
        } else {
            filterLines.push(`${concatInputs.join('')}concat=n=${n}:v=1:a=0[outv]`);
        }

        const scriptName = `filter_${prefix}.txt`;
        tempFiles.push(scriptName);
        await ffmpeg.writeFile(scriptName, new TextEncoder().encode(filterLines.join(';\n')));

        const args = ['-i', inputName, '-filter_complex_script', scriptName, '-map', '[outv]'];

        if (hasAudio) {
            args.push('-map', '[outa]', '-c:a', 'aac', '-b:a', '128k');
        }

        args.push(
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '23',
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
            outputName
        );

        const exitCode = await ffmpeg.exec(args);
        if (exitCode !== 0) {
            throw new Error(`FFmpeg gagal memproses Auto Cut video (kode ${exitCode}).`);
        }
    }

    async extractAudioMp3(
        videoBlob: Blob,
        onProgress?: (pct: number) => void,
        onStatus?: (message: string) => void
    ): Promise<Blob> {
        await this.load(undefined, onStatus);
        const ffmpeg = this.requireInstance();
        const inputName = 'extract_input.mp4';
        const outputName = 'extract_audio.mp3';
        const tempFiles = [inputName, outputName];

        const progressHandler = ({ progress }: { progress: number }) => {
            onProgress?.(Math.min(99, Math.max(0, Math.round(progress * 100))));
        };
        ffmpeg.on('progress', progressHandler);

        try {
            onStatus?.('Menulis video ke memori browser...');
            await ffmpeg.writeFile(inputName, new Uint8Array(await videoBlob.arrayBuffer()));
            onStatus?.('Mengekstrak audio MP3 ringan (16 kHz mono)...');
            const exitCode = await ffmpeg.exec([
                '-i',
                inputName,
                '-vn',
                '-ac',
                '1',
                '-ar',
                '16000',
                '-b:a',
                '48k',
                '-f',
                'mp3',
                outputName,
            ]);

            if (exitCode !== 0) {
                throw new Error(`FFmpeg gagal mengekstrak audio MP3 dari video (kode ${exitCode}).`);
            }

            const data = await ffmpeg.readFile(outputName);
            onProgress?.(100);
            return this.toBlob(data, 'audio/mpeg');
        } finally {
            ffmpeg.off('progress', progressHandler);
            await this.cleanupFiles(ffmpeg, tempFiles);
        }
    }

    async extractAudioMp3Chunks(
        videoBlob: Blob,
        plans: Array<{ startSeconds: number; durationSeconds: number }>,
        onProgress?: (pct: number) => void,
        onStatus?: (message: string) => void
    ): Promise<Blob[]> {
        if (plans.length === 0) {
            return [];
        }

        await this.load(undefined, onStatus);
        const ffmpeg = this.requireInstance();
        const ext = videoBlob instanceof File ? this.extractExtension(videoBlob.name, 'mp4') : 'mp4';
        const inputName = `chunk_input.${ext}`;
        const tempFiles: string[] = [inputName];
        const outputs: Blob[] = [];

        try {
            onStatus?.('Menulis video ke memori browser untuk pemecahan audio...');
            await ffmpeg.writeFile(inputName, new Uint8Array(await videoBlob.arrayBuffer()));

            for (let i = 0; i < plans.length; i++) {
                const plan = plans[i];
                const outputName = `chunk_audio_${i}.mp3`;
                tempFiles.push(outputName);
                onStatus?.(`Mengekstrak audio bagian ${i + 1}/${plans.length}...`);

                const exitCode = await ffmpeg.exec([
                    '-ss',
                    plan.startSeconds.toFixed(3),
                    '-i',
                    inputName,
                    '-t',
                    plan.durationSeconds.toFixed(3),
                    '-vn',
                    '-ac',
                    '1',
                    '-ar',
                    '16000',
                    '-b:a',
                    '48k',
                    '-f',
                    'mp3',
                    outputName,
                ]);
                if (exitCode !== 0) {
                    throw new Error(`FFmpeg gagal mengekstrak audio bagian ${i + 1} (kode ${exitCode}).`);
                }

                const data = await ffmpeg.readFile(outputName);
                outputs.push(this.toBlob(data, 'audio/mpeg'));
                await ffmpeg.deleteFile(outputName).catch(() => undefined);
                onProgress?.(Math.round(((i + 1) / plans.length) * 100));
            }

            return outputs;
        } finally {
            await this.cleanupFiles(ffmpeg, tempFiles);
        }
    }

    async burnSubtitles(
        videoBlob: Blob,
        segments: SubtitleSegment[],
        style: StylePreset,
        dimensions: { width: number; height: number; durationSeconds?: number },
        onProgress?: (pct: number) => void,
        onStatus?: (message: string) => void,
        exportOptions?: Partial<VideoExportOptions>,
        clipperConfig?: Partial<ClipperConfig> | null,
        secondaryVideoBlob?: Blob | null,
        secondaryDimensions?: { width: number; height: number } | null,
        extraMedia?: BurnExtraMedia | null
    ): Promise<Blob> {
        const nonEmptySegments = segments.filter((s) => s.text.trim() !== '');
        if (nonEmptySegments.length === 0) {
            throw new Error('Tambahkan minimal 1 segmen subtitle sebelum burn-in MP4.');
        }

        const resolvedOptions: VideoExportOptions = {
            ...DEFAULT_VIDEO_EXPORT_OPTIONS,
            ...exportOptions,
        };

        await this.load(undefined, onStatus);
        const ffmpeg = this.requireInstance();
        const inputName = 'burn_input.mp4';
        const outputName = 'burn_output.mp4';
        const tempFiles: string[] = [inputName, outputName, '/fonts/font.ttf'];

        const progressHandler = ({ progress }: { progress: number }) => {
            onProgress?.(Math.min(99, Math.max(0, Math.round(progress * 100))));
        };
        ffmpeg.on('progress', progressHandler);

        try {
            onStatus?.('Menyiapkan font dan menulis video ke memori browser...');
            await ffmpeg.createDir('/fonts').catch(() => undefined);

            const customFontBlob = extraMedia?.customFontBlob ?? null;
            const fontFile = resolveFontFile(style.fontFamily, style.bold);
            let fontBytes: Uint8Array;

            if (fontFile === null && customFontBlob) {
                fontBytes = new Uint8Array(await customFontBlob.arrayBuffer());
            } else {
                const effectiveFile =
                    fontFile ?? resolveFontFile('Poppins', style.bold) ?? 'Poppins-Regular.ttf';
                if (fontFile === null) {
                    onStatus?.('Font kustom belum diunggah ulang, memakai Poppins sebagai cadangan...');
                }
                const fontResponse = await fetch(`/fonts/${effectiveFile}`);
                if (!fontResponse.ok) {
                    throw new Error(`Gagal memuat font lokal /fonts/${effectiveFile}`);
                }
                fontBytes = new Uint8Array(await fontResponse.arrayBuffer());
            }

            await ffmpeg.writeFile('/fonts/font.ttf', fontBytes);
            await ffmpeg.writeFile(inputName, new Uint8Array(await videoBlob.arrayBuffer()));

            const resolvedSecondaryBlob = extraMedia?.secondaryVideoBlob ?? secondaryVideoBlob ?? null;
            const resolvedSecondaryDim = extraMedia?.secondaryDimensions ?? secondaryDimensions ?? null;
            const hookPng = extraMedia?.hookOverlayPng ?? null;
            const watermarkPng = extraMedia?.watermarkOverlayPng ?? null;
            const bgmBlob = extraMedia?.bgmAudioBlob ?? null;

            const hasAudio = await this.hasAudioStream(inputName);
            const useAss = await this.supportsAssFilter();
            const canLoudnorm =
                hasAudio && resolvedOptions.normalizeAudio ? await this.supportsLoudnormFilter() : false;
            const canSidechain =
                hasAudio && bgmBlob && clipperConfig?.audioMix?.bgmDucking !== false
                    ? await this.supportsSidechainCompressFilter()
                    : false;

            if (hasAudio && resolvedOptions.normalizeAudio && !canLoudnorm) {
                onStatus?.(
                    'Filter loudnorm tidak tersedia pada build FFmpeg ini, audio disalin tanpa normalisasi...'
                );
            }

            if (hasAudio && bgmBlob && clipperConfig?.audioMix?.bgmDucking !== false && !canSidechain) {
                onStatus?.('Filter sidechaincompress tidak tersedia, BGM dicampur seimbang (amix)...');
            }

            const renderPlan = compileClipperRenderPlan({
                sourceWidth: dimensions.width,
                sourceHeight: dimensions.height,
                durationSeconds: dimensions.durationSeconds ?? 0,
                hasAudio,
                supportsAss: useAss,
                supportsLoudnorm: canLoudnorm,
                segments: nonEmptySegments,
                style,
                exportOptions: resolvedOptions,
                clipperConfig,
                secondaryVideo: resolvedSecondaryDim,
                hasHookOverlay: Boolean(hookPng),
                hasWatermarkOverlay: Boolean(watermarkPng),
                hasBgmAudio: Boolean(bgmBlob),
                supportsSidechainCompress: canSidechain,
            });

            const inputArgs = ['-i', inputName];
            if (renderPlan.usesSecondaryVideo) {
                if (!resolvedSecondaryBlob) {
                    throw new Error(
                        'Pilih video lokal kedua (Gameplay / B-Roll) terlebih dahulu untuk mode Dual-Video.'
                    );
                }
                const secExt =
                    resolvedSecondaryBlob instanceof File
                        ? this.extractExtension(resolvedSecondaryBlob.name, 'mp4')
                        : 'mp4';
                const secondaryInputName = `burn_secondary.${secExt}`;
                tempFiles.push(secondaryInputName);
                onStatus?.('Menulis video lokal kedua (Dual-Video) ke memori browser...');
                await ffmpeg.writeFile(
                    secondaryInputName,
                    new Uint8Array(await resolvedSecondaryBlob.arrayBuffer())
                );
                inputArgs.push('-stream_loop', '-1', '-i', secondaryInputName);
            }

            if (renderPlan.usesHookOverlay && hookPng) {
                const hookName = 'overlay_hook.png';
                tempFiles.push(hookName);
                await ffmpeg.writeFile(hookName, hookPng);
                inputArgs.push('-i', hookName);
            }

            if (renderPlan.usesWatermarkOverlay && watermarkPng) {
                const wmName = 'overlay_watermark.png';
                tempFiles.push(wmName);
                await ffmpeg.writeFile(wmName, watermarkPng);
                inputArgs.push('-i', wmName);
            }

            if (renderPlan.usesBgmAudio && bgmBlob) {
                const bgmExt = bgmBlob instanceof File ? this.extractExtension(bgmBlob.name, 'mp3') : 'mp3';
                const bgmInputName = `burn_bgm.${bgmExt}`;
                tempFiles.push(bgmInputName);
                onStatus?.('Menulis audio BGM ke memori browser...');
                await ffmpeg.writeFile(bgmInputName, new Uint8Array(await bgmBlob.arrayBuffer()));
                inputArgs.push('-stream_loop', '-1', '-i', bgmInputName);
            }

            onStatus?.(
                `Merender burn-in subtitle MP4 (${renderPlan.profile.width}×${renderPlan.profile.height}, CRF ${renderPlan.profile.crf})...`
            );

            if (renderPlan.assContent !== null) {
                tempFiles.push('subs.ass');
                await ffmpeg.writeFile('subs.ass', new TextEncoder().encode(renderPlan.assContent));
            } else {
                for (const tf of renderPlan.textFiles) {
                    tempFiles.push(tf.filename);
                    await ffmpeg.writeFile(tf.filename, new TextEncoder().encode(tf.content));
                }
            }

            tempFiles.push('filter_export.txt');
            await ffmpeg.writeFile('filter_export.txt', new TextEncoder().encode(renderPlan.filterComplex));

            const args = [
                ...inputArgs,
                '-filter_complex_script',
                'filter_export.txt',
                '-map',
                '[outv]',
                ...renderPlan.audioArgs,
                '-c:v',
                'libx264',
                '-preset',
                renderPlan.profile.preset,
                '-crf',
                String(renderPlan.profile.crf),
                '-pix_fmt',
                'yuv420p',
                '-movflags',
                '+faststart',
                outputName,
            ];

            const exitCode = await ffmpeg.exec(args);
            if (exitCode !== 0) {
                throw new Error(`FFmpeg gagal melakukan burn-in subtitle MP4 (kode ${exitCode}).`);
            }

            const data = await ffmpeg.readFile(outputName);
            onProgress?.(100);
            return this.toBlob(data, 'video/mp4');
        } finally {
            ffmpeg.off('progress', progressHandler);
            await this.cleanupFiles(ffmpeg, tempFiles);
        }
    }

    async fastTrimVideo(
        videoBlob: Blob,
        startSeconds: number,
        endSeconds: number,
        onProgress?: (pct: number) => void,
        onStatus?: (message: string) => void
    ): Promise<Blob> {
        const start = Math.max(0, startSeconds);
        const end = Math.max(start, endSeconds);
        const duration = end - start;
        if (duration <= 0.2) {
            throw new Error('Rentang potong klip harus minimal 0.2 detik.');
        }

        await this.load(undefined, onStatus);
        const ffmpeg = this.requireInstance();
        const ext = videoBlob instanceof File ? this.extractExtension(videoBlob.name, 'mp4') : 'mp4';
        const inputName = `trim_input.${ext}`;
        const outputName = 'trim_output.mp4';
        const tempFiles = [inputName, outputName];

        const progressHandler = ({ progress }: { progress: number }) => {
            onProgress?.(Math.min(99, Math.max(0, Math.round(progress * 100))));
        };
        ffmpeg.on('progress', progressHandler);

        try {
            onStatus?.('Menulis sumber video ke memori untuk pemotongan cepat...');
            await ffmpeg.writeFile(inputName, new Uint8Array(await videoBlob.arrayBuffer()));

            const startStr = start.toFixed(3);
            const durStr = duration.toFixed(3);

            onStatus?.('Memotong rentang klip secara instan (-c copy)...');
            let exitCode = await ffmpeg.exec([
                '-ss',
                startStr,
                '-i',
                inputName,
                '-t',
                durStr,
                '-c',
                'copy',
                '-avoid_negative_ts',
                'make_zero',
                '-movflags',
                '+faststart',
                outputName,
            ]);

            let data =
                exitCode === 0
                    ? await ffmpeg.readFile(outputName).catch(() => new Uint8Array(0))
                    : new Uint8Array(0);
            const byteLen = typeof data === 'string' ? data.length : data.byteLength;

            if (exitCode !== 0 || byteLen < 1024) {
                onStatus?.('Keyframes tidak sejajar, merender ulang rentang klip secara cepat...');
                await ffmpeg.deleteFile(outputName).catch(() => undefined);
                const hasAudio = await this.hasAudioStream(inputName);
                const fallbackArgs = [
                    '-ss',
                    startStr,
                    '-i',
                    inputName,
                    '-t',
                    durStr,
                    '-c:v',
                    'libx264',
                    '-preset',
                    'ultrafast',
                    '-crf',
                    '22',
                    '-pix_fmt',
                    'yuv420p',
                ];
                if (hasAudio) {
                    fallbackArgs.push('-c:a', 'aac', '-b:a', '128k');
                }
                fallbackArgs.push('-movflags', '+faststart', outputName);

                exitCode = await ffmpeg.exec(fallbackArgs);
                if (exitCode !== 0) {
                    throw new Error(`FFmpeg gagal memotong rentang klip (kode ${exitCode}).`);
                }
                data = await ffmpeg.readFile(outputName);
            }

            onProgress?.(100);
            return this.toBlob(data, 'video/mp4');
        } finally {
            ffmpeg.off('progress', progressHandler);
            await this.cleanupFiles(ffmpeg, tempFiles);
        }
    }

    private requireInstance(): FFmpeg {
        if (!this.ffmpeg) {
            throw new Error('FFmpeg.wasm belum dimuat.');
        }
        return this.ffmpeg;
    }

    private toBlob(data: Uint8Array | string, mimeType: string): Blob {
        if (typeof data === 'string') {
            return new Blob([data], { type: mimeType });
        }

        const copy = new Uint8Array(data.byteLength);
        copy.set(data);
        return new Blob([copy.buffer], { type: mimeType });
    }

    private extractExtension(filename: string, fallback: string): string {
        const match = /\.([a-zA-Z0-9]{2,5})$/.exec(filename);
        return match ? match[1].toLowerCase() : fallback;
    }

    private async cleanupFiles(ffmpeg: FFmpeg, files: string[]): Promise<void> {
        for (const file of files) {
            await ffmpeg.deleteFile(file).catch(() => undefined);
        }
    }
}

export const ffmpegService = new FfmpegService();

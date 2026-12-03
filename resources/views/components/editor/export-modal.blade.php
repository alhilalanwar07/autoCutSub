<div
    x-show="showExportModal"
    x-cloak
    role="dialog"
    aria-modal="true"
    aria-labelledby="export-modal-title"
    class="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
>
    <div
        x-show="showExportModal"
        x-transition.opacity
        @click="closeExportModal()"
        class="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
    ></div>

    <div
        x-show="showExportModal"
        x-transition
        class="pb-safe relative z-10 w-full rounded-t-2xl border border-slate-800 bg-[#0D1424] p-5 text-slate-100 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6"
    >
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
                <h2 id="export-modal-title" class="text-base font-semibold text-white">Ekspor Proyek</h2>
                <p class="mt-0.5 text-xs text-slate-300" x-text="project.title"></p>
            </div>
            <button
                type="button"
                @click="closeExportModal()"
                aria-label="Tutup dialog ekspor"
                class="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
                <span aria-hidden="true">&times;</span>
            </button>
        </div>

        <div class="mt-4 space-y-4 text-xs">
            <!-- Ringkasan Output -->
            <div class="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <div>
                    <span class="block text-[10px] uppercase tracking-wider text-slate-400">Sumber Video</span>
                    <span class="mt-0.5 block font-semibold text-white" x-text="cutBlob ? 'Hasil Auto Cut' : (hasActiveVideo ? 'Video Asli' : 'Belum dipilih')"></span>
                </div>
                <div>
                    <span class="block text-[10px] uppercase tracking-wider text-slate-400">Resolusi &amp; Subtitle</span>
                    <span class="mt-0.5 block font-semibold text-white" x-text="videoWidth + '×' + videoHeight + ' • ' + project.segments.length + ' segmen'"></span>
                </div>
            </div>

            <div
                x-show="invalidSegmentCount > 0"
                x-cloak
                role="alert"
                class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
                Peringatan: Terdapat <span class="font-bold" x-text="invalidSegmentCount"></span> segmen subtitle bermasalah.
            </div>

            <!-- Pilihan Engine FFmpeg -->
            <div
                x-show="crossOriginIsolated"
                class="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
            >
                <div>
                    <label for="editor-ffmpeg-mt-toggle" class="block cursor-pointer font-semibold text-slate-200">
                        Engine FFmpeg Multi-Thread (Eksperimental)
                    </label>
                    <span class="block text-[11px] text-slate-400">
                        Default memakai Single-Thread stabil untuk kompatibilitas semua browser.
                    </span>
                </div>
                <input
                    id="editor-ffmpeg-mt-toggle"
                    name="use_multi_thread_ffmpeg"
                    type="checkbox"
                    x-model="useMultiThreadFfmpeg"
                    @change="toggleFfmpegMode()"
                    class="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                >
            </div>

            <!-- Progress Render -->
            <div x-show="isBurning" x-cloak class="space-y-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3">
                <div class="flex justify-between text-xs text-indigo-200">
                    <span x-text="burnStatus || 'Merender video burn-in subtitle (FFmpeg.wasm)...'"></span>
                    <span class="font-mono font-semibold" x-text="burnProgress + '%'"></span>
                </div>
                <div
                    role="progressbar"
                    aria-label="Progres render video subtitle"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    :aria-valuenow="burnProgress"
                    class="h-2 w-full overflow-hidden rounded-full bg-slate-800"
                >
                    <div class="h-full bg-indigo-500 transition-all" :style="'width:' + burnProgress + '%'"></div>
                </div>
            </div>

            <!-- Tombol Aksi Ekspor -->
            <div class="grid gap-2.5 sm:grid-cols-2">
                <button
                    type="button"
                    @click="exportSrt()"
                    class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                    Unduh Subtitle (.SRT)
                </button>

                <button
                    type="button"
                    @click="burnInMp4()"
                    :disabled="isBurning || !hasActiveVideo || project.segments.length === 0"
                    class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <span x-show="!isBurning">Render Burn-in MP4</span>
                    <span x-show="isBurning" x-text="'Merender ' + burnProgress + '%'"></span>
                </button>
            </div>
        </div>
    </div>
</div>

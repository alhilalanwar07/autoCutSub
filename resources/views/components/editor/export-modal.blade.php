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
        class="pb-safe relative z-10 max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-800 bg-[#0D1424] p-5 text-slate-100 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6"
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
            <div class="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <div class="grid grid-cols-2 gap-2.5">
                    <div>
                        <span class="block text-[10px] uppercase tracking-wider text-slate-400">Sumber Video</span>
                        <span class="mt-0.5 block font-semibold text-white" x-text="cutBlob ? 'Hasil Auto Cut' : (hasActiveVideo ? 'Video Asli' : 'Belum dipilih')"></span>
                    </div>
                    <div>
                        <span class="block text-[10px] uppercase tracking-wider text-slate-400">Output Video &amp; Subtitle</span>
                        <span class="mt-0.5 block font-semibold text-white" x-text="exportOutputLabel + ' • ' + project.segments.length + ' cue'"></span>
                    </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[11px]">
                    <span class="text-slate-300">
                        Kecepatan: <strong class="font-mono text-indigo-300" x-text="activeClipperSpeed + 'x'"></strong>
                        &bull; Estimasi: <strong class="font-mono text-white" x-text="formatTime(pacingSummary.finalDurationSeconds)"></strong>
                    </span>
                    <span
                        x-show="pacingSummary.shortsBadge !== 'empty'"
                        :class="pacingSummary.shortsBadge === 'shorts' ? 'bg-emerald-500/20 text-emerald-300' : (pacingSummary.shortsBadge === 'reels' ? 'bg-amber-500/20 text-amber-200' : 'bg-slate-800 text-slate-300')"
                        class="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                        x-text="pacingSummary.shortsLabel"
                    ></span>
                </div>

                <p
                    x-show="hasPendingTextOrRazorCuts"
                    x-cloak
                    class="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200"
                >
                    Bagian teks yang dicoret &amp; potongan Razor (<span class="font-mono font-semibold" x-text="'-' + pacingSummary.removedDurationSeconds.toFixed(1) + 's'"></span>) akan otomatis dipotong saat Render Burn-in MP4.
                </p>

                <div
                    x-show="activeBranding.hookEnabled || hasActiveWatermark || activeBranding.progressBarEnabled || activeBranding.punchInEnabled || Boolean(bgmFile)"
                    x-cloak
                    class="flex flex-wrap gap-1 border-t border-slate-800/80 pt-2 text-[10px]"
                >
                    <span
                        x-show="activeBranding.hookEnabled && activeBranding.hookText.trim() !== ''"
                        class="rounded bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-200"
                    >
                        Hook Banner
                    </span>
                    <span
                        x-show="hasActiveWatermark"
                        class="rounded bg-indigo-500/20 px-1.5 py-0.5 font-semibold text-indigo-200"
                    >
                        Watermark
                    </span>
                    <span
                        x-show="activeBranding.progressBarEnabled"
                        class="rounded bg-violet-500/20 px-1.5 py-0.5 font-semibold text-violet-200"
                    >
                        Progress Bar
                    </span>
                    <span
                        x-show="activeBranding.punchInEnabled"
                        class="rounded bg-cyan-500/20 px-1.5 py-0.5 font-semibold text-cyan-200"
                        x-text="'Punch-In ' + activeBranding.punchInScale.toFixed(2) + 'x'"
                    ></span>
                    <span
                        x-show="Boolean(bgmFile)"
                        class="rounded bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-200"
                        x-text="activeAudioMix.bgmDucking ? 'BGM + Ducking' : 'BGM Mix'"
                    ></span>
                </div>
            </div>

            <!-- Pengaturan Reframe, Kualitas & Normalisasi Audio -->
            <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <div class="grid gap-3 sm:grid-cols-2">
                    <div>
                        <label for="export-aspect-ratio" class="block text-[11px] font-semibold text-slate-300">
                            Rasio Layar (Auto-Reframe)
                        </label>
                        <select
                            id="export-aspect-ratio"
                            name="export_aspect_ratio"
                            :value="activeReframeMode"
                            @change="setReframeMode($event.target.value)"
                            class="mt-1 block min-h-[36px] w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            <option value="original">Rasio Asli Video</option>
                            <option value="9:16-crop">9:16 Vertical (Custom Crop)</option>
                            <option value="9:16-blur">9:16 Vertical (Latar Blur Fit)</option>
                            <option value="1:1-crop">1:1 Square (Sosial Feed)</option>
                            <option value="dual-speaker">9:16 Split-Screen (2-Speaker)</option>
                            <option value="dual-video">9:16 Split-Screen (Dual Video)</option>
                        </select>
                    </div>

                    <div>
                        <label for="export-quality-preset" class="block text-[11px] font-semibold text-slate-300">
                            Preset Kualitas MP4
                        </label>
                        <select
                            id="export-quality-preset"
                            name="export_quality"
                            x-model="exportQuality"
                            class="mt-1 block min-h-[36px] w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            <option value="fast">Cepat (720p • CRF 25)</option>
                            <option value="standard">Standar (Seimbang • CRF 22)</option>
                            <option value="high">Tinggi (1080p • CRF 18)</option>
                        </select>
                    </div>
                </div>

                <div class="flex items-center justify-between gap-3 border-t border-slate-800/80 pt-2.5">
                    <div>
                        <label for="export-normalize-audio" class="block cursor-pointer font-semibold text-slate-200">
                            Normalisasi Audio (-14 LUFS)
                        </label>
                        <span class="block text-[11px] text-slate-400">
                            Menstabilkan volume vokal agar siap unggah YouTube, Reels &amp; TikTok.
                        </span>
                    </div>
                    <input
                        id="export-normalize-audio"
                        name="export_normalize_audio"
                        type="checkbox"
                        x-model="exportNormalizeAudio"
                        class="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                    >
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

            <!-- Unduh Subtitle & Transkrip -->
            <div class="space-y-1.5">
                <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Unduh Berkas Subtitle &amp; Transkrip
                </span>
                <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <button
                        type="button"
                        @click="exportSrt()"
                        class="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                    >
                        .SRT
                    </button>
                    <button
                        type="button"
                        @click="exportVtt()"
                        class="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                    >
                        .VTT
                    </button>
                    <button
                        type="button"
                        @click="exportAss()"
                        class="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                        title="Format gaya penuh + animasi Karaoke untuk Premiere/OBS/Aegisub"
                    >
                        .ASS
                    </button>
                    <button
                        type="button"
                        @click="exportTxt()"
                        class="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                        title="Transkrip teks polos tanpa timestamp"
                    >
                        .TXT
                    </button>
                </div>
            </div>

            <!-- Tombol Aksi Ekspor Video -->
            <div class="grid gap-2.5 sm:grid-cols-2">
                <button
                    type="button"
                    @click="downloadCutVideo()"
                    :disabled="!cutBlob"
                    class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <span>Unduh Auto Cut</span>
                    <span class="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px]">Instan</span>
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

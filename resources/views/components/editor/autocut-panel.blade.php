<section id="editor-autocut-panel" class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
            <span class="text-xs font-semibold uppercase tracking-wider text-emerald-400">Langkah 1</span>
            <h3 class="text-base font-semibold text-white">Auto Cut No Voice (100% Client-Side)</h3>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-xs">
            <span
                class="rounded bg-slate-800 px-2.5 py-1 text-slate-200"
                x-text="'Asli: ' + formatTime(duration || project.source_duration_seconds || 0)"
            ></span>
            <span
                class="rounded bg-emerald-500/15 px-2.5 py-1 text-emerald-300"
                x-text="'Cut: ' + formatTime(analysis ? analysis.keptDuration : (project.cut_duration_seconds || 0))"
            ></span>
            <span
                class="rounded bg-indigo-500/15 px-2.5 py-1 text-indigo-300"
                x-text="'Hemat: ' + (analysis ? analysis.savedPercent : 0) + '%'"
            ></span>
        </div>
    </div>

    <!-- Waveform Canvas + Skeleton Loader -->
    <div class="space-y-1.5">
        <div class="flex items-center justify-between text-xs text-slate-300">
            <span>Waveform Audio (Hijau = Suara, Merah = Hening akan dipotong)</span>
            <span x-show="isAnalyzingAudio" class="font-medium text-indigo-300">Menganalisis audio...</span>
        </div>

        <div class="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            <canvas
                id="editor-waveform-canvas"
                @click="seekFromWaveform($event)"
                aria-label="Grafik waveform audio interaktif"
                class="block h-24 w-full cursor-pointer"
            ></canvas>

            <div
                x-show="isAnalyzingAudio"
                x-cloak
                aria-busy="true"
                class="absolute inset-0 flex items-center justify-center gap-2 bg-slate-950/85 backdrop-blur-[1px]"
            >
                <div class="flex items-end gap-1" aria-hidden="true">
                    <span class="h-4 w-1.5 animate-pulse rounded-full bg-indigo-500/70"></span>
                    <span class="h-8 w-1.5 animate-pulse rounded-full bg-emerald-400/70"></span>
                    <span class="h-6 w-1.5 animate-pulse rounded-full bg-indigo-400/70"></span>
                    <span class="h-10 w-1.5 animate-pulse rounded-full bg-emerald-500/70"></span>
                    <span class="h-5 w-1.5 animate-pulse rounded-full bg-indigo-500/70"></span>
                </div>
                <span class="text-xs font-medium text-slate-200">Mendekode audio Web Audio API...</span>
            </div>
        </div>
    </div>

    <!-- Parameter Sliders -->
    <div class="grid gap-4 sm:grid-cols-3">
        <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div class="flex justify-between gap-2 text-xs">
                <label for="cut-threshold-db" class="font-medium text-slate-200">Threshold Volume</label>
                <span class="font-mono text-emerald-300" x-text="project.cut_settings.thresholdDb + ' dB'"></span>
            </div>
            <input
                id="cut-threshold-db"
                name="threshold_db"
                type="range"
                min="-60"
                max="-10"
                step="1"
                x-model.number="project.cut_settings.thresholdDb"
                @input="reanalyzeSilence()"
                class="mt-2.5 w-full accent-emerald-500"
            >
        </div>

        <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div class="flex justify-between gap-2 text-xs">
                <label for="cut-min-silence-ms" class="font-medium text-slate-200">Durasi Hening Min</label>
                <span class="font-mono text-emerald-300" x-text="project.cut_settings.minSilenceMs + ' ms'"></span>
            </div>
            <input
                id="cut-min-silence-ms"
                name="min_silence_ms"
                type="range"
                min="150"
                max="2000"
                step="50"
                x-model.number="project.cut_settings.minSilenceMs"
                @input="reanalyzeSilence()"
                class="mt-2.5 w-full accent-emerald-500"
            >
        </div>

        <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div class="flex justify-between gap-2 text-xs">
                <label for="cut-padding-ms" class="font-medium text-slate-200">Padding Ujung Kata</label>
                <span class="font-mono text-emerald-300" x-text="project.cut_settings.paddingMs + ' ms'"></span>
            </div>
            <input
                id="cut-padding-ms"
                name="padding_ms"
                type="range"
                min="0"
                max="500"
                step="20"
                x-model.number="project.cut_settings.paddingMs"
                @input="reanalyzeSilence()"
                class="mt-2.5 w-full accent-emerald-500"
            >
        </div>
    </div>

    <div x-show="isCutting" x-cloak class="space-y-1.5">
        <div class="flex justify-between text-xs text-emerald-300">
            <span x-text="cutStatus || 'Memotong &amp; menggabungkan segmen video via FFmpeg.wasm...'"></span>
            <span x-text="cutProgress + '%'"></span>
        </div>
        <div
            role="progressbar"
            aria-label="Progres Auto Cut"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="cutProgress"
            class="h-2 w-full overflow-hidden rounded-full bg-slate-800"
        >
            <div class="h-full bg-emerald-500 transition-all" :style="'width:' + cutProgress + '%'"></div>
        </div>
    </div>

    <div class="flex flex-wrap items-center gap-2.5">
        <button
            type="button"
            @click="runAutoCut()"
            :disabled="isCutting || !hasActiveVideo"
            class="inline-flex min-h-[44px] items-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[38px]"
        >
            <span x-show="!isCutting">Jalankan Auto Cut No Voice</span>
            <span x-show="isCutting" x-text="'Memotong ' + cutProgress + '%'"></span>
        </button>

        <button
            type="button"
            @click="skipAutoCut()"
            :disabled="isCutting || !hasActiveVideo"
            class="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[38px]"
        >
            Lewati Cut (Pakai Video Asli)
        </button>

        <span
            class="text-xs text-slate-300"
            x-show="analysis"
            x-text="analysis ? (analysis.speechSegments.length + ' klip suara dipertahankan') : ''"
        ></span>
    </div>
</section>

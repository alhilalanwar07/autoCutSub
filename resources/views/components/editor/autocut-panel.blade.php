<section id="editor-autocut-panel" class="space-y-4 p-3.5 sm:p-4">
    <div class="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
        <div>
            <span class="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">Langkah 1</span>
            <h3 class="text-sm font-semibold text-white">Auto Cut No Voice</h3>
        </div>
        <span
            x-show="analysis"
            class="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300"
            x-text="analysis ? (analysis.speechSegments.length + ' klip') : ''"
        ></span>
    </div>

    <!-- Preset Cepat Auto Cut -->
    <div class="space-y-1.5">
        <span class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">Preset Sensitivitas</span>
        <div class="grid grid-cols-3 gap-1.5">
            <template x-for="preset in autoCutPresets" :key="preset.id">
                <button
                    type="button"
                    @click="applyAutoCutPreset(preset)"
                    :title="preset.description"
                    :class="project.cut_settings.thresholdDb === preset.settings.thresholdDb && project.cut_settings.minSilenceMs === preset.settings.minSilenceMs ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200' : 'border-slate-700/80 bg-slate-950/70 text-slate-300 hover:border-slate-600 hover:text-white'"
                    class="min-h-[34px] rounded-lg border px-2 py-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    x-text="preset.name"
                ></button>
            </template>
        </div>
    </div>

    <!-- Parameter Sliders -->
    <div class="space-y-2.5">
        <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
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
                class="nle-slider mt-1.5 w-full accent-emerald-500"
            >
        </div>

        <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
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
                class="nle-slider mt-1.5 w-full accent-emerald-500"
            >
        </div>

        <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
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
                class="nle-slider mt-1.5 w-full accent-emerald-500"
            >
        </div>
    </div>

    <div x-show="isCutting" x-cloak class="space-y-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
        <div class="flex justify-between text-xs text-emerald-200">
            <span x-text="cutStatus || 'Memotong segmen via FFmpeg.wasm...'"></span>
            <span class="font-mono font-semibold" x-text="cutProgress + '%'"></span>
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

    <div
        x-show="keptSilenceCount > 0"
        x-cloak
        class="flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
    >
        <span>
            <strong x-text="keptSilenceCount"></strong> jeda hening dipertahankan
        </span>
        <button
            type="button"
            @click="resetSilenceOverrides()"
            class="shrink-0 rounded-md border border-amber-400/40 bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-100 transition hover:bg-amber-500/35"
        >
            Reset Pengecualian
        </button>
    </div>

    <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
        <button
            type="button"
            @click="runAutoCut()"
            :disabled="isCutting || !hasActiveVideo"
            class="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
            <span x-show="!isCutting">Jalankan Auto Cut No Voice</span>
            <span x-show="isCutting" x-text="'Memotong ' + cutProgress + '%'"></span>
        </button>

        <button
            type="button"
            @click="skipAutoCut()"
            :disabled="isCutting || !hasActiveVideo"
            class="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
            Lewati Cut (Pakai Video Asli)
        </button>
    </div>
</section>

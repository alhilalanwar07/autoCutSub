<section id="editor-subtitle-panel" class="space-y-4 p-3.5 sm:p-4">
    <div x-show="layoutPreset === 'mobile-portrait'" x-cloak class="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
        <button
            type="button"
            @click="selectCompactTab('segments')"
            class="min-h-[34px] rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
        >
            Daftar Cue (<span x-text="project.segments.length"></span>)
        </button>
        <button
            type="button"
            @click="selectCompactTab('subtitle')"
            class="min-h-[34px] rounded-lg bg-indigo-600 text-xs font-semibold text-white"
        >
            Auto Subtitle AI
        </button>
    </div>

    <div class="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
        <div>
            <span class="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">Langkah 2</span>
            <h3 class="text-sm font-semibold text-white">Auto Subtitle Hybrid</h3>
        </div>
        <span
            class="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200"
            x-text="project.transcription_source"
        ></span>
    </div>

    <div
        x-show="fallbackNotice"
        x-cloak
        role="status"
        class="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200"
    >
        <span class="font-semibold">Fallback Otomatis Aktif:</span>
        <span x-text="fallbackNotice"></span>
    </div>

    <div class="space-y-3">
        <div>
            <label for="sub-language" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                Bahasa Audio
            </label>
            <select
                id="sub-language"
                name="language"
                x-model="project.language"
                @change="scheduleSaveProject()"
                class="mt-1 block min-h-[40px] w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
            >
                <option value="id">Indonesia (id)</option>
                <option value="en">English (en)</option>
                <option value="ms">Melayu (ms)</option>
                <option value="auto">Otomatis</option>
            </select>
        </div>

        <div>
            <label for="sub-mode" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                Mode Transkripsi
            </label>
            <select
                id="sub-mode"
                name="transcription_mode"
                x-model="project.transcription_mode"
                @change="scheduleSaveProject()"
                class="mt-1 block min-h-[40px] w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
            >
                <option value="auto">Auto Hybrid (Groq + Fallback Lokal)</option>
                <option value="api">Khusus Groq API</option>
                <option value="local">Khusus Lokal Browser</option>
            </select>
        </div>

        <div>
            <label for="sub-local-model" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                Model Lokal Whisper
            </label>
            <select
                id="sub-local-model"
                name="local_model"
                x-model="project.local_model"
                @change="scheduleSaveProject()"
                class="mt-1 block min-h-[40px] w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
            >
                <option value="whisper-small">whisper-small (Akurat ID)</option>
                <option value="whisper-base">whisper-base (Ringan)</option>
            </select>
        </div>
    </div>

    <div
        x-show="isTranscribing"
        x-cloak
        class="space-y-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3"
    >
        <div class="flex justify-between text-xs text-indigo-200">
            <span x-text="transcribeStatus"></span>
            <span class="font-mono font-semibold" x-text="transcribeProgress + '%'"></span>
        </div>
        <div
            role="progressbar"
            aria-label="Progres transkripsi"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="transcribeProgress"
            class="h-2 w-full overflow-hidden rounded-full bg-slate-800"
        >
            <div class="h-full bg-indigo-500 transition-all" :style="'width:' + transcribeProgress + '%'"></div>
        </div>
    </div>

    <button
        type="button"
        @click="runAutoSubtitle()"
        :disabled="isTranscribing || !hasActiveVideo"
        class="min-h-[44px] w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
    >
        <span x-show="!isTranscribing">Buat Subtitle Otomatis</span>
        <span x-show="isTranscribing">Memproses Transkripsi...</span>
    </button>

    <p class="text-xs leading-relaxed text-slate-300" x-show="hasActiveVideo && !canTranscribe">
        Jalankan Auto Cut atau klik "Lewati Cut" di panel Auto Cut agar timestamp subtitle 100% sinkron.
    </p>
</section>

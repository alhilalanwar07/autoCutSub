<section id="editor-subtitle-panel" class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
    <div class="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
            <span class="text-xs font-semibold uppercase tracking-wider text-indigo-400">Langkah 2</span>
            <h3 class="text-base font-semibold text-white">Auto Subtitle Hybrid</h3>
        </div>
        <span
            class="rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200"
            x-text="project.segments.length + ' segmen'"
        ></span>
    </div>

    <div
        x-show="fallbackNotice"
        x-cloak
        role="status"
        class="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
    >
        <span class="font-semibold">Fallback Otomatis Aktif:</span>
        <span x-text="fallbackNotice"></span>
    </div>

    <div class="grid gap-3 sm:grid-cols-3">
        <div>
            <label for="sub-language" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                Bahasa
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
                Mode
            </label>
            <select
                id="sub-mode"
                name="transcription_mode"
                x-model="project.transcription_mode"
                @change="scheduleSaveProject()"
                class="mt-1 block min-h-[40px] w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
            >
                <option value="auto">Auto Hybrid</option>
                <option value="api">Khusus Groq API</option>
                <option value="local">Khusus Lokal</option>
            </select>
        </div>

        <div>
            <label for="sub-local-model" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                Model Lokal
            </label>
            <select
                id="sub-local-model"
                name="local_model"
                x-model="project.local_model"
                @change="scheduleSaveProject()"
                class="mt-1 block min-h-[40px] w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
            >
                <option value="whisper-small">whisper-small (Akurat)</option>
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
            <span x-text="transcribeProgress + '%'"></span>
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

    <div class="flex items-center justify-between gap-3">
        <button
            type="button"
            @click="runAutoSubtitle()"
            :disabled="isTranscribing || !hasActiveVideo"
            class="min-h-[44px] w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
            <span x-show="!isTranscribing">Buat Subtitle Otomatis (Dari Video Aktif)</span>
            <span x-show="isTranscribing">Memproses Transkripsi...</span>
        </button>
    </div>

    <p class="text-xs text-slate-300" x-show="hasActiveVideo && !canTranscribe">
        Jalankan Auto Cut atau klik "Lewati Cut" di Langkah 1 agar subtitle sinkron 100%.
    </p>
</section>

<div class="border-b border-slate-800 bg-slate-900/95 backdrop-blur">
    <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div class="flex flex-wrap items-center gap-2.5">
            <a
                href="{{ route('dashboard') }}"
                class="inline-flex min-h-[44px] items-center rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[34px]"
            >
                &larr; Dasbor
            </a>

            <label for="editor-project-title" class="sr-only">Judul Proyek</label>
            <input
                id="editor-project-title"
                name="project_title"
                type="text"
                x-model="project.title"
                @input="scheduleSaveProject()"
                class="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-semibold text-white placeholder-slate-400 focus:border-indigo-500 focus:ring-indigo-500 sm:min-h-[34px]"
                placeholder="Judul Proyek"
            >

            <span
                class="rounded-full bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-300"
                x-text="'Status: ' + project.status"
            ></span>
            <span
                class="rounded-full bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300"
                x-text="'Sumber: ' + project.transcription_source"
            ></span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
            <span
                class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                :class="crossOriginIsolated ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border border-amber-500/30 bg-amber-500/10 text-amber-300'"
            >
                <span
                    class="h-2 w-2 rounded-full"
                    :class="crossOriginIsolated ? 'bg-emerald-400' : 'bg-amber-400'"
                ></span>
                <span x-text="crossOriginIsolated ? 'COOP/COEP Aktif (MT)' : 'Mode Single-Thread'"></span>
            </span>

            <div
                x-show="crossOriginIsolated"
                class="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-slate-200"
                title="Default memakai Single-Thread stabil; aktifkan hanya untuk mencoba Multi-Thread eksperimental"
            >
                <input
                    id="editor-ffmpeg-mt-toggle"
                    name="use_multi_thread_ffmpeg"
                    type="checkbox"
                    x-model="useMultiThreadFfmpeg"
                    @change="toggleFfmpegMode()"
                    class="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                >
                <label
                    for="editor-ffmpeg-mt-toggle"
                    class="cursor-pointer select-none"
                    x-text="useMultiThreadFfmpeg ? 'FFmpeg: MT Eksperimental' : 'FFmpeg: Stabil (ST)'"
                ></label>
            </div>

            <span class="text-xs font-medium text-slate-300" aria-live="polite" x-text="saveStatusText"></span>

            <button
                type="button"
                @click="toggleShortcutsModal()"
                aria-label="Buka daftar pintasan keyboard"
                title="Pintasan Keyboard (?)"
                class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[34px] sm:min-w-[34px]"
            >
                ?
            </button>

            <button
                type="button"
                @click="exportSrt()"
                class="inline-flex min-h-[44px] items-center rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[34px]"
            >
                Unduh .SRT
            </button>

            <button
                type="button"
                @click="burnInMp4()"
                :disabled="isBurning || !hasActiveVideo || project.segments.length === 0"
                class="inline-flex min-h-[44px] items-center rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[34px]"
            >
                <span x-show="!isBurning">Export Burn-in MP4</span>
                <span x-show="isBurning" x-text="'Rendering ' + burnProgress + '%'"></span>
            </button>
        </div>
    </div>
</div>

<header class="pt-safe flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0D1424] px-2.5 sm:h-[52px] sm:px-4">
    <!-- Kiri: Kembali + Logo + Judul Inline -->
    <div class="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
        <a
            href="{{ route('dashboard') }}"
            aria-label="Kembali ke Dasbor Proyek"
            class="inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/90 px-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[32px]"
        >
            <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fill-rule="evenodd" d="M17 10a.75.75 0 01-.75.75H5.612l4.158 3.96a.75.75 0 11-1.04 1.08l-5.5-5.25a.75.75 0 010-1.08l5.5-5.25a.75.75 0 111.04 1.08L5.612 9.25H16.25A.75.75 0 0117 10z" clip-rule="evenodd" />
            </svg>
            <span class="hidden md:inline">Dasbor</span>
        </a>

        <a
            href="{{ route('dashboard') }}"
            class="hidden shrink-0 items-center sm:inline-flex"
            tabindex="-1"
            aria-hidden="true"
        >
            <x-application-logo class="h-7 w-7" />
        </a>

        <div class="min-w-0 flex-1 sm:w-52 lg:w-64">
            <label for="editor-project-title" class="sr-only">Judul Proyek</label>
            <input
                id="editor-project-title"
                name="project_title"
                type="text"
                x-model="project.title"
                @input="scheduleSaveProject()"
                placeholder="Judul Proyek..."
                class="w-full truncate rounded-lg border border-transparent bg-slate-950/60 px-2.5 py-1 text-xs font-semibold text-white placeholder-slate-400 transition hover:border-slate-700 focus:border-indigo-500 focus:bg-slate-950 focus:ring-indigo-500 sm:text-sm"
            >
        </div>

        <span
            class="hidden shrink-0 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300 lg:inline-flex"
            x-text="project.status"
        ></span>
    </div>

    <!-- Tengah: Quick Undo/Redo + Indikator Simpan (Tablet & Desktop) -->
    <div class="hidden items-center gap-1.5 md:flex">
        <button
            type="button"
            @click="undoSegments()"
            :disabled="!canUndo"
            aria-label="Undo perubahan segmen"
            title="Undo (Ctrl+Z)"
            class="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800/80 px-2 text-xs text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 14L4 9l5-5" />
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 9h10.5a5.5 5.5 0 015.5 5.5v0a5.5 5.5 0 01-5.5 5.5H11" />
            </svg>
        </button>

        <button
            type="button"
            @click="redoSegments()"
            :disabled="!canRedo"
            aria-label="Redo perubahan segmen"
            title="Redo (Ctrl+Shift+Z)"
            class="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800/80 px-2 text-xs text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 14l5-5-5-5" />
                <path stroke-linecap="round" stroke-linejoin="round" d="M20 9H9.5A5.5 5.5 0 004 14.5v0A5.5 5.5 0 009.5 20H13" />
            </svg>
        </button>

        <span class="mx-1 h-4 w-px bg-slate-800" aria-hidden="true"></span>

        <span
            class="inline-flex items-center gap-1.5 rounded-md bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300"
            aria-live="polite"
        >
            <span
                class="h-1.5 w-1.5 rounded-full"
                :class="isSaving ? 'animate-pulse bg-amber-400' : 'bg-emerald-400'"
            ></span>
            <span x-text="saveStatusText"></span>
        </span>
    </div>

    <!-- Kanan: Status COOP/COEP, Shortcuts & Export Primer -->
    <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <span
            class="hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold xl:inline-flex"
            :class="crossOriginIsolated ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border border-amber-500/30 bg-amber-500/10 text-amber-300'"
        >
            <span
                class="h-1.5 w-1.5 rounded-full"
                :class="crossOriginIsolated ? 'bg-emerald-400' : 'bg-amber-400'"
            ></span>
            <span x-text="crossOriginIsolated ? 'COOP/COEP Aktif (MT)' : 'Mode Single-Thread'"></span>
        </span>

        <button
            type="button"
            @click="toggleShortcutsModal()"
            aria-label="Buka daftar pintasan keyboard"
            title="Pintasan Keyboard (?)"
            class="hidden min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-xs font-bold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 lg:inline-flex"
        >
            ?
        </button>

        <button
            type="button"
            @click="openExportModal()"
            class="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 sm:min-h-[32px] sm:px-3.5"
        >
            <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path d="M10.75 2.75a.75.75 0 00-1.5 0v8.614L6.295 8.235a.75.75 0 10-1.09 1.03l4.25 4.5a.75.75 0 001.09 0l4.25-4.5a.75.75 0 00-1.09-1.03l-2.955 3.129V2.75z" />
                <path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" />
            </svg>
            <span x-show="!isBurning">Export</span>
            <span x-show="isBurning" x-text="burnProgress + '%'"></span>
        </button>
    </div>
</header>

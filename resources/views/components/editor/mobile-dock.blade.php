<nav
    aria-label="Alat Editor Mobile"
    class="pb-safe flex items-center justify-between gap-1 border-t border-slate-800 bg-[#0D1424] px-1.5 pt-1"
>
    <button
        type="button"
        @click="selectCompactTab('clips')"
        :class="activeCompactTab === 'clips' && mobileDrawerOpen ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-300 hover:text-white'"
        class="flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition"
    >
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
        </svg>
        <span>Klip</span>
    </button>

    <button
        type="button"
        @click="selectCompactTab('autocut')"
        :class="activeCompactTab === 'autocut' && mobileDrawerOpen ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-300 hover:text-white'"
        class="flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition"
    >
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243zm0-5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243z" />
        </svg>
        <span>Potong</span>
    </button>

    <button
        type="button"
        @click="selectCompactTab('frame')"
        :class="activeCompactTab === 'frame' && mobileDrawerOpen ? 'bg-indigo-500/15 text-indigo-300' : 'text-slate-300 hover:text-white'"
        class="flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition"
    >
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 5a1 1 0 011-1h4a1 1 0 010 2H6v3a1 1 0 01-2 0V5zm16 0a1 1 0 00-1-1h-4a1 1 0 000 2h3v3a1 1 0 002 0V5zM4 19a1 1 0 001 1h4a1 1 0 000-2H6v-3a1 1 0 00-2 0v4zm16 0a1 1 0 01-1 1h-4a1 1 0 010-2h3v-3a1 1 0 012 0v4z" />
        </svg>
        <span>Frame</span>
    </button>

    <button
        type="button"
        @click="selectCompactTab('segments')"
        :class="(activeCompactTab === 'segments' || activeCompactTab === 'subtitle') && mobileDrawerOpen ? 'bg-indigo-500/15 text-indigo-300' : 'text-slate-300 hover:text-white'"
        class="relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition"
    >
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h10M4 18h14" />
        </svg>
        <span>Sub (<span x-text="project.segments.length"></span>)</span>
    </button>

    <button
        type="button"
        @click="selectCompactTab('style')"
        :class="activeCompactTab === 'style' && mobileDrawerOpen ? 'bg-indigo-500/15 text-indigo-300' : 'text-slate-300 hover:text-white'"
        class="flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition"
    >
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
        </svg>
        <span>Gaya</span>
    </button>

    <button
        type="button"
        @click="mobileDrawerOpen = !mobileDrawerOpen"
        aria-label="Tampilkan atau sembunyikan panel alat"
        :aria-expanded="mobileDrawerOpen.toString()"
        class="flex min-h-[48px] min-w-[44px] flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-900 px-2 text-slate-300 hover:bg-slate-800 hover:text-white"
    >
        <svg
            :class="mobileDrawerOpen ? 'rotate-180' : ''"
            class="h-4 w-4 transition-transform"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
        >
            <path fill-rule="evenodd" d="M14.77 12.79a.75.75 0 01-1.06-.02L10 8.832 6.29 12.77a.75.75 0 11-1.08-1.04l4.25-4.5a.75.75 0 011.08 0l4.25 4.5a.75.75 0 01-.02 1.06z" clip-rule="evenodd" />
        </svg>
        <span class="text-[9px] font-medium" x-text="mobileDrawerOpen ? 'Tutup' : 'Buka'"></span>
    </button>
</nav>

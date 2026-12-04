<div
    x-show="showShortcutsModal"
    x-cloak
    role="dialog"
    aria-modal="true"
    aria-labelledby="shortcuts-modal-title"
    class="fixed inset-0 z-50 flex items-center justify-center p-4"
>
    <div
        x-show="showShortcutsModal"
        x-transition.opacity
        @click="closeShortcutsModal()"
        class="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
    ></div>

    <div
        x-show="showShortcutsModal"
        x-transition
        class="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-[#0D1424] p-6 text-slate-100 shadow-2xl"
    >
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 id="shortcuts-modal-title" class="text-base font-semibold text-white">Pintasan Keyboard Studio</h2>
            <button
                type="button"
                @click="closeShortcutsModal()"
                aria-label="Tutup daftar pintasan"
                class="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
                <span aria-hidden="true">&times;</span>
            </button>
        </div>

        <dl class="mt-4 space-y-2 text-xs">
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Putar / Jeda Video</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-indigo-300">Space / K</kbd></dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Mundur / Maju 2 Detik</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-indigo-300">J / L atau Alt+&larr;/&rarr;</kbd></dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Lompat Cue Sebelum / Berikutnya</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-indigo-300">[ / ]</kbd></dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Tandai Awal / Akhir Klip (Mark In / Out)</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-cyan-300">I / O</kbd></dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Aktifkan / Nonaktifkan Alat Razor Timeline</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-rose-300">C</kbd></dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Simpan Proyek &amp; Segmen</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-indigo-300">Ctrl / Cmd + S</kbd></dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Undo Perubahan Segmen</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-indigo-300">Ctrl / Cmd + Z</kbd></dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Redo Perubahan Segmen</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-indigo-300">Ctrl + Shift + Z</kbd></dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-lg bg-slate-950/70 px-3 py-2">
                <dt class="text-slate-200">Buka / Tutup Bantuan Ini</dt>
                <dd><kbd class="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-indigo-300">?</kbd></dd>
            </div>
        </dl>

        <p class="mt-4 text-[11px] leading-relaxed text-slate-400">
            Pintasan tombol tunggal dinonaktifkan otomatis saat Anda sedang mengetik di kolom teks atau waktu.
        </p>
    </div>
</div>

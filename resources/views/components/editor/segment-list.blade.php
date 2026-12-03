<section class="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
            <span class="text-xs font-semibold uppercase tracking-wider text-indigo-400">Langkah 3</span>
            <h3 class="text-base font-semibold text-white">Editor Segmen Subtitle</h3>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
            <button
                type="button"
                @click="undoSegments()"
                :disabled="!canUndo"
                aria-label="Urungkan perubahan segmen"
                title="Undo (Ctrl+Z)"
                class="inline-flex min-h-[40px] items-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px]"
            >
                Undo
            </button>
            <button
                type="button"
                @click="redoSegments()"
                :disabled="!canRedo"
                aria-label="Ulangi perubahan segmen"
                title="Redo (Ctrl+Shift+Z)"
                class="inline-flex min-h-[40px] items-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px]"
            >
                Redo
            </button>

            <label
                for="editor-srt-import-file"
                class="inline-flex min-h-[40px] cursor-pointer items-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 sm:min-h-[30px]"
            >
                <span>Impor .SRT</span>
                <input
                    id="editor-srt-import-file"
                    name="srt_import_file"
                    type="file"
                    accept=".srt,text/plain"
                    class="sr-only"
                    @change="handleSrtImport($event)"
                >
            </label>

            <button
                type="button"
                @click="showFindReplace = !showFindReplace"
                :aria-expanded="showFindReplace.toString()"
                :class="showFindReplace ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200' : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'"
                class="inline-flex min-h-[40px] items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition sm:min-h-[30px]"
            >
                Cari &amp; Ganti
            </button>

            <button
                type="button"
                @click="addSegment()"
                class="inline-flex min-h-[40px] items-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 sm:min-h-[30px]"
            >
                + Segmen
            </button>

            <button
                type="button"
                @click="sortSegments()"
                class="inline-flex min-h-[40px] items-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 sm:min-h-[30px]"
            >
                Urutkan
            </button>

            <button
                type="button"
                @click="syncSegmentsNow()"
                class="inline-flex min-h-[40px] items-center rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-500 sm:min-h-[30px]"
            >
                Simpan
            </button>
        </div>
    </div>

    <!-- Panel Cari & Ganti Massal -->
    <div
        x-show="showFindReplace"
        x-cloak
        class="space-y-2.5 rounded-xl border border-indigo-500/30 bg-slate-950/80 p-3 text-xs"
    >
        <div class="grid gap-2 sm:grid-cols-2">
            <div>
                <label for="segment-find-query" class="block text-[11px] font-semibold text-slate-300">
                    Cari Teks
                </label>
                <input
                    id="segment-find-query"
                    name="find_query"
                    type="text"
                    x-model="findQuery"
                    placeholder="Kata yang dicari..."
                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400"
                >
            </div>
            <div>
                <label for="segment-replace-query" class="block text-[11px] font-semibold text-slate-300">
                    Ganti Dengan
                </label>
                <input
                    id="segment-replace-query"
                    name="replace_query"
                    type="text"
                    x-model="replaceQuery"
                    placeholder="Teks pengganti..."
                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400"
                >
            </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="inline-flex items-center gap-2">
                <input
                    id="segment-find-case"
                    name="find_case_sensitive"
                    type="checkbox"
                    x-model="findCaseSensitive"
                    class="h-4 w-4 rounded border-slate-700 bg-slate-900 text-indigo-500"
                >
                <label for="segment-find-case" class="cursor-pointer text-slate-300">
                    Peka huruf besar/kecil
                </label>
            </div>

            <button
                type="button"
                @click="applyFindReplace()"
                class="inline-flex min-h-[36px] items-center rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-indigo-500 sm:min-h-[30px]"
            >
                Ganti Semua
            </button>
        </div>
    </div>

    <div
        x-show="invalidSegmentCount > 0"
        x-cloak
        role="alert"
        class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
    >
        Terdapat <span class="font-bold" x-text="invalidSegmentCount"></span> segmen bermasalah. Periksa waktu atau teks yang kosong di bawah.
    </div>

    <div id="editor-segments-mount" class="max-h-80 space-y-2.5 overflow-y-auto pr-1">
        <template x-if="project.segments.length === 0">
            <p class="py-6 text-center text-xs text-slate-300">
                Belum ada segmen subtitle. Jalankan Auto Subtitle, impor .SRT, atau klik "+ Segmen".
            </p>
        </template>

        <template x-for="(seg, idx) in project.segments" :key="idx">
            <div
                :class="[
                    getSegmentIssue(idx)?.severity === 'error'
                        ? 'border-rose-500/60 bg-rose-950/20'
                        : (currentTime >= seg.start_seconds && currentTime <= seg.end_seconds
                            ? 'border-indigo-500 bg-indigo-950/30'
                            : 'border-slate-800 bg-slate-950/80')
                ]"
                class="space-y-2 rounded-xl border p-3 text-xs transition"
            >
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <button
                        type="button"
                        @click="seekToSegment(seg)"
                        class="inline-flex min-h-[34px] items-center rounded bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-300 hover:bg-slate-700 sm:min-h-[26px]"
                        x-text="'#' + (idx + 1)"
                    ></button>

                    <div class="flex flex-wrap items-center gap-1.5">
                        <label :for="'seg-start-' + idx" class="sr-only" x-text="'Waktu mulai segmen ' + (idx + 1)"></label>
                        <input
                            :id="'seg-start-' + idx"
                            :name="'segments[' + idx + '][start_seconds]'"
                            type="number"
                            step="0.1"
                            min="0"
                            x-model.number="seg.start_seconds"
                            @focus="captureSegmentSnapshot()"
                            @input="scheduleSyncSegments()"
                            :aria-invalid="getSegmentIssue(idx)?.severity === 'error' ? 'true' : 'false'"
                            class="w-20 rounded border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-100"
                        >
                        <span class="text-slate-400" aria-hidden="true">&rarr;</span>
                        <label :for="'seg-end-' + idx" class="sr-only" x-text="'Waktu selesai segmen ' + (idx + 1)"></label>
                        <input
                            :id="'seg-end-' + idx"
                            :name="'segments[' + idx + '][end_seconds]'"
                            type="number"
                            step="0.1"
                            min="0"
                            x-model.number="seg.end_seconds"
                            @focus="captureSegmentSnapshot()"
                            @input="scheduleSyncSegments()"
                            :aria-invalid="getSegmentIssue(idx)?.severity === 'error' ? 'true' : 'false'"
                            class="w-20 rounded border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-100"
                        >

                        <button
                            type="button"
                            @click="splitSegmentAt(idx)"
                            title="Bagi segmen menjadi 2"
                            class="inline-flex min-h-[34px] items-center rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 sm:min-h-[26px]"
                        >
                            Bagi
                        </button>

                        <button
                            type="button"
                            x-show="idx < project.segments.length - 1"
                            @click="mergeSegmentWithNext(idx)"
                            title="Gabung dengan segmen berikutnya"
                            class="inline-flex min-h-[34px] items-center rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 sm:min-h-[26px]"
                        >
                            Gabung
                        </button>

                        <button
                            type="button"
                            @click="removeSegment(idx)"
                            class="inline-flex min-h-[34px] items-center rounded bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/30 sm:min-h-[26px]"
                        >
                            Hapus
                        </button>
                    </div>
                </div>

                <div>
                    <label :for="'seg-text-' + idx" class="sr-only" x-text="'Teks subtitle segmen ' + (idx + 1)"></label>
                    <textarea
                        :id="'seg-text-' + idx"
                        :name="'segments[' + idx + '][text]'"
                        rows="2"
                        x-model="seg.text"
                        @focus="captureSegmentSnapshot()"
                        @input="scheduleSyncSegments()"
                        :aria-invalid="getSegmentIssue(idx)?.severity === 'error' ? 'true' : 'false'"
                        class="block w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
                    ></textarea>
                </div>

                <template x-if="getSegmentIssue(idx)">
                    <p
                        role="alert"
                        :class="getSegmentIssue(idx)?.severity === 'error' ? 'text-rose-300' : 'text-amber-300'"
                        class="text-[11px] font-medium"
                        x-text="getSegmentIssue(idx)?.message"
                    ></p>
                </template>
            </div>
        </template>
    </div>
</section>

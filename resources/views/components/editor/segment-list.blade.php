<section class="flex h-full min-h-0 flex-col p-3.5 sm:p-4">
    <div x-show="layoutPreset === 'mobile-portrait'" x-cloak class="mb-2.5 grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
        <button
            type="button"
            @click="selectCompactTab('segments')"
            class="min-h-[34px] rounded-lg bg-indigo-600 text-xs font-semibold text-white"
        >
            Daftar Cue (<span x-text="project.segments.length"></span>)
        </button>
        <button
            type="button"
            @click="selectCompactTab('subtitle')"
            class="min-h-[34px] rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
        >
            Auto Subtitle AI
        </button>
    </div>

    <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
        <div>
            <span class="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">Langkah 3</span>
            <h3 class="text-sm font-semibold text-white">Daftar Cue Subtitle</h3>
        </div>

        <div class="flex flex-wrap items-center gap-1">
            <label
                for="editor-srt-import-file"
                class="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 sm:min-h-[28px]"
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
                class="inline-flex min-h-[34px] items-center rounded-lg border px-2 py-1 text-[11px] font-semibold transition sm:min-h-[28px]"
            >
                Cari
            </button>

            <button
                type="button"
                @click="addSegment()"
                class="inline-flex min-h-[34px] items-center rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 sm:min-h-[28px]"
            >
                + Cue
            </button>

            <button
                type="button"
                @click="showTimeShift = !showTimeShift"
                :aria-expanded="showTimeShift ? 'true' : 'false'"
                :class="showTimeShift ? 'border-amber-500/60 bg-amber-500/15 text-amber-200' : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'"
                class="inline-flex min-h-[34px] items-center rounded-lg border px-2 py-1 text-[11px] font-semibold transition sm:min-h-[28px]"
            >
                Geser
            </button>

            <button
                type="button"
                @click="showRebreakPanel = !showRebreakPanel"
                :aria-expanded="showRebreakPanel ? 'true' : 'false'"
                :class="showRebreakPanel ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200' : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'"
                class="inline-flex min-h-[34px] items-center rounded-lg border px-2 py-1 text-[11px] font-semibold transition sm:min-h-[28px]"
            >
                Pecah
            </button>

            <button
                type="button"
                @click="sortSegments()"
                class="inline-flex min-h-[34px] items-center rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 sm:min-h-[28px]"
            >
                Urutkan
            </button>

            <button
                type="button"
                @click="syncSegmentsNow()"
                class="inline-flex min-h-[34px] items-center rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-500 sm:min-h-[28px]"
            >
                Simpan
            </button>
        </div>
    </div>

    <!-- Undo / Redo Compact Strip untuk Layar Mobile -->
    <div class="mt-2 flex shrink-0 items-center justify-between gap-2 md:hidden">
        <div class="flex items-center gap-1.5">
            <button
                type="button"
                @click="undoSegments()"
                :disabled="!canUndo"
                class="inline-flex min-h-[34px] items-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-200 disabled:opacity-40"
            >
                Undo
            </button>
            <button
                type="button"
                @click="redoSegments()"
                :disabled="!canRedo"
                class="inline-flex min-h-[34px] items-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-200 disabled:opacity-40"
            >
                Redo
            </button>
        </div>
        <span class="text-[11px] text-slate-300" x-text="saveStatusText"></span>
    </div>

    <!-- Panel Smart Re-Break (Pecah Baris Otomatis) -->
    <div
        x-show="showRebreakPanel"
        x-cloak
        class="border-b border-slate-800 bg-slate-900/90 px-3 py-2.5 sm:px-4"
    >
        <div class="mb-2 flex items-center justify-between gap-2">
            <div>
                <span class="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                    Smart Re-Break (Pecah Baris)
                </span>
                <span
                    class="ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-medium"
                    :class="hasWordLevelTimings ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-300'"
                    x-text="hasWordLevelTimings ? 'Timing kata Groq' : 'Estimasi proporsional'"
                ></span>
            </div>
            <button
                type="button"
                @click="showRebreakPanel = false"
                class="text-[11px] text-slate-400 transition hover:text-white"
            >
                Tutup
            </button>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
            <button
                type="button"
                @click="applySmartRebreak('shorts')"
                class="flex flex-col items-start rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-left transition hover:border-emerald-500/50 hover:bg-slate-800"
            >
                <span class="text-[11px] font-semibold text-white">Shorts 9:16</span>
                <span class="text-[10px] text-slate-400">Maks 3 kata/baris</span>
            </button>
            <button
                type="button"
                @click="applySmartRebreak('balanced')"
                class="flex flex-col items-start rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-left transition hover:border-emerald-500/50 hover:bg-slate-800"
            >
                <span class="text-[11px] font-semibold text-white">Reels 2 Baris</span>
                <span class="text-[10px] text-slate-400">Maks 6 kata • 22 kar</span>
            </button>
            <button
                type="button"
                @click="applySmartRebreak('standard')"
                class="flex flex-col items-start rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-left transition hover:border-emerald-500/50 hover:bg-slate-800"
            >
                <span class="text-[11px] font-semibold text-white">YouTube Std</span>
                <span class="text-[10px] text-slate-400">2 baris • 42 kar</span>
            </button>
        </div>

        <p class="mt-1.5 text-[10px] text-slate-400">
            Menyusun ulang seluruh cue secara aman — tekan <kbd class="rounded border border-slate-700 px-1 font-mono text-slate-300">Ctrl+Z</kbd> atau tombol Undo jika ingin membatalkan.
        </p>
    </div>

    <!-- Panel Geser Waktu Massal -->
    <div
        x-show="showTimeShift"
        x-cloak
        class="border-b border-slate-800 bg-slate-900/90 px-3 py-2.5 sm:px-4"
    >
        <div class="mb-2 flex items-center justify-between">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Geser Semua Subtitle
            </span>
            <button
                type="button"
                @click="showTimeShift = false"
                class="text-[11px] text-slate-400 transition hover:text-white"
            >
                Tutup
            </button>
        </div>

        <div class="mb-2 grid grid-cols-4 gap-1.5">
            <button
                type="button"
                @click="applyBulkTimeShift(-0.5)"
                class="rounded-md border border-slate-700 bg-slate-800 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-amber-500/50 hover:text-white"
            >
                -0.5s
            </button>
            <button
                type="button"
                @click="applyBulkTimeShift(-0.1)"
                class="rounded-md border border-slate-700 bg-slate-800 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-amber-500/50 hover:text-white"
            >
                -0.1s
            </button>
            <button
                type="button"
                @click="applyBulkTimeShift(0.1)"
                class="rounded-md border border-slate-700 bg-slate-800 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-amber-500/50 hover:text-white"
            >
                +0.1s
            </button>
            <button
                type="button"
                @click="applyBulkTimeShift(0.5)"
                class="rounded-md border border-slate-700 bg-slate-800 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-amber-500/50 hover:text-white"
            >
                +0.5s
            </button>
        </div>

        <div class="flex items-end gap-2">
            <div class="flex-1">
                <label for="segment-offset-seconds" class="mb-1 block text-[11px] text-slate-400">
                    Offset kustom (detik)
                </label>
                <input
                    id="segment-offset-seconds"
                    name="offset_seconds"
                    type="number"
                    step="0.05"
                    x-model.number="timeShiftSeconds"
                    class="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                />
            </div>
            <button
                type="button"
                @click="applyBulkTimeShift()"
                class="inline-flex min-h-[32px] shrink-0 items-center rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-500"
            >
                Terapkan
            </button>
        </div>
    </div>

    <!-- Panel Cari & Ganti Massal -->
    <div
        x-show="showFindReplace"
        x-cloak
        class="mt-2.5 shrink-0 space-y-2 rounded-xl border border-indigo-500/30 bg-slate-950/80 p-2.5 text-xs"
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
                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-400"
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
                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-400"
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
                <label for="segment-find-case" class="cursor-pointer text-[11px] text-slate-300">
                    Peka huruf besar/kecil
                </label>
            </div>

            <button
                type="button"
                @click="applyFindReplace()"
                class="inline-flex min-h-[32px] items-center rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-500"
            >
                Ganti Semua
            </button>
        </div>
    </div>

    <div
        x-show="invalidSegmentCount > 0"
        x-cloak
        role="alert"
        class="mt-2.5 shrink-0 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
    >
        Terdapat <span class="font-bold" x-text="invalidSegmentCount"></span> cue bermasalah. Periksa waktu atau teks di bawah.
    </div>

    <!-- Panel Ringkasan Text-Based Cut, Razor & Live Skip -->
    <div
        x-show="hasPendingTextOrRazorCuts || isApplyingTextCut"
        x-cloak
        class="mt-2.5 shrink-0 space-y-2 rounded-xl border border-rose-500/40 bg-rose-950/20 p-2.5 text-xs"
    >
        <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-semibold text-rose-200">
                    Potongan Teks/Razor (<span x-text="excludedSegmentCount + excludedRazorCount"></span>)
                </span>
                <span
                    class="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-200"
                    x-text="'-' + pacingSummary.removedDurationSeconds.toFixed(1) + 's'"
                ></span>
                <span
                    class="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-200"
                    x-text="'Jadi ' + formatTime(pacingSummary.finalDurationSeconds)"
                ></span>
                <span
                    x-show="pacingSummary.shortsBadge !== 'empty'"
                    :class="pacingSummary.shortsBadge === 'shorts'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : (pacingSummary.shortsBadge === 'reels'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'bg-slate-800 text-slate-300')"
                    class="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    x-text="pacingSummary.shortsLabel"
                ></span>
            </div>

            <label class="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-200">
                <input
                    id="segment-live-skip-toggle"
                    name="live_skip_enabled"
                    type="checkbox"
                    x-model="liveSkipEnabled"
                    class="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-rose-500 focus:ring-rose-500"
                >
                <span>Live Skip</span>
            </label>
        </div>

        <div x-show="isApplyingTextCut" x-cloak class="space-y-1">
            <div class="flex justify-between text-[11px] text-rose-200">
                <span x-text="textCutStatus || 'Memotong video...'"></span>
                <span class="font-mono font-semibold" x-text="textCutProgress + '%'"></span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div class="h-full bg-rose-500 transition-all" :style="'width:' + textCutProgress + '%'"></div>
            </div>
        </div>

        <div class="flex items-center gap-1.5">
            <button
                type="button"
                @click="applyTextAndRazorCut()"
                :disabled="isApplyingTextCut || !hasActiveVideo || combinedKeepRanges.length === 0"
                class="inline-flex min-h-[32px] flex-1 items-center justify-center rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
                <span x-show="!isApplyingTextCut">Terapkan ke Video</span>
                <span x-show="isApplyingTextCut" x-text="'Memotong ' + textCutProgress + '%'"></span>
            </button>
            <button
                type="button"
                @click="resetAllTextAndRazorCuts()"
                :disabled="isApplyingTextCut"
                class="inline-flex min-h-[32px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
            >
                Reset
            </button>
        </div>
    </div>

    <div id="editor-segments-mount" class="mt-2.5 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        <template x-if="project.segments.length === 0">
            <div class="rounded-xl border border-dashed border-slate-800 px-4 py-8 text-center">
                <p class="text-xs font-medium text-slate-300">Belum ada cue subtitle.</p>
                <p class="mt-1 text-[11px] text-slate-400">
                    Jalankan Auto Subtitle, impor berkas .SRT, atau tekan "+ Cue".
                </p>
            </div>
        </template>

        <template x-for="(seg, idx) in project.segments" :key="idx">
            <div
                :id="'segment-card-' + idx"
                :class="[
                    isSegmentExcluded(idx)
                        ? 'border-rose-500/50 bg-rose-950/25 opacity-80'
                        : (getSegmentIssue(idx)?.severity === 'error'
                            ? 'border-rose-500/60 bg-rose-950/20'
                            : (selectedSegmentIndex === idx || (currentTime >= seg.start_seconds && currentTime <= seg.end_seconds)
                                ? 'border-indigo-500 bg-indigo-950/30'
                                : 'border-slate-800 bg-slate-950/80'))
                ]"
                class="space-y-2 rounded-xl border p-2.5 text-xs transition"
            >
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                    <div class="flex items-center gap-1">
                        <button
                            type="button"
                            @click="selectedSegmentIndex = idx; seekToSegment(seg)"
                            class="inline-flex min-h-[30px] items-center rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300 hover:bg-slate-700 sm:min-h-[24px]"
                            x-text="'#' + (idx + 1)"
                        ></button>
                        <span
                            x-show="isSegmentExcluded(idx)"
                            x-cloak
                            class="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200"
                        >
                            Dibuang
                        </span>
                    </div>

                    <div class="flex flex-wrap items-center gap-1">
                        <label :for="'seg-start-' + idx" class="sr-only" x-text="'Waktu mulai segmen ' + (idx + 1)"></label>
                        <input
                            :id="'seg-start-' + idx"
                            :name="'segments[' + idx + '][start_seconds]'"
                            type="number"
                            step="0.1"
                            min="0"
                            x-model.number="seg.start_seconds"
                            @focus="captureSegmentSnapshot(); selectedSegmentIndex = idx"
                            @input="scheduleSyncSegments()"
                            :aria-invalid="getSegmentIssue(idx)?.severity === 'error' ? 'true' : 'false'"
                            class="w-[68px] rounded border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-100"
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
                            @focus="captureSegmentSnapshot(); selectedSegmentIndex = idx"
                            @input="scheduleSyncSegments()"
                            :aria-invalid="getSegmentIssue(idx)?.severity === 'error' ? 'true' : 'false'"
                            class="w-[68px] rounded border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-100"
                        >

                        <button
                            type="button"
                            @click="splitSegmentAt(idx)"
                            title="Bagi segmen menjadi 2"
                            class="inline-flex min-h-[30px] items-center rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-700 sm:min-h-[24px]"
                        >
                            Bagi
                        </button>

                        <button
                            type="button"
                            x-show="idx < project.segments.length - 1"
                            @click="mergeSegmentWithNext(idx)"
                            title="Gabung dengan segmen berikutnya"
                            class="inline-flex min-h-[30px] items-center rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-700 sm:min-h-[24px]"
                        >
                            Gabung
                        </button>

                        <button
                            type="button"
                            @click="toggleSegmentExcluded(idx)"
                            :class="isSegmentExcluded(idx)
                                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                : 'border-rose-500/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'"
                            :title="isSegmentExcluded(idx) ? 'Pulihkan segmen video ini' : 'Buang bagian ucapan ini dari video'"
                            class="inline-flex min-h-[30px] items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold transition sm:min-h-[24px]"
                            x-text="isSegmentExcluded(idx) ? 'Pulihkan' : 'Buang Video'"
                        ></button>

                        <button
                            type="button"
                            @click="removeSegment(idx)"
                            aria-label="Hapus segmen"
                            class="inline-flex min-h-[30px] items-center rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/30 sm:min-h-[24px]"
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
                        @focus="captureSegmentSnapshot(); selectedSegmentIndex = idx"
                        @input="scheduleSyncSegments()"
                        :aria-invalid="getSegmentIssue(idx)?.severity === 'error' ? 'true' : 'false'"
                        :class="isSegmentExcluded(idx) ? 'line-through text-slate-400' : 'text-slate-100'"
                        class="block w-full rounded-lg border-slate-700 bg-slate-900 text-xs focus:border-indigo-500 focus:ring-indigo-500"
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

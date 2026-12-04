<section id="editor-clips-panel" class="space-y-3.5 p-3.5 sm:p-4">
    <div class="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
        <div>
            <span class="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">Multi-Clip Studio</span>
            <h3 class="text-sm font-semibold text-white">Antrean Klip &amp; AI Viral</h3>
        </div>
        <span
            class="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200"
            x-text="clipsCount + ' klip'"
        ></span>
    </div>

    <div
        x-show="memoryGuardNotice"
        x-cloak
        role="alert"
        class="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200"
        x-text="memoryGuardNotice"
    ></div>

    <!-- Rentang Mark In / Out + Fast Trim -->
    <div class="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs">
        <div class="flex items-center justify-between">
            <span class="text-[11px] font-semibold uppercase tracking-wide text-cyan-300">
                Potong Rentang (In / Out)
            </span>
            <span
                x-show="hasValidClipRange"
                class="font-mono text-[11px] font-semibold text-cyan-200"
                x-text="formatTime(markInSeconds ?? 0) + ' → ' + formatTime(markOutSeconds ?? 0) + ' (' + clipRangeDuration.toFixed(1) + 's)'"
            ></span>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
            <button
                type="button"
                @click="setMarkIn()"
                :disabled="!hasActiveVideo"
                class="min-h-[34px] rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-40"
            >
                Set In [I]
            </button>
            <button
                type="button"
                @click="setMarkOut()"
                :disabled="!hasActiveVideo"
                class="min-h-[34px] rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-40"
            >
                Set Out [O]
            </button>
            <button
                type="button"
                @click="clearClipRange()"
                :disabled="markInSeconds === null && markOutSeconds === null"
                class="min-h-[34px] rounded-lg border border-slate-700 bg-slate-800 px-2 text-[11px] font-semibold text-slate-300 transition hover:bg-slate-700 disabled:opacity-40"
            >
                Reset
            </button>
        </div>

        <div>
            <label for="clip-new-title" class="sr-only">Judul klip baru</label>
            <input
                id="clip-new-title"
                name="new_clip_title"
                type="text"
                x-model="newClipTitle"
                placeholder="Judul klip baru (opsional)..."
                class="block min-h-[36px] w-full rounded-lg border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-500 focus:ring-cyan-500"
            >
        </div>

        <div class="grid grid-cols-3 gap-1.5">
            <button
                type="button"
                @click="saveCurrentRangeAsClip()"
                :disabled="!hasValidClipRange"
                class="min-h-[34px] rounded-lg border border-slate-700 bg-slate-800 px-2 text-[11px] font-semibold text-slate-100 transition hover:bg-slate-700 disabled:opacity-40"
            >
                + Antrean
            </button>
            <button
                type="button"
                @click="fastTrimActiveRange('load')"
                :disabled="!hasActiveVideo || !hasValidClipRange || isTrimmingClip"
                class="min-h-[34px] rounded-lg bg-cyan-600 px-2 text-[11px] font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-40"
            >
                Trim &amp; Muat
            </button>
            <button
                type="button"
                @click="fastTrimActiveRange('download')"
                :disabled="!hasActiveVideo || !hasValidClipRange || isTrimmingClip"
                class="min-h-[34px] rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
            >
                Unduh (-c copy)
            </button>
        </div>

        <div x-show="isTrimmingClip" x-cloak class="space-y-1 pt-1">
            <div class="flex justify-between text-[11px] text-cyan-200">
                <span x-text="trimClipStatus"></span>
                <span class="font-mono font-semibold" x-text="trimClipProgress + '%'"></span>
            </div>
            <div
                role="progressbar"
                aria-label="Progres pemotongan rentang klip"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuenow="trimClipProgress"
                class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800"
            >
                <div class="h-full bg-cyan-500 transition-all" :style="'width:' + trimClipProgress + '%'"></div>
            </div>
        </div>
    </div>

    <!-- AI Viral Clip Finder -->
    <div class="space-y-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3 text-xs">
        <div class="flex items-center justify-between gap-2">
            <div>
                <span class="block text-[11px] font-semibold uppercase tracking-wide text-indigo-300">
                    AI Viral Clip Finder
                </span>
                <span class="block text-[10px] text-slate-400" x-text="audioEnergyPeaks.length + ' puncak energi suara terdeteksi'"></span>
            </div>

            <div class="flex items-center gap-1.5">
                <label for="clip-discover-count" class="sr-only">Jumlah maksimal klip AI</label>
                <select
                    id="clip-discover-count"
                    name="discover_max_clips"
                    x-model.number="discoverMaxClips"
                    class="min-h-[30px] rounded-lg border-slate-700 bg-slate-900 py-0.5 text-[11px] text-slate-100"
                >
                    <option value="3">3 klip</option>
                    <option value="5">5 klip</option>
                    <option value="8">8 klip</option>
                </select>
            </div>
        </div>

        <button
            type="button"
            @click="discoverViralClips()"
            :disabled="isDiscoveringClips || project.segments.length === 0"
            class="min-h-[38px] w-full rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-45"
        >
            <span x-show="!isDiscoveringClips">Temukan Momen Viral (Groq AI)</span>
            <span x-show="isDiscoveringClips" x-cloak>Menganalisis Transkrip &amp; Energi...</span>
        </button>
    </div>

    <!-- Daftar Klip Tersimpan -->
    <template x-if="!project.clips || project.clips.length === 0">
        <div class="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-center">
            <p class="text-xs font-medium text-slate-300">Belum ada klip di antrean.</p>
            <p class="mt-1 text-[11px] text-slate-400">
                Tandai rentang In/Out di timeline atau klik <strong>Temukan Momen Viral</strong> setelah Auto Subtitle selesai.
            </p>
        </div>
    </template>

    <div class="space-y-2" x-show="project.clips && project.clips.length > 0">
        <template x-for="clip in project.clips" :key="clip.id">
            <div
                :class="activeClipId === clip.id ? 'border-cyan-500/70 bg-cyan-950/20' : 'border-slate-800 bg-slate-950/75'"
                class="space-y-2 rounded-xl border p-2.5 text-xs transition"
            >
                <div class="flex items-start justify-between gap-2">
                    <button
                        type="button"
                        @click="selectClip(clip)"
                        class="text-left font-semibold text-white hover:text-cyan-300"
                        x-text="clip.sequence + '. ' + clip.title"
                    ></button>
                    <span
                        x-show="clip.viral_score !== null"
                        :class="(clip.viral_score ?? 0) >= 85 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200'"
                        class="shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold"
                        x-text="'Skor ' + clip.viral_score"
                    ></span>
                </div>

                <div class="flex items-center justify-between font-mono text-[11px] text-slate-400">
                    <span>
                        <span x-text="formatTime(clip.start_seconds)"></span>
                        &rarr;
                        <span x-text="formatTime(clip.end_seconds)"></span>
                    </span>
                    <span x-text="(clip.end_seconds - clip.start_seconds).toFixed(1) + 's'"></span>
                </div>

                <div
                    x-show="clip.hook_text"
                    class="flex items-center justify-between gap-2 rounded-md bg-slate-900/90 px-2 py-1 text-[11px]"
                >
                    <p class="min-w-0 flex-1 font-medium text-indigo-200" x-text="'Hook: ' + clip.hook_text"></p>
                    <button
                        type="button"
                        @click="applyHookFromClip(clip)"
                        class="shrink-0 rounded border border-indigo-400/40 bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-200 transition hover:bg-indigo-500/35"
                    >
                        Pakai Hook
                    </button>
                </div>

                <p
                    x-show="clip.viral_reason"
                    class="line-clamp-2 text-[11px] leading-relaxed text-slate-400"
                    x-text="clip.viral_reason"
                ></p>

                <div class="grid grid-cols-4 gap-1 pt-0.5">
                    <button
                        type="button"
                        @click="selectClip(clip)"
                        class="min-h-[30px] rounded-md border border-slate-700 bg-slate-800 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
                    >
                        Pilih
                    </button>
                    <button
                        type="button"
                        @click="loadClipIntoWorkspace(clip)"
                        :disabled="!hasActiveVideo || isTrimmingClip"
                        class="min-h-[30px] rounded-md bg-cyan-600/90 text-[10px] font-semibold text-white hover:bg-cyan-500 disabled:opacity-40"
                    >
                        Muat Klip
                    </button>
                    <button
                        type="button"
                        @click="downloadClipFast(clip)"
                        :disabled="!hasActiveVideo || isTrimmingClip"
                        class="min-h-[30px] rounded-md border border-emerald-500/40 bg-emerald-500/10 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40"
                    >
                        Unduh
                    </button>
                    <button
                        type="button"
                        @click="deleteClip(clip.id)"
                        class="min-h-[30px] rounded-md border border-rose-500/30 bg-rose-500/10 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                        Hapus
                    </button>
                </div>
            </div>
        </template>
    </div>
</section>

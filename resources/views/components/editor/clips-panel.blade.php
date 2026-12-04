<section id="editor-clips-panel" class="space-y-3.5 p-3.5 sm:p-4">
    <div class="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
        <div>
            <span class="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">Multi-Clip Studio</span>
            <h3 class="text-sm font-semibold text-white">Antrean Klip</h3>
        </div>
        <span
            class="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200"
            x-text="clipsCount + ' klip'"
        ></span>
    </div>

    <div class="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3 text-xs leading-relaxed text-slate-300">
        Fondasi skema <span class="font-mono text-cyan-300">project_clips</span> telah aktif.
        Pada <strong class="text-white">Tahap 1</strong> nanti, Anda bisa menandai rentang <kbd class="rounded border border-slate-700 px-1 font-mono text-[10px]">I</kbd>/<kbd class="rounded border border-slate-700 px-1 font-mono text-[10px]">O</kbd>, melakukan <em>Fast Trim</em> instan, serta menjalankan <strong>AI Viral Clip Finder</strong> dari sini.
    </div>

    <template x-if="!project.clips || project.clips.length === 0">
        <div class="rounded-xl border border-dashed border-slate-800 px-4 py-8 text-center">
            <p class="text-xs font-medium text-slate-300">Belum ada klip tersimpan di proyek ini.</p>
            <p class="mt-1 text-[11px] text-slate-400">
                Editor tetap berjalan normal pada video tunggal sambil siap menampung banyak klip per proyek.
            </p>
        </div>
    </template>

    <div class="space-y-2" x-show="project.clips && project.clips.length > 0">
        <template x-for="clip in project.clips" :key="clip.id">
            <div class="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-2.5 text-xs">
                <div class="flex items-start justify-between gap-2">
                    <span class="font-semibold text-white" x-text="clip.sequence + '. ' + clip.title"></span>
                    <span
                        x-show="clip.viral_score !== null"
                        class="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300"
                        x-text="'Skor ' + clip.viral_score"
                    ></span>
                </div>
                <div class="font-mono text-[11px] text-slate-400">
                    <span x-text="formatTime(clip.start_seconds)"></span>
                    <span>&rarr;</span>
                    <span x-text="formatTime(clip.end_seconds)"></span>
                </div>
                <p
                    x-show="clip.hook_text"
                    class="line-clamp-2 text-[11px] text-indigo-200"
                    x-text="clip.hook_text"
                ></p>
            </div>
        </template>
    </div>
</section>

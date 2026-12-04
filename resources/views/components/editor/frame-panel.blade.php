<section id="editor-frame-panel" class="space-y-4 p-3.5 sm:p-4">
    <div class="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
        <div>
            <span class="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">Clipper Framing</span>
            <h3 class="text-sm font-semibold text-white">Frame &amp; Pace Klip</h3>
        </div>
        <span class="rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300" x-text="activeClipperSpeed + 'x'"></span>
    </div>

    <div class="space-y-3 text-xs">
        <x-editor.reframe-panel />

        <div class="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <label for="frame-clip-speed" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                Kecepatan Render Klip (Speed Pacing)
            </label>
            <select
                id="frame-clip-speed"
                name="frame_clip_speed"
                :value="String(activeClipperSpeed)"
                @change="setClipperSpeed($event.target.value)"
                class="block min-h-[38px] w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
            >
                <option value="1">1.0x Normal (Asli)</option>
                <option value="1.05">1.05x Sedikit Cepat</option>
                <option value="1.1">1.10x Snappy Shorts</option>
                <option value="1.15">1.15x Padat</option>
                <option value="1.25">1.25x Cepat</option>
            </select>

            <div class="grid grid-cols-5 gap-1">
                @foreach ([1, 1.05, 1.1, 1.15, 1.25] as $spd)
                    <button
                        type="button"
                        @click="setClipperSpeed({{ $spd }})"
                        :class="Math.abs(activeClipperSpeed - {{ $spd }}) < 0.01
                            ? 'border-indigo-400 bg-indigo-500/20 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-white'"
                        class="rounded border py-1 font-mono text-[10px] font-semibold transition"
                    >
                        {{ $spd }}x
                    </button>
                @endforeach
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[11px]">
                <div class="text-slate-300">
                    <span class="text-slate-400">Estimasi Akhir:</span>
                    <span class="ml-1 font-mono font-semibold text-white" x-text="formatTime(pacingSummary.finalDurationSeconds)"></span>
                </div>
                <span
                    :class="pacingSummary.shortsBadge === 'shorts'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : (pacingSummary.shortsBadge === 'reels'
                            ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                            : 'bg-slate-800 text-slate-300 border-slate-700')"
                    class="rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                    x-text="pacingSummary.shortsLabel"
                ></span>
            </div>
        </div>

        <template x-if="project.clipper_config && project.clipper_config.branding">
            <div class="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <div class="flex items-center justify-between gap-2">
                    <div>
                        <label for="frame-progress-bar-enabled" class="block cursor-pointer font-semibold text-slate-200">
                            Progress Bar Retensi
                        </label>
                        <span class="block text-[11px] text-slate-400">
                            Garis progres 0% &rarr; 100% di tepi video saat ekspor MP4.
                        </span>
                    </div>
                    <input
                        id="frame-progress-bar-enabled"
                        name="progress_bar_enabled"
                        type="checkbox"
                        x-model="project.clipper_config.branding.progressBarEnabled"
                        @change="scheduleSaveProject()"
                        class="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                    >
                </div>

                <div
                    x-show="project.clipper_config.branding.progressBarEnabled"
                    x-cloak
                    class="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2"
                >
                    <label for="frame-progress-bar-color" class="text-[11px] font-semibold text-slate-300">
                        Warna Progress Bar
                    </label>
                    <input
                        id="frame-progress-bar-color"
                        name="progress_bar_color"
                        type="color"
                        x-model="project.clipper_config.branding.progressBarColor"
                        @input="scheduleSaveProject()"
                        class="h-7 w-9 rounded border-slate-700 bg-slate-900"
                    >
                </div>
            </div>
        </template>
    </div>

    <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-[11px] leading-relaxed text-slate-400">
        Seluruh preset layout, keyframe kamera, proporsi split-screen, kecepatan klip, dan progress bar otomatis tersimpan serta ter-render lewat <span class="font-mono text-indigo-300">renderPipeline</span>.
    </div>
</section>

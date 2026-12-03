<section aria-label="Multi-Track Timeline Editor" class="flex h-full min-h-0 flex-col bg-[#090E1A]">
    <!-- Timeline Toolbar -->
    <div class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0D1424] px-2.5 sm:px-3">
        <!-- Quick Cue & Cut Info -->
        <div class="flex min-w-0 items-center gap-1.5">
            <button
                type="button"
                @click="addSegmentAtPlayhead()"
                title="Tambah subtitle di posisi playhead"
                class="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white"
            >
                <span>+ Cue</span>
            </button>

            <button
                type="button"
                @click="splitActiveSegmentAtPlayhead()"
                :disabled="project.segments.length === 0"
                title="Bagi cue aktif di posisi playhead"
                class="inline-flex min-h-[28px] items-center rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
            >
                Bagi
            </button>

            <button
                type="button"
                x-show="selectedSegmentIndex !== null"
                x-cloak
                @click="selectedSegmentIndex !== null && removeSegment(selectedSegmentIndex)"
                class="inline-flex min-h-[28px] items-center rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20"
            >
                Hapus Cue
            </button>

            <div class="hidden items-center gap-1.5 pl-2 text-[11px] lg:flex">
                <span
                    class="rounded bg-slate-800/90 px-2 py-0.5 text-slate-300"
                    x-text="'Asli: ' + formatTime(duration || project.source_duration_seconds || 0)"
                ></span>
                <span
                    class="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300"
                    x-text="'Cut: ' + formatTime(analysis ? analysis.keptDuration : (project.cut_duration_seconds || 0))"
                ></span>
                <span
                    x-show="analysis"
                    class="rounded bg-indigo-500/15 px-2 py-0.5 font-semibold text-indigo-300"
                    x-text="'Hemat ' + (analysis ? analysis.savedPercent : 0) + '%'"
                ></span>
            </div>
        </div>

        <!-- Timeline Zoom -->
        <div class="flex shrink-0 items-center gap-1">
            <button
                type="button"
                @click="zoomOutTimeline()"
                aria-label="Perkecil timeline"
                class="inline-flex min-h-[26px] min-w-[26px] items-center justify-center rounded border border-slate-700 bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
                &minus;
            </button>

            <label for="nle-timeline-zoom" class="sr-only">Zoom Timeline</label>
            <input
                id="nle-timeline-zoom"
                name="timeline_zoom"
                type="range"
                min="1"
                max="10"
                step="0.5"
                x-model.number="timelineZoom"
                @input="scheduleWaveformRedraw()"
                class="hidden w-20 accent-indigo-500 sm:block"
            >

            <button
                type="button"
                @click="zoomInTimeline()"
                aria-label="Perbesar timeline"
                class="inline-flex min-h-[26px] min-w-[26px] items-center justify-center rounded border border-slate-700 bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
                +
            </button>

            <button
                type="button"
                @click="fitTimeline()"
                class="inline-flex min-h-[26px] items-center rounded border border-slate-700 bg-slate-800 px-2 text-[11px] font-semibold text-slate-300 hover:bg-slate-700 hover:text-white"
            >
                <span x-text="timelineZoom === 1 ? 'Fit' : timelineZoom + 'x'"></span>
            </button>
        </div>
    </div>

    <!-- Multi-Track Workspace -->
    <div class="flex min-h-0 flex-1 overflow-hidden">
        <!-- Left Track Header Gutter -->
        <div class="flex w-12 shrink-0 flex-col border-r border-slate-800 bg-[#0C1220] sm:w-24">
            <div class="flex h-6 items-center border-b border-slate-800 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span class="hidden sm:inline">Waktu</span>
                <span class="sm:hidden">T</span>
            </div>
            <div class="flex min-h-0 flex-1 flex-col justify-center border-b border-slate-800/80 px-1.5 sm:px-2.5">
                <span class="text-[11px] font-bold text-emerald-400">A1</span>
                <span class="hidden text-[10px] text-slate-400 sm:block">Audio &amp; Cut</span>
            </div>
            <div class="flex h-9 shrink-0 flex-col justify-center px-1.5 sm:h-11 sm:px-2.5">
                <span class="text-[11px] font-bold text-indigo-400">T1</span>
                <span class="hidden text-[10px] text-slate-400 sm:block">Subtitle</span>
            </div>
        </div>

        <!-- Horizontally Scrollable Tracks -->
        <div
            id="editor-timeline-scroll"
            class="nle-timeline-touch relative min-h-0 flex-1 overflow-x-auto overflow-y-hidden bg-[#070B14]"
        >
            <div
                class="relative flex h-full min-w-full flex-col"
                :style="'width:' + timelineTotalWidthPx + 'px'"
                @pointerdown="startTimelineScrub($event)"
                @pointermove="moveTimelineScrub($event)"
                @pointerup="endTimelineScrub($event)"
                @pointercancel="endTimelineScrub($event)"
            >
                <!-- Ruler -->
                <canvas
                    id="editor-timeline-ruler"
                    aria-hidden="true"
                    class="nle-scrub-target block h-6 w-full shrink-0 cursor-ew-resize"
                ></canvas>

                <!-- Track A1: Waveform + Auto Cut Region Overlay -->
                <div class="relative min-h-0 flex-1 border-b border-slate-800/80">
                    <canvas
                        id="editor-waveform-canvas"
                        @click="seekFromWaveform($event)"
                        aria-label="Waveform audio dan area potongan hening"
                        class="nle-scrub-target block h-full w-full cursor-pointer"
                    ></canvas>

                    <div
                        x-show="!hasActiveVideo && !isAnalyzingAudio"
                        class="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center"
                    >
                        <span class="text-[11px] text-slate-400">
                            Pilih video lokal untuk memvisualisasikan waveform audio &amp; area hening
                        </span>
                    </div>

                    <div
                        x-show="isAnalyzingAudio"
                        x-cloak
                        aria-busy="true"
                        class="absolute inset-0 flex items-center justify-center gap-2 bg-slate-950/85 backdrop-blur-[1px]"
                    >
                        <div class="flex items-end gap-1" aria-hidden="true">
                            <span class="h-3 w-1 animate-pulse rounded-full bg-indigo-500/80"></span>
                            <span class="h-6 w-1 animate-pulse rounded-full bg-emerald-400/80"></span>
                            <span class="h-4 w-1 animate-pulse rounded-full bg-indigo-400/80"></span>
                            <span class="h-7 w-1 animate-pulse rounded-full bg-emerald-500/80"></span>
                        </div>
                        <span class="text-xs font-medium text-slate-200">Menganalisis trek audio...</span>
                    </div>
                </div>

                <!-- Track T1: Subtitle Cue Blocks -->
                <div
                    class="relative h-9 shrink-0 overflow-hidden bg-[#0A0F1D] sm:h-11"
                    aria-label="Track klip subtitle"
                >
                    <template x-if="project.segments.length === 0">
                        <div class="flex h-full items-center px-3 text-[11px] text-slate-400">
                            Belum ada segmen subtitle di Track T1
                        </div>
                    </template>

                    <template x-for="(seg, idx) in project.segments" :key="'tl-' + idx">
                        <button
                            type="button"
                            @pointerdown.stop
                            @click.stop="selectSegmentFromTimeline(idx)"
                            :style="segmentBlockStyle(seg)"
                            :class="[
                                getSegmentIssue(idx)?.severity === 'error'
                                    ? 'border-rose-500 bg-rose-950/75 text-rose-100'
                                    : (selectedSegmentIndex === idx || (currentTime >= seg.start_seconds && currentTime <= seg.end_seconds)
                                        ? 'border-indigo-400 bg-indigo-600/85 text-white shadow-sm'
                                        : 'border-indigo-500/40 bg-indigo-950/80 text-indigo-100 hover:border-indigo-400 hover:bg-indigo-900/80')
                            ]"
                            class="absolute bottom-1 top-1 flex items-center overflow-hidden rounded border px-1.5 text-left text-[10px] font-medium transition sm:text-[11px]"
                            :title="'#' + (idx + 1) + ': ' + seg.text"
                        >
                            <span class="truncate" x-text="(idx + 1) + '. ' + seg.text"></span>
                        </button>
                    </template>
                </div>

                <!-- Vertical Playhead -->
                <div
                    class="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-indigo-400"
                    :style="'left:' + playheadLeftPx + 'px'"
                    aria-hidden="true"
                >
                    <div class="-ml-1.5 h-3 w-3.5 rounded-b-sm bg-indigo-400 shadow"></div>
                </div>
            </div>
        </div>
    </div>
</section>

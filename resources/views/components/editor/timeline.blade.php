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

            <button
                type="button"
                @click="setMarkIn()"
                :disabled="!hasActiveVideo"
                title="Tandai awal klip di playhead (I)"
                class="inline-flex min-h-[28px] items-center rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-40"
            >
                In
            </button>

            <button
                type="button"
                @click="setMarkOut()"
                :disabled="!hasActiveVideo"
                title="Tandai akhir klip di playhead (O)"
                class="inline-flex min-h-[28px] items-center rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-40"
            >
                Out
            </button>

            <span
                x-show="hasValidClipRange"
                x-cloak
                class="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200"
            >
                <span x-text="clipRangeDuration.toFixed(1) + 's'"></span>
                <button
                    type="button"
                    @click="clearClipRange()"
                    aria-label="Hapus tanda rentang klip"
                    class="ml-0.5 text-cyan-300 hover:text-white"
                >&times;</button>
            </span>

            <button
                type="button"
                @click="toggleRazorMode()"
                :aria-pressed="razorMode ? 'true' : 'false'"
                :class="razorMode
                    ? 'border-rose-400 bg-rose-500/25 text-rose-100 shadow-sm'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white'"
                title="Mode Razor: klik Track A1 untuk membelah video (C)"
                class="inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition"
            >
                <span>&#9986; Razor</span>
            </button>

            <button
                type="button"
                @click="addRazorCutAt()"
                :disabled="!hasActiveVideo"
                title="Belah timeline di posisi playhead"
                class="inline-flex min-h-[28px] items-center rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white disabled:opacity-40"
            >
                Belah
            </button>

            <span
                x-show="razorCutPoints.length > 0"
                x-cloak
                class="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-200"
            >
                <span x-text="razorCutPoints.length + ' cut'"></span>
                <button
                    type="button"
                    @click="clearRazorCuts()"
                    aria-label="Hapus semua titik potong Razor"
                    class="ml-0.5 text-rose-300 hover:text-white"
                >&times;</button>
            </span>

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
                <span
                    x-show="cueDragReadout"
                    x-text="cueDragReadout"
                    class="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200"
                ></span>
            </div>
        </div>

        <!-- Timeline Zoom & Snap -->
        <div class="flex shrink-0 items-center gap-1">
            <button
                type="button"
                @click="snapEnabled = !snapEnabled"
                :aria-pressed="snapEnabled ? 'true' : 'false'"
                :class="snapEnabled
                    ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-white'"
                class="inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition"
                title="Aktifkan/nonaktifkan Magnetic Snap saat geser subtitle"
            >
                <span
                    class="h-1.5 w-1.5 rounded-full"
                    :class="snapEnabled ? 'bg-amber-400' : 'bg-slate-500'"
                ></span>
                <span>Snap</span>
            </button>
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
                        :class="razorMode ? 'cursor-crosshair' : 'cursor-pointer'"
                        class="nle-scrub-target block h-full w-full"
                    ></canvas>

                    <!-- Selective Silence Keep/Cut Toggle Pills (Track A1) -->
                    <template x-if="baseAnalysis && baseAnalysis.silenceSegments.length > 0">
                        <div class="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                            <template x-for="(sil, sIdx) in baseAnalysis.silenceSegments" :key="'sil-' + sIdx">
                                <div
                                    x-show="silenceBlockWidthPx(sil) >= 26"
                                    :style="silenceBlockStyle(sil)"
                                    class="absolute bottom-0 top-0 flex items-end justify-center pb-1"
                                >
                                    <button
                                        type="button"
                                        @pointerdown.stop
                                        @click.stop="toggleSilenceRegion(sil)"
                                        :class="isSilenceKept(sil)
                                            ? 'border-amber-400/70 bg-amber-500/85 text-slate-950 hover:bg-amber-400'
                                            : 'border-rose-400/50 bg-rose-950/85 text-rose-200 hover:bg-rose-800/90'"
                                        class="pointer-events-auto rounded border px-1 py-0.5 text-[9px] font-semibold leading-none shadow-sm transition"
                                        :title="isSilenceKept(sil) ? 'Klik untuk potong hening ini' : 'Klik untuk mempertahankan bagian hening ini'"
                                        x-text="isSilenceKept(sil) ? 'Pertahankan' : 'Potong'"
                                    ></button>
                                </div>
                            </template>
                        </div>
                    </template>

                    <!-- Audio Energy Peak Markers (Track A1) -->
                    <template x-if="audioEnergyPeaks.length > 0">
                        <div class="pointer-events-none absolute inset-x-0 top-0 z-10 h-3">
                            <template x-for="(peak, pIdx) in audioEnergyPeaks" :key="'pk-' + pIdx">
                                <span
                                    class="absolute top-0.5 h-2 w-1.5 -translate-x-1/2 rounded-full bg-amber-400/90 shadow-sm"
                                    :style="'left:' + energyPeakLeftPx(peak.time) + 'px'"
                                    :title="'Puncak energi audio: ' + formatTime(peak.time)"
                                ></span>
                            </template>
                        </div>
                    </template>

                    <!-- Camera Reframe Keyframe Markers (Track A1) -->
                    <template x-if="activeReframeKeyframes.length > 0">
                        <div class="pointer-events-none absolute inset-x-0 top-0 z-20 h-4">
                            <template x-for="(kf, kIdx) in activeReframeKeyframes" :key="'kf-tl-' + kIdx">
                                <button
                                    type="button"
                                    @pointerdown.stop
                                    @click.stop="seekToCameraKeyframe(kf)"
                                    :style="'left:' + reframeKeyframeLeftPx(kf.time) + 'px'"
                                    :title="'Keyframe Kamera @ ' + formatTime(kf.time) + ' (X ' + Math.round(kf.cropX * 100) + '%, ' + kf.zoom.toFixed(1) + 'x)'"
                                    aria-label="Lompat ke keyframe kamera"
                                    class="pointer-events-auto absolute top-1 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border border-white/80 bg-violet-500 shadow transition hover:scale-125 hover:bg-violet-400"
                                ></button>
                            </template>
                        </div>
                    </template>

                    <!-- Bracket Rentang Mark In - Out (Track A1) -->
                    <div
                        x-show="hasValidClipRange"
                        x-cloak
                        :style="clipRangeStyle"
                        class="pointer-events-none absolute inset-y-0 z-10 border-x-2 border-cyan-400 bg-cyan-400/10"
                        aria-hidden="true"
                    >
                        <span class="rounded-br bg-cyan-500 px-1 py-0.5 font-mono text-[9px] font-bold text-slate-950">
                            IN&ndash;OUT
                        </span>
                    </div>

                    <!-- Sorotan Area Teks / Razor yang Dibuang (Track A1) -->
                    <template x-if="combinedExclusionRanges.length > 0">
                        <div class="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                            <template x-for="(ex, exIdx) in combinedExclusionRanges" :key="'ex-' + exIdx">
                                <div
                                    :style="exclusionBlockStyle(ex)"
                                    class="absolute inset-y-0 border-x border-rose-500/70 bg-rose-500/20"
                                ></div>
                            </template>
                        </div>
                    </template>

                    <!-- Wilayah & Titik Potongan Razor (Track A1) -->
                    <template x-if="razorRegions.length > 0">
                        <div class="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                            <template x-for="(reg, rIdx) in razorRegions" :key="'rz-' + rIdx">
                                <div
                                    x-show="razorRegionWidthPx(reg) >= 34"
                                    :style="exclusionBlockStyle(reg)"
                                    class="absolute inset-y-0 flex items-start justify-center pt-3.5"
                                >
                                    <button
                                        type="button"
                                        @pointerdown.stop
                                        @click.stop="toggleRazorRegionExcluded(reg)"
                                        :class="isRazorRegionExcluded(reg)
                                            ? 'border-rose-400 bg-rose-600/90 text-white hover:bg-rose-500'
                                            : 'border-slate-600 bg-slate-900/85 text-slate-200 hover:border-rose-400 hover:text-white'"
                                        class="pointer-events-auto rounded border px-1.5 py-0.5 text-[9px] font-semibold leading-none shadow-sm transition"
                                        x-text="isRazorRegionExcluded(reg) ? 'Dibuang' : 'Simpan'"
                                    ></button>
                                </div>
                            </template>
                        </div>
                    </template>

                    <template x-if="razorCutPoints.length > 0">
                        <div class="pointer-events-none absolute inset-0 z-20">
                            <template x-for="(pt, ptIdx) in razorCutPoints" :key="'rp-' + ptIdx">
                                <div
                                    :style="'left:' + razorPointLeftPx(pt) + 'px'"
                                    class="absolute bottom-0 top-0 w-px border-l border-dashed border-rose-400"
                                >
                                    <button
                                        type="button"
                                        @pointerdown.stop
                                        @click.stop="removeRazorCutPoint(pt)"
                                        title="Hapus titik potong Razor ini"
                                        aria-label="Hapus titik potong Razor"
                                        class="pointer-events-auto -ml-2 mt-0.5 flex h-3.5 w-4 items-center justify-center rounded bg-rose-600 font-mono text-[9px] font-bold text-white shadow hover:bg-rose-500"
                                    >&times;</button>
                                </div>
                            </template>
                        </div>
                    </template>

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
                        <div
                            :style="segmentBlockStyle(seg)"
                            @pointerdown.stop
                            @pointermove="moveCueDrag($event)"
                            @pointerup="endCueDrag($event)"
                            @pointercancel="endCueDrag($event)"
                            :class="[
                                selectedSegmentIndex === idx ? 'touch-none' : '',
                                cueDragIndex === idx ? 'z-10 shadow-lg ring-1 ring-amber-400' : '',
                                isSegmentExcluded(idx)
                                    ? 'line-through opacity-55 border-rose-500/70 bg-rose-950/60 text-rose-200'
                                    : (getSegmentIssue(idx)?.severity === 'error'
                                        ? 'border-rose-500 bg-rose-950/75 text-rose-100'
                                        : (selectedSegmentIndex === idx || (currentTime >= seg.start_seconds && currentTime <= seg.end_seconds)
                                            ? 'border-indigo-400 bg-indigo-600/85 text-white shadow-sm'
                                            : 'border-indigo-500/40 bg-indigo-950/80 text-indigo-100 hover:border-indigo-400 hover:bg-indigo-900/80'))
                            ]"
                            class="group absolute bottom-1 top-1 flex items-stretch overflow-hidden rounded border transition"
                        >
                            <button
                                type="button"
                                @pointerdown.stop="startCueDrag($event, idx, 'resize-start')"
                                aria-label="Geser awal waktu subtitle"
                                title="Drag kiri/kanan untuk trim awal subtitle"
                                class="w-1.5 shrink-0 touch-none cursor-ew-resize bg-white/10 opacity-75 transition hover:bg-amber-400/80 sm:w-2"
                            ></button>
                            <button
                                type="button"
                                @pointerdown.stop="startCueDrag($event, idx, 'move')"
                                @click.stop="handleCueClick(idx)"
                                class="min-w-0 flex-1 cursor-grab truncate px-1 text-left text-[10px] font-medium active:cursor-grabbing sm:px-1.5 sm:text-[11px]"
                                :title="'#' + (idx + 1) + ': ' + seg.text + ' (drag untuk geser)'"
                            >
                                <span x-text="(idx + 1) + '. ' + seg.text"></span>
                            </button>
                            <button
                                type="button"
                                @pointerdown.stop="startCueDrag($event, idx, 'resize-end')"
                                aria-label="Geser akhir waktu subtitle"
                                title="Drag kiri/kanan untuk trim akhir subtitle"
                                class="w-1.5 shrink-0 touch-none cursor-ew-resize bg-white/10 opacity-75 transition hover:bg-amber-400/80 sm:w-2"
                            ></button>
                        </div>
                    </template>
                </div>

                <!-- Magnetic Snap Guide -->
                <div
                    x-show="isDraggingCue && snapIndicatorLeftPx !== null"
                    class="pointer-events-none absolute bottom-0 top-0 z-20 w-px border-l border-dashed border-amber-400"
                    :style="'left:' + (snapIndicatorLeftPx ?? 0) + 'px'"
                    aria-hidden="true"
                ></div>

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

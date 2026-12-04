<div class="space-y-3 text-xs">
    <!-- Grid 6 Preset Layout Frame -->
    <div>
        <span class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
            Layout Frame (WYSIWYG Live)
        </span>
        <div class="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            @php
                $reframeModes = [
                    ['id' => 'original', 'label' => 'Asli'],
                    ['id' => '9:16-crop', 'label' => '9:16 Crop'],
                    ['id' => '9:16-blur', 'label' => '9:16 Blur'],
                    ['id' => '1:1-crop', 'label' => '1:1 Feed'],
                    ['id' => 'dual-speaker', 'label' => '2-Speaker'],
                    ['id' => 'dual-video', 'label' => 'Dual Video'],
                ];
            @endphp
            @foreach ($reframeModes as $modeItem)
                <button
                    type="button"
                    @click="setReframeMode('{{ $modeItem['id'] }}')"
                    :class="activeReframeMode === '{{ $modeItem['id'] }}'
                        ? 'border-indigo-400 bg-indigo-500/20 text-white shadow-sm'
                        : 'border-slate-700/80 bg-slate-950/75 text-slate-300 hover:border-slate-600 hover:text-white'"
                    class="inline-flex min-h-[34px] items-center justify-center rounded-lg border px-2 py-1 text-[11px] font-semibold transition"
                >
                    {{ $modeItem['label'] }}
                </button>
            @endforeach
        </div>
    </div>

    <div
        x-show="isDraggableReframeMode"
        x-cloak
        class="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] text-indigo-200"
    >
        Seret langsung video di Monitor untuk menggeser titik fokus kamera sebelum render.
    </div>

    <!-- Kontrol Kamera Tunggal & Keyframes (9:16 Crop / 1:1 Crop) -->
    <div
        x-show="activeReframeMode === '9:16-crop' || activeReframeMode === '1:1-crop'"
        x-cloak
        class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3"
    >
        <div class="flex items-center justify-between">
            <span class="text-[11px] font-semibold text-slate-200">Posisi &amp; Zoom Kamera</span>
            <div class="flex items-center gap-1">
                <button
                    type="button"
                    @click="applyReframeFocusPreset('single', 'left')"
                    class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:border-indigo-400 hover:text-white"
                >
                    Kiri
                </button>
                <button
                    type="button"
                    @click="applyReframeFocusPreset('single', 'center')"
                    class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:border-indigo-400 hover:text-white"
                >
                    Tengah
                </button>
                <button
                    type="button"
                    @click="applyReframeFocusPreset('single', 'right')"
                    class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:border-indigo-400 hover:text-white"
                >
                    Kanan
                </button>
                <button
                    type="button"
                    @click="applyReframeFocusPreset('single', 'reset')"
                    class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 hover:text-white"
                >
                    Reset
                </button>
            </div>
        </div>

        <div class="space-y-2">
            <div>
                <div class="flex justify-between text-[11px] text-slate-300">
                    <label for="reframe-single-x">Posisi Horizontal (X)</label>
                    <span class="font-mono text-indigo-300" x-text="Math.round(activeEvaluatedCamera.cropX * 100) + '%'"></span>
                </div>
                <input
                    id="reframe-single-x"
                    name="reframe_single_x"
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    :value="Math.round(activeEvaluatedCamera.cropX * 100)"
                    @input="setReframeCamera('single', { cropX: Number($event.target.value) / 100 })"
                    class="nle-slider mt-0.5 w-full accent-indigo-500"
                >
            </div>

            <div>
                <div class="flex justify-between text-[11px] text-slate-300">
                    <label for="reframe-single-y">Posisi Vertikal (Y)</label>
                    <span class="font-mono text-indigo-300" x-text="Math.round(activeEvaluatedCamera.cropY * 100) + '%'"></span>
                </div>
                <input
                    id="reframe-single-y"
                    name="reframe_single_y"
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    :value="Math.round(activeEvaluatedCamera.cropY * 100)"
                    @input="setReframeCamera('single', { cropY: Number($event.target.value) / 100 })"
                    class="nle-slider mt-0.5 w-full accent-indigo-500"
                >
            </div>

            <div>
                <div class="flex justify-between text-[11px] text-slate-300">
                    <label for="reframe-single-zoom">Zoom Kamera</label>
                    <span class="font-mono text-indigo-300" x-text="activeEvaluatedCamera.zoom.toFixed(2) + 'x'"></span>
                </div>
                <input
                    id="reframe-single-zoom"
                    name="reframe_single_zoom"
                    type="range"
                    min="1"
                    max="2.5"
                    step="0.05"
                    :value="activeEvaluatedCamera.zoom"
                    @input="setReframeCamera('single', { zoom: Number($event.target.value) })"
                    class="nle-slider mt-0.5 w-full accent-indigo-500"
                >
            </div>
        </div>

        <!-- Camera Keyframes Switch -->
        <div class="space-y-2 border-t border-slate-800/80 pt-2.5">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-semibold text-violet-300">Keyframe Perpindahan Kamera</span>
                <button
                    type="button"
                    x-show="activeReframeKeyframes.length > 0"
                    x-cloak
                    @click="clearCameraKeyframes()"
                    class="text-[10px] font-semibold text-rose-300 hover:text-rose-200"
                >
                    Hapus Semua
                </button>
            </div>

            <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <button
                    type="button"
                    @click="addCameraKeyframeAtPlayhead()"
                    :disabled="!hasActiveVideo"
                    class="rounded-md border border-violet-500/40 bg-violet-500/15 px-2 py-1 text-[10px] font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-40"
                >
                    + Keyframe
                </button>
                <button
                    type="button"
                    @click="addCameraKeyframeAtPlayhead('left')"
                    :disabled="!hasActiveVideo"
                    class="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-violet-400 disabled:opacity-40"
                >
                    + Kiri
                </button>
                <button
                    type="button"
                    @click="addCameraKeyframeAtPlayhead('center')"
                    :disabled="!hasActiveVideo"
                    class="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-violet-400 disabled:opacity-40"
                >
                    + Tengah
                </button>
                <button
                    type="button"
                    @click="addCameraKeyframeAtPlayhead('right')"
                    :disabled="!hasActiveVideo"
                    class="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-violet-400 disabled:opacity-40"
                >
                    + Kanan
                </button>
            </div>

            <template x-if="activeReframeKeyframes.length > 0">
                <ul class="max-h-32 space-y-1 overflow-y-auto pr-0.5">
                    <template x-for="(kf, kIdx) in activeReframeKeyframes" :key="'rkf-' + kIdx">
                        <li class="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1">
                            <button
                                type="button"
                                @click="seekToCameraKeyframe(kf)"
                                class="flex min-w-0 flex-1 items-center gap-2 text-left text-[11px] text-slate-200 hover:text-violet-300"
                            >
                                <span class="font-mono font-semibold text-violet-300" x-text="formatTime(kf.time)"></span>
                                <span class="truncate font-mono text-[10px] text-slate-400" x-text="'X ' + Math.round(kf.cropX * 100) + '% · ' + kf.zoom.toFixed(1) + 'x'"></span>
                            </button>
                            <button
                                type="button"
                                @click="removeCameraKeyframe(kIdx)"
                                aria-label="Hapus keyframe"
                                class="rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                            >
                                &times;
                            </button>
                        </li>
                    </template>
                </ul>
            </template>
        </div>
    </div>

    <!-- Kontrol Split-Screen (2-Speaker Podcast & Dual Video) -->
    <div
        x-show="isSplitReframeMode"
        x-cloak
        class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3"
    >
        <!-- Rasio Tinggi Panel Atas / Bawah -->
        <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-semibold text-slate-200">Proporsi Atas / Bawah</span>
                <div class="flex items-center gap-1">
                    <button
                        type="button"
                        @click="setReframeSplitRatio(0.5)"
                        :class="Math.abs(activeReframe.splitRatio - 0.5) < 0.02 ? 'border-indigo-400 bg-indigo-500/20 text-white' : 'border-slate-700 bg-slate-900 text-slate-300'"
                        class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                    >
                        50/50
                    </button>
                    <button
                        type="button"
                        @click="setReframeSplitRatio(0.6)"
                        :class="Math.abs(activeReframe.splitRatio - 0.6) < 0.02 ? 'border-indigo-400 bg-indigo-500/20 text-white' : 'border-slate-700 bg-slate-900 text-slate-300'"
                        class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                    >
                        60/40
                    </button>
                    <button
                        type="button"
                        @click="setReframeSplitRatio(0.4)"
                        :class="Math.abs(activeReframe.splitRatio - 0.4) < 0.02 ? 'border-indigo-400 bg-indigo-500/20 text-white' : 'border-slate-700 bg-slate-900 text-slate-300'"
                        class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                    >
                        40/60
                    </button>
                </div>
            </div>
            <label for="reframe-split-ratio" class="sr-only">Rasio panel split-screen</label>
            <input
                id="reframe-split-ratio"
                name="reframe_split_ratio"
                type="range"
                min="0.3"
                max="0.7"
                step="0.05"
                :value="activeReframe.splitRatio"
                @input="setReframeSplitRatio($event.target.value)"
                class="nle-slider w-full accent-indigo-500"
            >
        </div>

        <!-- Kamera Atas -->
        <div class="space-y-1.5 border-t border-slate-800/80 pt-2">
            <div class="flex items-center justify-between gap-1">
                <span class="text-[11px] font-semibold text-cyan-300">Kamera Atas</span>
                <div class="flex items-center gap-1">
                    <button type="button" @click="applyReframeFocusPreset('top', 'left')" class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400 hover:text-white">Kiri</button>
                    <button type="button" @click="applyReframeFocusPreset('top', 'center')" class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400 hover:text-white">Tengah</button>
                    <button type="button" @click="applyReframeFocusPreset('top', 'right')" class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400 hover:text-white">Kanan</button>
                    <button type="button" @click="applyReframeFocusPreset('top', 'reset')" class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-white">Reset</button>
                </div>
            </div>
            <div class="flex items-center justify-between text-[11px] text-slate-300">
                <label for="reframe-top-zoom">Zoom Atas</label>
                <span class="font-mono text-cyan-300" x-text="activeReframe.topCamera.zoom.toFixed(2) + 'x'"></span>
            </div>
            <input
                id="reframe-top-zoom"
                name="reframe_top_zoom"
                type="range"
                min="1"
                max="2.5"
                step="0.05"
                :value="activeReframe.topCamera.zoom"
                @input="setReframeCamera('top', { zoom: Number($event.target.value) })"
                class="nle-slider w-full accent-cyan-400"
            >
        </div>

        <!-- Kamera Bawah -->
        <div class="space-y-1.5 border-t border-slate-800/80 pt-2">
            <div class="flex items-center justify-between gap-1">
                <span class="text-[11px] font-semibold text-emerald-300">Kamera Bawah</span>
                <div class="flex items-center gap-1">
                    <button type="button" @click="applyReframeFocusPreset('bottom', 'left')" class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-emerald-400 hover:text-white">Kiri</button>
                    <button type="button" @click="applyReframeFocusPreset('bottom', 'center')" class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-emerald-400 hover:text-white">Tengah</button>
                    <button type="button" @click="applyReframeFocusPreset('bottom', 'right')" class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-emerald-400 hover:text-white">Kanan</button>
                    <button type="button" @click="applyReframeFocusPreset('bottom', 'reset')" class="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-white">Reset</button>
                </div>
            </div>
            <div class="flex items-center justify-between text-[11px] text-slate-300">
                <label for="reframe-bottom-zoom">Zoom Bawah</label>
                <span class="font-mono text-emerald-300" x-text="activeReframe.bottomCamera.zoom.toFixed(2) + 'x'"></span>
            </div>
            <input
                id="reframe-bottom-zoom"
                name="reframe_bottom_zoom"
                type="range"
                min="1"
                max="2.5"
                step="0.05"
                :value="activeReframe.bottomCamera.zoom"
                @input="setReframeCamera('bottom', { zoom: Number($event.target.value) })"
                class="nle-slider w-full accent-emerald-400"
            >

            <button
                type="button"
                x-show="activeReframeMode === 'dual-speaker'"
                @click="swapSplitCameras()"
                class="mt-1 inline-flex w-full items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-indigo-400 hover:text-white"
            >
                Tukar Kamera Atas &harr; Bawah
            </button>
        </div>

        <!-- Video Kedua (Dual-Video Retention Split) -->
        <div
            x-show="activeReframeMode === 'dual-video'"
            x-cloak
            class="space-y-2 border-t border-slate-800/80 pt-2.5"
        >
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-semibold text-amber-300">Video ke-2 (Panel Bawah)</span>
                <button
                    type="button"
                    x-show="secondaryVideoFile"
                    x-cloak
                    @click="clearSecondaryVideo()"
                    class="text-[10px] font-semibold text-rose-300 hover:text-rose-200"
                >
                    Hapus Video 2
                </button>
            </div>

            <label
                for="reframe-secondary-video-input"
                class="inline-flex min-h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/20"
            >
                <span x-text="secondaryVideoFile ? 'Ganti Video Gameplay / B-Roll' : 'Pilih Video Gameplay / B-Roll'"></span>
                <input
                    id="reframe-secondary-video-input"
                    name="reframe_secondary_video"
                    type="file"
                    accept="video/*"
                    class="sr-only"
                    @change="handleSecondaryVideoInput($event)"
                >
            </label>

            <div
                x-show="secondaryVideoFile"
                x-cloak
                class="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2 py-1 text-[10px] text-slate-300"
            >
                <span class="truncate font-medium text-white" x-text="secondaryVideoFilename"></span>
                <span class="shrink-0 font-mono text-amber-300" x-text="secondaryVideoWidth + '×' + secondaryVideoHeight"></span>
            </div>
        </div>
    </div>
</div>

<x-app-layout>
    @push('scripts')
        @vite(['resources/ts/editor.ts'])
    @endpush

    <script type="application/json" id="autocutsub-project-data">@json($projectPayload)</script>
    <script type="application/json" id="autocutsub-presets-data">@json($presets)</script>

    <div
        id="autocutsub-editor-root"
        x-data="autoCutSubEditor()"
        data-project-id="{{ $project->id }}"
        data-save-project-url="{{ route('api.projects.update', $project) }}"
        data-sync-segments-url="{{ route('api.projects.segments.sync', $project) }}"
        data-transcribe-url="{{ route('api.transcribe') }}"
        data-presets-url="{{ route('api.style-presets.index') }}"
        data-export-srt-url="{{ route('projects.export.srt', $project) }}"
        class="min-h-screen bg-slate-950 text-slate-100"
    >
        <!-- Top Studio Toolbar -->
        <div class="border-b border-slate-800 bg-slate-900/90">
            <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
                <div class="flex flex-wrap items-center gap-3">
                    <a href="{{ route('dashboard') }}" class="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700">
                        &larr; Dasbor
                    </a>
                    <input
                        type="text"
                        x-model="project.title"
                        @input="scheduleSaveProject()"
                        class="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-semibold text-white focus:border-indigo-500 focus:ring-indigo-500"
                        aria-label="Judul Proyek"
                    >
                    <span class="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300" x-text="'Status: ' + project.status"></span>
                    <span class="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300" x-text="'Sumber: ' + project.transcription_source"></span>
                </div>

                <div class="flex flex-wrap items-center gap-2.5">
                    <span
                        class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                        :class="crossOriginIsolated ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border border-amber-500/30 bg-amber-500/10 text-amber-300'"
                    >
                        <span class="h-2 w-2 rounded-full" :class="crossOriginIsolated ? 'bg-emerald-400' : 'bg-amber-400'"></span>
                        <span x-text="crossOriginIsolated ? 'COOP/COEP Aktif (MT)' : 'Mode Single-Thread'"></span>
                    </span>

                    <label
                        x-show="crossOriginIsolated"
                        class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-[11px] font-medium text-slate-300"
                        title="Default memakai Single-Thread stabil; aktifkan hanya untuk mencoba Multi-Thread eksperimental"
                    >
                        <input
                            type="checkbox"
                            x-model="useMultiThreadFfmpeg"
                            @change="toggleFfmpegMode()"
                            class="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                        >
                        <span x-text="useMultiThreadFfmpeg ? 'Engine FFmpeg: MT Eksperimental' : 'Engine FFmpeg: Stabil (ST)'"></span>
                    </label>

                    <span class="text-xs text-slate-400" x-text="saveStatusText"></span>

                    <button
                        type="button"
                        @click="exportSrt()"
                        class="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-700"
                    >
                        Unduh .SRT
                    </button>

                    <button
                        type="button"
                        @click="burnInMp4()"
                        :disabled="isBurning || !hasActiveVideo || project.segments.length === 0"
                        class="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <span x-show="!isBurning">Export Burn-in MP4</span>
                        <span x-show="isBurning" x-text="'Rendering ' + burnProgress + '%'"></span>
                    </button>
                </div>
            </div>
        </div>

        <div class="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
            <!-- Alerts -->
            <div x-show="errorMessage" x-cloak class="flex items-center justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                <span x-text="errorMessage"></span>
                <div class="flex items-center gap-2">
                    <button
                        x-show="offerManualLocalFallback"
                        type="button"
                        @click="runManualLocalFallback()"
                        class="rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                    >
                        Jalankan Whisper Lokal
                    </button>
                    <button type="button" @click="errorMessage = ''" class="text-xs font-semibold text-rose-300 hover:text-white">Tutup</button>
                </div>
            </div>

            <div x-show="successMessage" x-cloak class="flex items-center justify-between gap-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                <span x-text="successMessage"></span>
                <button type="button" @click="successMessage = ''" class="text-xs font-semibold text-emerald-300 hover:text-white">Tutup</button>
            </div>

            <div x-show="fallbackNotice" x-cloak class="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                <span class="font-semibold">Fallback Otomatis Aktif:</span>
                <span x-text="fallbackNotice"></span>
            </div>

            @if (session('status'))
                <div class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                    {{ session('status') }}
                </div>
            @endif

            <div class="grid gap-6 lg:grid-cols-12">
                <!-- Kolom Kiri: Preview Video + Overlay Subtitle + Langkah 1 Auto Cut No Voice -->
                <div class="space-y-6 lg:col-span-7">
                    <!-- Video Player & Dropzone -->
                    <section class="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
                        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2">
                                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Preview Video</span>
                                <span class="text-xs text-slate-500" x-text="project.source_filename || 'Belum ada video lokal'"></span>
                            </div>

                            <div class="flex items-center gap-2">
                                <template x-if="cutUrl">
                                    <div class="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
                                        <button
                                            type="button"
                                            @click="switchPreviewMode('original')"
                                            :class="previewMode === 'original' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'"
                                            class="rounded-md px-2.5 py-1 font-medium transition"
                                        >
                                            Asli
                                        </button>
                                        <button
                                            type="button"
                                            @click="switchPreviewMode('cut')"
                                            :class="previewMode === 'cut' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'"
                                            class="rounded-md px-2.5 py-1 font-medium transition"
                                        >
                                            Hasil Auto Cut
                                        </button>
                                    </div>
                                </template>

                                <label class="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700">
                                    <span x-text="hasActiveVideo ? 'Ganti Video' : 'Pilih Video'"></span>
                                    <input type="file" accept="video/*" class="hidden" @change="handleFileInput($event)">
                                </label>
                            </div>
                        </div>

                        <!-- Dropzone saat belum ada file video -->
                        <div
                            x-show="!hasActiveVideo"
                            @dragover.prevent="dragOver = true"
                            @dragleave.prevent="dragOver = false"
                            @drop.prevent="handleDrop($event)"
                            :class="dragOver ? 'border-indigo-400 bg-indigo-500/10' : 'border-slate-700 bg-slate-950/70'"
                            class="flex min-h-[280px] flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition"
                        >
                            <p class="text-sm font-semibold text-white">Tarik &amp; Lepas Video Lokal ke Sini</p>
                            <p class="mt-1.5 max-w-md text-xs text-slate-400">
                                Video diproses 100% di browser Anda tanpa upload ke server Shared Hosting.
                                <template x-if="project.segments.length > 0">
                                    <span class="mt-1 block text-indigo-300">Riwayat subtitle sudah dimuat; pilih video terkait jika ingin re-proses atau burn-in MP4.</span>
                                </template>
                            </p>
                            <label class="mt-4 cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500">
                                Pilih Berkas Video
                                <input type="file" accept="video/*" class="hidden" @change="handleFileInput($event)">
                            </label>
                        </div>

                        <!-- Video Player + Live Subtitle Overlay -->
                        <div x-show="hasActiveVideo" x-cloak class="relative overflow-hidden rounded-xl bg-black">
                            <video
                                id="editor-video-player"
                                x-ref="videoPlayer"
                                :src="activeVideoUrl"
                                controls
                                playsinline
                                @loadedmetadata="onVideoLoadedMetadata($el)"
                                @timeupdate="onVideoTimeUpdate($el)"
                                class="max-h-[420px] w-full object-contain"
                            ></video>

                            <div
                                x-show="activeSubtitleText !== ''"
                                class="pointer-events-none absolute inset-x-4 bottom-12 top-4 flex justify-center"
                                :class="overlayContainerPositionClass"
                            >
                                <span
                                    x-text="activeSubtitleText"
                                    :style="subtitleOverlayStyle"
                                    class="max-w-[90%] whitespace-pre-line rounded px-2.5 py-1 text-center leading-snug"
                                ></span>
                            </div>
                        </div>

                        <!-- Burn-in Progress -->
                        <div x-show="isBurning" x-cloak class="mt-3 space-y-1">
                            <div class="flex justify-between text-xs text-indigo-300">
                                <span x-text="burnStatus || 'Merender burn-in subtitle MP4 di browser (FFmpeg.wasm)...'"></span>
                                <span x-text="burnProgress + '%'"></span>
                            </div>
                            <div class="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                                <div class="h-full bg-indigo-500 transition-all" :style="'width:' + burnProgress + '%'"></div>
                            </div>
                        </div>
                    </section>

                    <!-- Langkah 1: Auto Cut No Voice -->
                    <section id="editor-autocut-panel" class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
                        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                            <div>
                                <span class="text-xs font-semibold uppercase tracking-wider text-emerald-400">Langkah 1</span>
                                <h3 class="text-base font-semibold text-white">Auto Cut No Voice (100% Client-Side)</h3>
                            </div>
                            <div class="flex flex-wrap items-center gap-2 text-xs">
                                <span class="rounded bg-slate-800 px-2 py-1 text-slate-300" x-text="'Asli: ' + formatTime(duration || project.source_duration_seconds || 0)"></span>
                                <span class="rounded bg-emerald-500/15 px-2 py-1 text-emerald-300" x-text="'Cut: ' + formatTime(analysis ? analysis.keptDuration : (project.cut_duration_seconds || 0))"></span>
                                <span class="rounded bg-indigo-500/15 px-2 py-1 text-indigo-300" x-text="'Hemat: ' + (analysis ? analysis.savedPercent : 0) + '%'"></span>
                            </div>
                        </div>

                        <!-- Waveform Canvas -->
                        <div class="space-y-1.5">
                            <div class="flex items-center justify-between text-xs text-slate-400">
                                <span>Waveform Audio (Hijau = Suara, Merah = Hening akan dipotong)</span>
                                <span x-show="isAnalyzingAudio" class="text-indigo-300">Menganalisis audio...</span>
                            </div>
                            <canvas
                                id="editor-waveform-canvas"
                                @click="seekFromWaveform($event)"
                                class="h-24 w-full cursor-pointer rounded-xl border border-slate-800 bg-slate-950"
                            ></canvas>
                        </div>

                        <!-- Parameter Sliders -->
                        <div class="grid gap-4 sm:grid-cols-3">
                            <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                                <div class="flex justify-between text-xs">
                                    <span class="font-medium text-slate-300">Threshold Volume</span>
                                    <span class="font-mono text-emerald-300" x-text="project.cut_settings.thresholdDb + ' dB'"></span>
                                </div>
                                <input
                                    type="range"
                                    min="-60"
                                    max="-10"
                                    step="1"
                                    x-model.number="project.cut_settings.thresholdDb"
                                    @input="reanalyzeSilence()"
                                    class="mt-2 w-full accent-emerald-500"
                                >
                            </div>

                            <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                                <div class="flex justify-between text-xs">
                                    <span class="font-medium text-slate-300">Durasi Hening Min</span>
                                    <span class="font-mono text-emerald-300" x-text="project.cut_settings.minSilenceMs + ' ms'"></span>
                                </div>
                                <input
                                    type="range"
                                    min="150"
                                    max="2000"
                                    step="50"
                                    x-model.number="project.cut_settings.minSilenceMs"
                                    @input="reanalyzeSilence()"
                                    class="mt-2 w-full accent-emerald-500"
                                >
                            </div>

                            <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                                <div class="flex justify-between text-xs">
                                    <span class="font-medium text-slate-300">Padding Ujung Kata</span>
                                    <span class="font-mono text-emerald-300" x-text="project.cut_settings.paddingMs + ' ms'"></span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="500"
                                    step="20"
                                    x-model.number="project.cut_settings.paddingMs"
                                    @input="reanalyzeSilence()"
                                    class="mt-2 w-full accent-emerald-500"
                                >
                            </div>
                        </div>

                        <div x-show="isCutting" x-cloak class="space-y-1">
                            <div class="flex justify-between text-xs text-emerald-300">
                                <span x-text="cutStatus || 'Memotong &amp; menggabungkan segmen video via FFmpeg.wasm...'"></span>
                                <span x-text="cutProgress + '%'"></span>
                            </div>
                            <div class="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                                <div class="h-full bg-emerald-500 transition-all" :style="'width:' + cutProgress + '%'"></div>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                @click="runAutoCut()"
                                :disabled="isCutting || !hasActiveVideo"
                                class="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <span x-show="!isCutting">Jalankan Auto Cut No Voice</span>
                                <span x-show="isCutting" x-text="'Memotong ' + cutProgress + '%'"></span>
                            </button>

                            <button
                                type="button"
                                @click="skipAutoCut()"
                                :disabled="isCutting || !hasActiveVideo"
                                class="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                Lewati Cut (Pakai Video Asli)
                            </button>

                            <span class="text-xs text-slate-400" x-show="analysis" x-text="analysis ? (analysis.speechSegments.length + ' klip suara dipertahankan') : ''"></span>
                        </div>
                    </section>
                </div>

                <!-- Kolom Kanan: Langkah 2 Auto Subtitle Hybrid + Langkah 3 Editor Segmen & Gaya -->
                <div class="space-y-6 lg:col-span-5">
                    <!-- Langkah 2: Auto Subtitle Hybrid -->
                    <section id="editor-subtitle-panel" class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
                        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
                            <div>
                                <span class="text-xs font-semibold uppercase tracking-wider text-indigo-400">Langkah 2</span>
                                <h3 class="text-base font-semibold text-white">Auto Subtitle Hybrid</h3>
                            </div>
                            <span class="rounded bg-slate-800 px-2.5 py-1 text-xs text-slate-300" x-text="project.segments.length + ' segmen'"></span>
                        </div>

                        <div class="grid gap-3 sm:grid-cols-3">
                            <div>
                                <label class="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Bahasa</label>
                                <select
                                    x-model="project.language"
                                    @change="scheduleSaveProject()"
                                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
                                >
                                    <option value="id">Indonesia (id)</option>
                                    <option value="en">English (en)</option>
                                    <option value="ms">Melayu (ms)</option>
                                    <option value="auto">Otomatis</option>
                                </select>
                            </div>

                            <div>
                                <label class="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Mode</label>
                                <select
                                    x-model="project.transcription_mode"
                                    @change="scheduleSaveProject()"
                                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
                                >
                                    <option value="auto">Auto Hybrid</option>
                                    <option value="api">Khusus Groq API</option>
                                    <option value="local">Khusus Lokal</option>
                                </select>
                            </div>

                            <div>
                                <label class="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Model Lokal</label>
                                <select
                                    x-model="project.local_model"
                                    @change="scheduleSaveProject()"
                                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
                                >
                                    <option value="whisper-small">whisper-small (Akurat)</option>
                                    <option value="whisper-base">whisper-base (Ringan)</option>
                                </select>
                            </div>
                        </div>

                        <div x-show="isTranscribing" x-cloak class="space-y-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3">
                            <div class="flex justify-between text-xs text-indigo-200">
                                <span x-text="transcribeStatus"></span>
                                <span x-text="transcribeProgress + '%'"></span>
                            </div>
                            <div class="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                                <div class="h-full bg-indigo-500 transition-all" :style="'width:' + transcribeProgress + '%'"></div>
                            </div>
                        </div>

                        <div class="flex items-center justify-between gap-3">
                            <button
                                type="button"
                                @click="runAutoSubtitle()"
                                :disabled="isTranscribing || !hasActiveVideo"
                                class="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <span x-show="!isTranscribing">Buat Subtitle Otomatis (Dari Video Aktif)</span>
                                <span x-show="isTranscribing">Memproses Transkripsi...</span>
                            </button>
                        </div>
                        <p class="text-[11px] text-slate-400" x-show="hasActiveVideo && !canTranscribe">
                            Jalankan Auto Cut atau klik "Lewati Cut" di Langkah 1 agar subtitle sinkron 100%.
                        </p>
                    </section>

                    <!-- Langkah 3: Editor Segmen Subtitle -->
                    <section class="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
                        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                            <div>
                                <span class="text-xs font-semibold uppercase tracking-wider text-indigo-400">Langkah 3</span>
                                <h3 class="text-base font-semibold text-white">Editor Segmen Subtitle</h3>
                            </div>

                            <div class="flex items-center gap-1.5">
                                <button type="button" @click="addSegment()" class="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700">
                                    + Segmen
                                </button>
                                <button type="button" @click="sortSegments()" class="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700">
                                    Urutkan
                                </button>
                                <button type="button" @click="syncSegmentsNow()" class="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500">
                                    Simpan
                                </button>
                            </div>
                        </div>

                        <div id="editor-segments-mount" class="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                            <template x-if="project.segments.length === 0">
                                <p class="py-6 text-center text-xs text-slate-400">
                                    Belum ada segmen subtitle. Jalankan Auto Subtitle atau klik "+ Segmen".
                                </p>
                            </template>

                            <template x-for="(seg, idx) in project.segments" :key="idx">
                                <div
                                    :class="currentTime >= seg.start_seconds && currentTime <= seg.end_seconds ? 'border-indigo-500 bg-indigo-950/30' : 'border-slate-800 bg-slate-950/70'"
                                    class="space-y-2 rounded-xl border p-3 text-xs transition"
                                >
                                    <div class="flex flex-wrap items-center justify-between gap-2">
                                        <button
                                            type="button"
                                            @click="seekToSegment(seg)"
                                            class="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300 hover:bg-slate-700"
                                            x-text="'#' + (idx + 1)"
                                        ></button>

                                        <div class="flex items-center gap-1.5">
                                            <input
                                                type="number"
                                                step="0.1"
                                                min="0"
                                                x-model.number="seg.start_seconds"
                                                @input="scheduleSyncSegments()"
                                                class="w-20 rounded border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-100"
                                                aria-label="Mulai (detik)"
                                            >
                                            <span class="text-slate-500">&rarr;</span>
                                            <input
                                                type="number"
                                                step="0.1"
                                                min="0"
                                                x-model.number="seg.end_seconds"
                                                @input="scheduleSyncSegments()"
                                                class="w-20 rounded border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-100"
                                                aria-label="Selesai (detik)"
                                            >
                                            <button
                                                type="button"
                                                @click="removeSegment(idx)"
                                                class="rounded bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/30"
                                            >
                                                Hapus
                                            </button>
                                        </div>
                                    </div>

                                    <textarea
                                        rows="2"
                                        x-model="seg.text"
                                        @input="scheduleSyncSegments()"
                                        class="block w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
                                    ></textarea>
                                </div>
                            </template>
                        </div>
                    </section>

                    <!-- Pengaturan Gaya Subtitle & Preset -->
                    <section id="editor-style-mount" class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
                        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
                            <h3 class="text-sm font-semibold text-white">Gaya Subtitle &amp; Preset</h3>
                            <span class="text-xs text-slate-400" x-text="presets.length + ' preset tersimpan'"></span>
                        </div>

                        <!-- Preset Chips -->
                        <div class="flex flex-wrap gap-2" x-show="presets.length > 0">
                            <template x-for="preset in presets" :key="preset.id">
                                <div class="inline-flex items-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950 text-xs">
                                    <button
                                        type="button"
                                        @click="applySavedPreset(preset)"
                                        class="px-2.5 py-1 font-medium text-slate-200 hover:bg-slate-800"
                                        x-text="preset.name"
                                    ></button>
                                    <button
                                        type="button"
                                        @click="deletePreset(preset.id)"
                                        class="border-l border-slate-800 px-2 py-1 text-rose-400 hover:bg-rose-500/20"
                                        title="Hapus preset"
                                    >
                                        &times;
                                    </button>
                                </div>
                            </template>
                        </div>

                        <!-- Controls Gaya -->
                        <div class="grid grid-cols-2 gap-3 text-xs">
                            <div>
                                <label class="block text-[11px] font-semibold text-slate-400">Font</label>
                                <select
                                    x-model="project.style_preset.fontFamily"
                                    @change="scheduleSaveProject()"
                                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100"
                                >
                                    <option value="Poppins">Poppins</option>
                                    <option value="Lato">Lato</option>
                                </select>
                            </div>

                            <div>
                                <label class="block text-[11px] font-semibold text-slate-400">Posisi</label>
                                <select
                                    x-model="project.style_preset.position"
                                    @change="scheduleSaveProject()"
                                    class="mt-1 block w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100"
                                >
                                    <option value="bottom">Bawah</option>
                                    <option value="middle">Tengah</option>
                                    <option value="top">Atas</option>
                                </select>
                            </div>

                            <div>
                                <label class="flex justify-between text-[11px] font-semibold text-slate-400">
                                    <span>Ukuran Font</span>
                                    <span x-text="project.style_preset.fontSize + 'px'"></span>
                                </label>
                                <input
                                    type="range"
                                    min="14"
                                    max="64"
                                    x-model.number="project.style_preset.fontSize"
                                    @input="scheduleSaveProject()"
                                    class="mt-1.5 w-full accent-indigo-500"
                                >
                            </div>

                            <div>
                                <label class="flex justify-between text-[11px] font-semibold text-slate-400">
                                    <span>Margin Vertikal</span>
                                    <span x-text="project.style_preset.marginV + 'px'"></span>
                                </label>
                                <input
                                    type="range"
                                    min="10"
                                    max="140"
                                    x-model.number="project.style_preset.marginV"
                                    @input="scheduleSaveProject()"
                                    class="mt-1.5 w-full accent-indigo-500"
                                >
                            </div>

                            <div>
                                <label class="flex justify-between text-[11px] font-semibold text-slate-400">
                                    <span>Tebal Outline</span>
                                    <span x-text="project.style_preset.outlineWidth + 'px'"></span>
                                </label>
                                <input
                                    type="range"
                                    min="0"
                                    max="8"
                                    x-model.number="project.style_preset.outlineWidth"
                                    @input="scheduleSaveProject()"
                                    class="mt-1.5 w-full accent-indigo-500"
                                >
                            </div>

                            <div>
                                <label class="flex justify-between text-[11px] font-semibold text-slate-400">
                                    <span>Opasitas Latar</span>
                                    <span x-text="Math.round(project.style_preset.backgroundOpacity * 100) + '%'"></span>
                                </label>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.05"
                                    x-model.number="project.style_preset.backgroundOpacity"
                                    @input="scheduleSaveProject()"
                                    class="mt-1.5 w-full accent-indigo-500"
                                >
                            </div>

                            <div class="flex items-center gap-3">
                                <label class="text-[11px] font-semibold text-slate-400">Teks</label>
                                <input type="color" x-model="project.style_preset.primaryColor" @input="scheduleSaveProject()" class="h-7 w-10 rounded border-slate-700 bg-slate-950">
                                <label class="text-[11px] font-semibold text-slate-400">Outline</label>
                                <input type="color" x-model="project.style_preset.outlineColor" @input="scheduleSaveProject()" class="h-7 w-10 rounded border-slate-700 bg-slate-950">
                            </div>

                            <div class="flex items-center gap-3">
                                <label class="text-[11px] font-semibold text-slate-400">Latar</label>
                                <input type="color" x-model="project.style_preset.backgroundColor" @input="scheduleSaveProject()" class="h-7 w-10 rounded border-slate-700 bg-slate-950">
                            </div>

                            <label class="inline-flex items-center gap-2 text-slate-300">
                                <input type="checkbox" x-model="project.style_preset.bold" @change="scheduleSaveProject()" class="rounded border-slate-700 bg-slate-950 text-indigo-600">
                                <span>Tebal (Bold)</span>
                            </label>

                            <label class="inline-flex items-center gap-2 text-slate-300">
                                <input type="checkbox" x-model="project.style_preset.uppercase" @change="scheduleSaveProject()" class="rounded border-slate-700 bg-slate-950 text-indigo-600">
                                <span>Huruf Kapital</span>
                            </label>
                        </div>

                        <!-- Simpan Preset Baru -->
                        <div class="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
                            <input
                                type="text"
                                x-model="newPresetName"
                                placeholder="Nama preset baru (mis. Podcast Kuning)"
                                class="flex-1 rounded-lg border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100"
                            >
                            <button
                                type="button"
                                @click="saveNewPreset()"
                                class="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                            >
                                Simpan Preset
                            </button>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    </div>
</x-app-layout>

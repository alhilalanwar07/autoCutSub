<section class="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 flex-wrap items-center gap-2">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-300">Preview Video</h2>
            <span
                class="max-w-xs truncate text-xs text-slate-400"
                x-text="project.source_filename || 'Belum ada video lokal'"
            ></span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
            <template x-if="cutUrl">
                <div class="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
                    <button
                        type="button"
                        @click="switchPreviewMode('original')"
                        :class="previewMode === 'original' ? 'bg-slate-700 text-white' : 'text-slate-300 hover:text-white'"
                        class="min-h-[36px] rounded-md px-3 py-1 font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[28px]"
                    >
                        Asli
                    </button>
                    <button
                        type="button"
                        @click="switchPreviewMode('cut')"
                        :class="previewMode === 'cut' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'"
                        class="min-h-[36px] rounded-md px-3 py-1 font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:min-h-[28px]"
                    >
                        Hasil Auto Cut
                    </button>
                </div>
            </template>

            <label
                for="editor-video-file-header"
                class="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-within:ring-2 focus-within:ring-indigo-400 sm:min-h-[32px]"
            >
                <span x-text="hasActiveVideo ? 'Ganti Video' : 'Pilih Video'"></span>
                <input
                    id="editor-video-file-header"
                    name="video_file_header"
                    type="file"
                    accept="video/*"
                    class="sr-only"
                    @change="handleFileInput($event)"
                >
            </label>
        </div>
    </div>

    <!-- Locked aspect-video stage untuk menjaga CLS = 0 -->
    <div class="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
        <!-- Dropzone saat belum ada file video -->
        <div
            x-show="!hasActiveVideo"
            @dragover.prevent="dragOver = true"
            @dragleave.prevent="dragOver = false"
            @drop.prevent="handleDrop($event)"
            :class="dragOver ? 'border-indigo-400 bg-indigo-500/10' : 'border-slate-700 bg-slate-950/90'"
            class="flex h-full w-full flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition"
        >
            <p class="text-sm font-semibold text-white">Tarik &amp; Lepas Video Lokal ke Sini</p>
            <p class="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
                Video diproses 100% di browser Anda tanpa upload ke server Shared Hosting.
                <template x-if="project.segments.length > 0">
                    <span class="mt-1 block text-indigo-300">
                        Riwayat subtitle sudah dimuat; pilih video terkait jika ingin re-proses atau burn-in MP4.
                    </span>
                </template>
            </p>
            <label
                for="editor-video-file-dropzone"
                class="mt-4 inline-flex min-h-[44px] cursor-pointer items-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 focus-within:ring-2 focus-within:ring-indigo-300"
            >
                <span>Pilih Berkas Video</span>
                <input
                    id="editor-video-file-dropzone"
                    name="video_file_dropzone"
                    type="file"
                    accept="video/*"
                    class="sr-only"
                    @change="handleFileInput($event)"
                >
            </label>
        </div>

        <!-- Video Player + Live Subtitle Overlay -->
        <div x-show="hasActiveVideo" x-cloak class="relative h-full w-full">
            <video
                id="editor-video-player"
                x-ref="videoPlayer"
                :src="activeVideoUrl"
                controls
                playsinline
                @loadedmetadata="onVideoLoadedMetadata($el)"
                @timeupdate="onVideoTimeUpdate($el)"
                class="h-full w-full object-contain"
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
    </div>

    <!-- Burn-in Progress -->
    <div x-show="isBurning" x-cloak class="mt-3 space-y-1.5">
        <div class="flex justify-between text-xs text-indigo-300">
            <span x-text="burnStatus || 'Merender burn-in subtitle MP4 di browser (FFmpeg.wasm)...'"></span>
            <span x-text="burnProgress + '%'"></span>
        </div>
        <div
            role="progressbar"
            aria-label="Progres render video subtitle"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="burnProgress"
            class="h-2 w-full overflow-hidden rounded-full bg-slate-800"
        >
            <div class="h-full bg-indigo-500 transition-all" :style="'width:' + burnProgress + '%'"></div>
        </div>
    </div>
</section>

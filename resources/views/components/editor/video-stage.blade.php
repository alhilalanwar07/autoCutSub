<section class="flex h-full min-h-0 flex-col bg-[#060911]">
    <!-- Monitor Top Bar -->
    <div class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0A101D] px-2.5 sm:px-3">
        <div class="flex min-w-0 items-center gap-2">
            <span class="hidden text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:inline">
                Monitor
            </span>
            <span
                class="max-w-[140px] truncate text-xs font-medium text-slate-200 sm:max-w-xs"
                x-text="project.source_filename || 'Belum ada video lokal'"
            ></span>
            <span
                x-show="hasActiveVideo"
                x-cloak
                class="hidden rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 md:inline-block"
                x-text="videoWidth + '×' + videoHeight + (fileSizeLabel ? ' • ' + fileSizeLabel : '')"
            ></span>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
            <!-- Switch A/B Video Asli vs Auto Cut -->
            <template x-if="cutUrl">
                <div class="inline-flex rounded-md border border-slate-700/80 bg-slate-950 p-0.5 text-[11px]">
                    <button
                        type="button"
                        @click="switchPreviewMode('original')"
                        :class="previewMode === 'original' ? 'bg-slate-700 text-white' : 'text-slate-300 hover:text-white'"
                        class="min-h-[26px] rounded px-2 font-medium transition"
                    >
                        Asli
                    </button>
                    <button
                        type="button"
                        @click="switchPreviewMode('cut')"
                        :class="previewMode === 'cut' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'"
                        class="min-h-[26px] rounded px-2 font-medium transition"
                    >
                        Cut
                    </button>
                </div>
            </template>

            <!-- Safe Zone Guide Toggle -->
            <button
                type="button"
                @click="cycleSafeZone()"
                :class="safeZoneMode !== 'none' ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200' : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:text-white'"
                title="Tampilkan garis bantu area aman (Shorts/Reels/16:9)"
                class="inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
                <span class="hidden sm:inline">Safe:</span>
                <span x-text="safeZoneMode === 'none' ? 'Off' : safeZoneMode"></span>
            </button>

            <!-- Pilih / Ganti Video -->
            <label
                for="editor-video-file-header"
                class="inline-flex min-h-[28px] cursor-pointer items-center rounded-md border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-within:ring-2 focus-within:ring-indigo-400"
            >
                <span x-text="hasActiveVideo ? 'Ganti' : 'Pilih Video'"></span>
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

    <!-- Program Monitor Stage -->
    <div
        id="editor-monitor-stage"
        class="nle-monitor-matte relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-1.5 sm:p-3"
    >
        <!-- Dropzone saat belum ada video -->
        <div
            x-show="!hasActiveVideo"
            @dragover.prevent="dragOver = true"
            @dragleave.prevent="dragOver = false"
            @drop.prevent="handleDrop($event)"
            :class="dragOver ? 'border-indigo-400 bg-indigo-500/10' : 'border-slate-700/80 bg-slate-950/75'"
            class="flex h-full w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-3 text-center transition"
        >
            <div class="hidden h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 sm:flex">
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
            </div>
            <p class="mt-1.5 text-xs font-semibold text-white sm:text-sm">
                Tarik &amp; Lepas atau Pilih Video Lokal
            </p>
            <p class="mt-1 hidden max-w-md text-xs text-slate-300 sm:block">
                Video tetap aman di perangkat Anda (0 upload video besar ke server).
                <template x-if="project.segments.length > 0">
                    <span class="block text-indigo-300">Riwayat subtitle sudah siap — pilih video terkait untuk preview atau burn-in.</span>
                </template>
            </p>
            <label
                for="editor-video-file-dropzone"
                class="mt-2.5 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:bg-indigo-500 focus-within:ring-2 focus-within:ring-indigo-300"
            >
                <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M9.25 13.25a.75.75 0 001.5 0V4.636l2.955 3.129a.75.75 0 001.09-1.03l-4.25-4.5a.75.75 0 00-1.09 0l-4.25 4.5a.75.75 0 101.09 1.03L9.25 4.636v8.614z" />
                    <path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" />
                </svg>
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

        <!-- Video Player WYSIWYG Reframe Frame + Live Subtitle Overlay + Safe Zones -->
        <div
            x-show="hasActiveVideo"
            x-cloak
            @click="handleMonitorBackgroundClick()"
            class="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg bg-black shadow-2xl"
        >
            <div
                id="editor-reframe-frame"
                :style="reframeFrameContainerStyle"
                :class="activeReframeMode === 'original'
                    ? 'relative flex items-center justify-center'
                    : 'relative flex shrink-0 flex-col overflow-hidden rounded-lg border border-slate-700/90 bg-black shadow-2xl'"
            >
                <!-- Lapisan Transformasi Video + Auto Zoom Punch-In -->
                <div
                    :style="monitorPunchInTransformStyle"
                    class="relative flex h-full w-full flex-col overflow-hidden transition-transform duration-150 ease-out"
                >
                    <!-- Latar Blur 9:16-blur -->
                    <video
                        id="editor-video-player-blur-bg"
                        x-show="activeReframeMode === '9:16-blur'"
                        x-cloak
                        :src="activeVideoUrl"
                        muted
                        playsinline
                        aria-hidden="true"
                        class="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-80 blur-xl"
                    ></video>

                    <!-- Viewport Kamera Utama (Atas / Tunggal / Asli) -->
                    <div
                        @click.stop="if (!isDraggableReframeMode) togglePlay()"
                        @pointerdown="startReframeDrag($event, isSplitReframeMode ? 'top' : 'single')"
                        @pointermove="moveReframeDrag($event)"
                        @pointerup="endReframeDrag($event)"
                        @pointercancel="endReframeDrag($event)"
                        :style="primaryViewportStyle"
                        :class="[
                            isDraggableReframeMode ? 'touch-none cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                            isSplitReframeMode
                                ? 'relative z-10 w-full overflow-hidden border-b border-slate-900/90'
                                : (isCustomCropPreview
                                    ? 'relative z-10 h-full w-full overflow-hidden'
                                    : 'relative z-10 flex h-full w-full items-center justify-center')
                        ]"
                    >
                        <video
                            id="editor-video-player"
                            x-ref="videoPlayer"
                            :src="activeVideoUrl"
                            playsinline
                            @loadedmetadata="onVideoLoadedMetadata($el)"
                            @timeupdate="onVideoTimeUpdate($el)"
                            @play="onVideoPlay()"
                            @pause="onVideoPause()"
                            @ended="onVideoPause()"
                            :style="primaryVideoElementStyle"
                            :class="isCustomCropPreview
                                ? 'pointer-events-none block select-none'
                                : 'relative z-10 max-h-full max-w-full object-contain'"
                        ></video>
                    </div>

                    <!-- Viewport Kamera Bawah (Split-Screen 2-Speaker / Dual-Video) -->
                    <div
                        x-show="isSplitReframeMode"
                        x-cloak
                        @click.stop
                        @pointerdown="startReframeDrag($event, 'bottom')"
                        @pointermove="moveReframeDrag($event)"
                        @pointerup="endReframeDrag($event)"
                        @pointercancel="endReframeDrag($event)"
                        :style="bottomViewportStyle"
                        class="relative z-10 w-full touch-none cursor-grab overflow-hidden bg-slate-950 active:cursor-grabbing"
                    >
                        <video
                            id="editor-video-player-split-mirror"
                            x-show="activeReframeMode === 'dual-speaker'"
                            :src="activeVideoUrl"
                            muted
                            playsinline
                            aria-hidden="true"
                            :style="bottomSplitVideoStyle"
                            class="pointer-events-none block select-none"
                        ></video>

                        <video
                            id="editor-video-player-secondary"
                            x-show="activeReframeMode === 'dual-video' && Boolean(secondaryVideoUrl)"
                            :src="secondaryVideoUrl"
                            muted
                            loop
                            playsinline
                            @loadedmetadata="onSecondaryVideoLoadedMetadata($el)"
                            aria-hidden="true"
                            :style="bottomSplitVideoStyle"
                            class="pointer-events-none block select-none"
                        ></video>

                        <div
                            x-show="activeReframeMode === 'dual-video' && !secondaryVideoUrl"
                            @pointerdown.stop
                            class="flex h-full w-full flex-col items-center justify-center gap-1.5 border-t border-dashed border-slate-700 bg-slate-950/90 p-2 text-center"
                        >
                            <span class="text-[11px] font-medium text-slate-300">Belum ada Video ke-2 (Gameplay / B-Roll)</span>
                            <label
                                for="stage-secondary-video-picker"
                                class="inline-flex cursor-pointer items-center rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-500"
                            >
                                <span>Pilih Video ke-2</span>
                                <input
                                    id="stage-secondary-video-picker"
                                    name="stage_secondary_video"
                                    type="file"
                                    accept="video/*"
                                    class="sr-only"
                                    @change="handleSecondaryVideoInput($event)"
                                >
                            </label>
                        </div>
                    </div>
                </div>

                <!-- Badge HUD Reframe Aktif -->
                <div
                    x-show="activeReframeMode !== 'original'"
                    x-cloak
                    class="pointer-events-none absolute left-2 top-2 z-30 rounded-md border border-slate-700/80 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-200 backdrop-blur-sm"
                    x-text="reframeHudReadout"
                ></div>

                <!-- Badge HUD Posisi Vertikal Subtitle saat Diseret -->
                <div
                    x-show="isDraggingSubtitle && subtitleHasCustomPosition"
                    x-cloak
                    class="pointer-events-none absolute right-2 top-2 z-30 rounded-md border border-indigo-400/60 bg-slate-950/85 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-200 backdrop-blur-sm"
                    x-text="'Subtitle Y: ' + project.style_preset.positionY + '%'"
                ></div>

                <!-- Live Hook Headline Banner Overlay -->
                <div
                    x-show="isHookVisibleNow"
                    x-cloak
                    class="pointer-events-none absolute inset-x-3 top-6 z-20 flex justify-center sm:inset-x-5"
                >
                    <div
                        :class="activeBranding.hookStyle === 'twitter-card'
                            ? 'w-full max-w-[90%] rounded-xl bg-white px-3 py-2 text-left text-slate-950 shadow-xl'
                            : (activeBranding.hookStyle === 'breaking-banner'
                                ? 'w-full max-w-[90%] rounded-lg border-2 border-rose-500 bg-slate-950/95 px-3 py-2 text-left text-white shadow-xl'
                                : 'max-w-[90%] rounded-2xl bg-amber-400 px-3.5 py-1.5 text-center text-slate-950 shadow-xl')"
                    >
                        <div
                            x-show="activeBranding.hookStyle === 'twitter-card'"
                            class="mb-1 flex items-center gap-1.5 text-[10px] font-bold text-slate-700"
                        >
                            <span class="inline-block h-3.5 w-3.5 rounded-full bg-indigo-600"></span>
                            <span x-text="activeBranding.watermarkText.trim() || '@AutoCutSub'"></span>
                        </div>
                        <div
                            x-show="activeBranding.hookStyle === 'breaking-banner'"
                            class="mb-1 inline-block rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white"
                        >
                            HIGHLIGHT
                        </div>
                        <p
                            class="whitespace-pre-line text-xs font-extrabold leading-tight sm:text-sm"
                            x-text="activeBranding.hookText"
                        ></p>
                    </div>
                </div>

                <!-- Live Channel Watermark Overlay -->
                <div
                    x-show="hasActiveWatermark"
                    x-cloak
                    :class="watermarkPositionClasses"
                    :style="'opacity:' + activeBranding.watermarkOpacity"
                    class="pointer-events-none absolute z-20 flex max-w-[70%] items-center gap-1.5 rounded-full bg-slate-950/65 px-2 py-0.5 shadow"
                >
                    <img
                        x-show="watermarkLogoUrl"
                        :src="watermarkLogoUrl || ''"
                        alt=""
                        class="h-4 w-4 shrink-0 rounded object-contain"
                    >
                    <span
                        x-show="activeBranding.watermarkText.trim() !== ''"
                        x-text="activeBranding.watermarkText"
                        class="truncate text-[10px] font-bold text-white"
                    ></span>
                </div>

                <!-- Live Retention Progress Bar Overlay -->
                <div
                    x-show="activeBranding.progressBarEnabled"
                    x-cloak
                    :class="activeBranding.progressBarPosition === 'top' ? 'top-0' : 'bottom-0'"
                    class="pointer-events-none absolute inset-x-0 z-30 h-1 bg-slate-950/40"
                >
                    <div
                        class="h-full transition-[width] duration-75"
                        :style="'width:' + progressBarLiveWidthPct + '%;background-color:' + activeBranding.progressBarColor"
                    ></div>
                </div>

                <!-- Live Subtitle Overlay (seret untuk posisi vertikal bebas) -->
                <div
                    x-show="activeSubtitleText !== ''"
                    class="pointer-events-none absolute inset-x-3 bottom-4 top-4 z-20 flex justify-center sm:inset-x-6"
                    :class="overlayContainerPositionClass"
                    :style="subtitleContainerStyle"
                >
                    <span
                        x-show="!isKaraokeHighlightActive"
                        x-text="activeSubtitleText"
                        :style="subtitleOverlayStyle"
                        @pointerdown.stop="startSubtitleDrag($event)"
                        @pointermove="moveSubtitleDrag($event)"
                        @pointerup="endSubtitleDrag($event)"
                        @pointercancel="endSubtitleDrag($event)"
                        @click.stop
                        title="Seret untuk memindah posisi vertikal subtitle"
                        class="pointer-events-auto max-w-[92%] cursor-grab touch-none select-none whitespace-pre-line rounded px-2.5 py-1 text-center leading-snug active:cursor-grabbing"
                    ></span>

                    <div
                        x-show="isKaraokeHighlightActive && activeSubtitleLines.length > 0"
                        x-cloak
                        :style="subtitleOverlayStyle"
                        @pointerdown.stop="startSubtitleDrag($event)"
                        @pointermove="moveSubtitleDrag($event)"
                        @pointerup="endSubtitleDrag($event)"
                        @pointercancel="endSubtitleDrag($event)"
                        @click.stop
                        title="Seret untuk memindah posisi vertikal subtitle"
                        class="pointer-events-auto flex max-w-[92%] cursor-grab touch-none select-none flex-col items-center gap-0.5 rounded px-2.5 py-1 text-center leading-snug active:cursor-grabbing"
                    >
                        <template x-for="(line, lIdx) in activeSubtitleLines" :key="'kl-' + lIdx">
                            <div class="flex flex-wrap justify-center gap-x-[0.28em]">
                                <template x-for="word in line" :key="word.key">
                                    <span
                                        :style="wordOverlayStyle(word.isActive)"
                                        x-text="word.text"
                                    ></span>
                                </template>
                            </div>
                        </template>
                    </div>
                </div>

                <!-- Safe Zone Guides (9:16 Reels/Shorts/TikTok & 16:9 TV/Title Safe) -->
                <div
                    x-show="safeZoneMode === '9:16'"
                    x-cloak
                    aria-hidden="true"
                    class="pointer-events-none absolute inset-y-2 left-1/2 z-20 aspect-[9/16] -translate-x-1/2 border border-dashed border-amber-400/70 bg-amber-400/5"
                >
                    <div class="absolute inset-x-2 top-8 bottom-16 right-8 border border-dotted border-emerald-400/60">
                        <span class="rounded bg-slate-950/80 px-1 text-[9px] font-semibold text-amber-300">9:16 Safe</span>
                    </div>
                </div>

                <div
                    x-show="safeZoneMode === '16:9'"
                    x-cloak
                    aria-hidden="true"
                    class="pointer-events-none absolute inset-[8%] z-20 border border-dashed border-sky-400/70"
                >
                    <span class="rounded bg-slate-950/80 px-1 text-[9px] font-semibold text-sky-300">Title Safe 16:9</span>
                </div>
            </div>
        </div>
    </div>

    <!-- Custom NLE Transport Bar -->
    <div class="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800/80 bg-[#0D1424] px-2.5 py-1.5 sm:px-3">
        <!-- Timecode -->
        <div class="flex items-center gap-1 font-mono text-[11px] sm:text-xs">
            <span class="font-semibold text-indigo-300" x-text="formatTime(currentTime)"></span>
            <span class="text-slate-500">/</span>
            <span class="text-slate-300" x-text="formatTime(duration || project.source_duration_seconds || 0)"></span>
        </div>

        <!-- Transport Controls -->
        <div class="flex items-center gap-1 sm:gap-1.5">
            <button
                type="button"
                @click="jumpToStart()"
                :disabled="!hasActiveVideo"
                aria-label="Ke awal video"
                title="Awal video"
                class="hidden min-h-[34px] min-w-[34px] items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-40 sm:inline-flex"
            >
                <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M5.75 4.75a.75.75 0 00-1.5 0v10.5a.75.75 0 001.5 0V4.75zM15.22 5.22a.75.75 0 00-1.06 0L9.97 9.41a.75.75 0 000 1.06l4.19 4.19a.75.75 0 101.06-1.06L11.56 10l3.66-3.72a.75.75 0 000-1.06z" />
                </svg>
            </button>

            <button
                type="button"
                @click="stepTime(-2)"
                :disabled="!hasActiveVideo"
                aria-label="Mundur 2 detik"
                title="Mundur 2 detik (J)"
                class="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-40 sm:min-h-[32px] sm:min-w-[34px]"
            >
                -2s
            </button>

            <button
                type="button"
                @click="togglePlay()"
                :disabled="!hasActiveVideo"
                :aria-label="isPlaying ? 'Jeda video' : 'Putar video'"
                title="Putar / Jeda (Space / K)"
                class="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 sm:min-h-[34px] sm:min-w-[34px]"
            >
                <svg x-show="!isPlaying" class="h-4 w-4 translate-x-0.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                </svg>
                <svg x-show="isPlaying" x-cloak class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M5.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75A.75.75 0 007.25 3h-1.5zM12.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75a.75.75 0 00-.75-.75h-1.5z" />
                </svg>
            </button>

            <button
                type="button"
                @click="stepTime(2)"
                :disabled="!hasActiveVideo"
                aria-label="Maju 2 detik"
                title="Maju 2 detik (L)"
                class="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-40 sm:min-h-[32px] sm:min-w-[34px]"
            >
                +2s
            </button>

            <button
                type="button"
                @click="jumpToEnd()"
                :disabled="!hasActiveVideo"
                aria-label="Ke akhir video"
                title="Akhir video"
                class="hidden min-h-[34px] min-w-[34px] items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-40 sm:inline-flex"
            >
                <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M14.25 4.75a.75.75 0 011.5 0v10.5a.75.75 0 01-1.5 0V4.75zM4.78 5.22a.75.75 0 011.06 0l4.19 4.19a.75.75 0 010 1.06l-4.19 4.19a.75.75 0 11-1.06-1.06L8.44 10 4.78 6.28a.75.75 0 010-1.06z" />
                </svg>
            </button>
        </div>

        <!-- Playback Speed, Audio & Fullscreen -->
        <div class="flex items-center gap-1.5">
            <label for="nle-playback-rate" class="sr-only">Kecepatan putar</label>
            <select
                id="nle-playback-rate"
                name="playback_rate"
                x-model.number="playbackRate"
                @change="setPlaybackRate(playbackRate)"
                class="rounded-md border border-slate-700 bg-slate-950 py-1 pl-2 pr-6 font-mono text-[11px] text-slate-200 focus:border-indigo-500 focus:ring-indigo-500"
            >
                <option value="0.5">0.5x</option>
                <option value="0.75">0.75x</option>
                <option value="1">1x</option>
                <option value="1.25">1.25x</option>
                <option value="1.5">1.5x</option>
                <option value="2">2x</option>
            </select>

            <button
                type="button"
                @click="toggleMute()"
                :aria-label="isMuted ? 'Bunyikan suara' : 'Bisukan suara'"
                class="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-800 hover:text-white sm:min-h-[30px] sm:min-w-[30px]"
            >
                <svg x-show="!isMuted" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217zM14.657 5.343a.75.75 0 011.06 0 6.5 6.5 0 010 9.193.75.75 0 01-1.06-1.06 5 5 0 000-7.072.75.75 0 010-1.061z" />
                </svg>
                <svg x-show="isMuted" x-cloak class="h-4 w-4 text-rose-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217zM12.293 7.293a1 1 0 011.414 0L15 8.586l1.293-1.293a1 1 0 111.414 1.414L16.414 10l1.293 1.293a1 1 0 01-1.414 1.414L15 11.414l-1.293 1.293a1 1 0 01-1.414-1.414L13.586 10l-1.293-1.293a1 1 0 010-1.414z" />
                </svg>
            </button>

            <div class="hidden items-center md:flex">
                <label for="nle-volume" class="sr-only">Volume audio</label>
                <input
                    id="nle-volume"
                    name="volume"
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    x-model.number="volume"
                    @input="updateVolume()"
                    class="w-16 accent-indigo-500"
                >
            </div>

            <button
                type="button"
                @click="toggleMonitorFullscreen()"
                aria-label="Layar penuh monitor"
                title="Layar penuh"
                class="hidden min-h-[30px] min-w-[30px] items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-800 hover:text-white sm:inline-flex"
            >
                <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M3.75 3A1.75 1.75 0 002 4.75v2.5a.75.75 0 001.5 0v-2.5a.25.25 0 01.25-.25h2.5a.75.75 0 000-1.5h-2.5zM13.75 3a.75.75 0 000 1.5h2.5a.25.25 0 01.25.25v2.5a.75.75 0 001.5 0v-2.5A1.75 1.75 0 0016.25 3h-2.5zM3.5 12.75a.75.75 0 00-1.5 0v2.5C2 16.216 2.784 17 3.75 17h2.5a.75.75 0 000-1.5h-2.5a.25.25 0 01-.25-.25v-2.5zM18 12.75a.75.75 0 00-1.5 0v2.5a.25.25 0 01-.25.25h-2.5a.75.75 0 000 1.5h2.5A1.75 1.75 0 0018 15.25v-2.5z" />
                </svg>
            </button>
        </div>
    </div>

    <!-- Track A2 Hidden BGM Audio Player -->
    <audio
        id="editor-bgm-player"
        :src="bgmUrl || ''"
        loop
        preload="metadata"
        @loadedmetadata="onBgmLoadedMetadata($el)"
        class="hidden"
    ></audio>
</section>

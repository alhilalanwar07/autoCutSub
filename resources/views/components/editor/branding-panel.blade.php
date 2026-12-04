<div class="space-y-3 text-xs">
    <!-- 1. Hook Headline Banner -->
    <div class="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
        <div class="flex items-center justify-between gap-2">
            <div>
                <label for="branding-hook-enabled" class="block cursor-pointer font-semibold text-slate-200">
                    Hook Headline Banner
                </label>
                <span class="block text-[10px] text-slate-400">
                    Judul besar di atas video pada detik-detik pembuka.
                </span>
            </div>
            <input
                id="branding-hook-enabled"
                name="hook_enabled"
                type="checkbox"
                :checked="activeBranding.hookEnabled"
                @change="updateBranding({ hookEnabled: $event.target.checked })"
                class="h-4 w-4 rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-500"
            >
        </div>

        <div x-show="activeBranding.hookEnabled" x-cloak class="space-y-2 border-t border-slate-800/80 pt-2">
            <div class="flex items-center justify-between gap-2">
                <label for="branding-hook-text" class="text-[11px] font-semibold text-slate-300">
                    Teks Hook Viral
                </label>
                <button
                    type="button"
                    x-show="activeClipForHook"
                    x-cloak
                    @click="activeClipForHook && applyHookFromClip(activeClipForHook)"
                    class="rounded border border-indigo-400/40 bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-200 hover:bg-indigo-500/30"
                >
                    Ambil dari Klip Aktif
                </button>
            </div>

            <textarea
                id="branding-hook-text"
                name="hook_text"
                rows="2"
                :value="activeBranding.hookText"
                @input="updateBranding({ hookText: $event.target.value })"
                placeholder="Contoh: 3 Kesalahan Fatal Kreator Pemula..."
                class="block w-full rounded-lg border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:border-amber-500 focus:ring-amber-500"
            ></textarea>

            <div class="grid grid-cols-3 gap-1">
                <button
                    type="button"
                    @click="updateBranding({ hookStyle: 'bold-pill' })"
                    :class="activeBranding.hookStyle === 'bold-pill'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'"
                    class="rounded-md border py-1 text-[10px] font-semibold transition"
                >
                    Bold Pill
                </button>
                <button
                    type="button"
                    @click="updateBranding({ hookStyle: 'twitter-card' })"
                    :class="activeBranding.hookStyle === 'twitter-card'
                        ? 'border-indigo-400 bg-indigo-500/20 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'"
                    class="rounded-md border py-1 text-[10px] font-semibold transition"
                >
                    X Card
                </button>
                <button
                    type="button"
                    @click="updateBranding({ hookStyle: 'breaking-banner' })"
                    :class="activeBranding.hookStyle === 'breaking-banner'
                        ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'"
                    class="rounded-md border py-1 text-[10px] font-semibold transition"
                >
                    Breaking
                </button>
            </div>

            <div>
                <label for="branding-hook-duration" class="block text-[11px] text-slate-300">
                    Durasi Tampil Banner
                </label>
                <select
                    id="branding-hook-duration"
                    name="hook_duration_seconds"
                    :value="String(activeBranding.hookDurationSeconds)"
                    @change="updateBranding({ hookDurationSeconds: Number($event.target.value) })"
                    class="mt-1 block min-h-[34px] w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100"
                >
                    <option value="3">3 detik awal</option>
                    <option value="4">4 detik awal</option>
                    <option value="5">5 detik awal</option>
                    <option value="0">Sepanjang durasi klip</option>
                </select>
            </div>
        </div>
    </div>

    <!-- 2. Watermark Channel & Logo PNG -->
    <div class="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
        <span class="block font-semibold text-slate-200">Watermark &amp; Identitas Channel</span>

        <div>
            <label for="branding-watermark-text" class="sr-only">Handle watermark channel</label>
            <input
                id="branding-watermark-text"
                name="watermark_text"
                type="text"
                :value="activeBranding.watermarkText"
                @input="updateBranding({ watermarkText: $event.target.value })"
                placeholder="@NamaChannel Anda (opsional)"
                class="block min-h-[34px] w-full rounded-lg border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-400"
            >
        </div>

        <div class="flex items-center gap-2">
            <label
                for="branding-watermark-logo"
                class="inline-flex min-h-[32px] flex-1 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-indigo-400 hover:text-white"
            >
                <span x-text="watermarkLogoFile ? 'Ganti Logo PNG' : '+ Unggah Logo PNG'"></span>
                <input
                    id="branding-watermark-logo"
                    name="watermark_logo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    class="sr-only"
                    @change="handleWatermarkLogoInput($event)"
                >
            </label>
            <button
                type="button"
                x-show="watermarkLogoUrl"
                x-cloak
                @click="clearWatermarkLogo()"
                class="min-h-[32px] rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/20"
            >
                Hapus Logo
            </button>
        </div>

        <div x-show="hasActiveWatermark" x-cloak class="space-y-2 border-t border-slate-800/80 pt-2">
            <div class="grid grid-cols-4 gap-1">
                @php
                    $wmPositions = [
                        ['id' => 'top-left', 'label' => 'Kiri Atas'],
                        ['id' => 'top-right', 'label' => 'Kanan Atas'],
                        ['id' => 'bottom-left', 'label' => 'Kiri Bwh'],
                        ['id' => 'bottom-right', 'label' => 'Kanan Bwh'],
                    ];
                @endphp
                @foreach ($wmPositions as $wp)
                    <button
                        type="button"
                        @click="updateBranding({ watermarkPosition: '{{ $wp['id'] }}' })"
                        :class="activeBranding.watermarkPosition === '{{ $wp['id'] }}'
                            ? 'border-indigo-400 bg-indigo-500/20 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'"
                        class="rounded border py-1 text-[10px] font-semibold transition"
                    >
                        {{ $wp['label'] }}
                    </button>
                @endforeach
            </div>

            <div>
                <div class="flex justify-between text-[11px] text-slate-300">
                    <label for="branding-watermark-opacity">Opasitas Watermark</label>
                    <span class="font-mono text-indigo-300" x-text="Math.round(activeBranding.watermarkOpacity * 100) + '%'"></span>
                </div>
                <input
                    id="branding-watermark-opacity"
                    name="watermark_opacity"
                    type="range"
                    min="0.15"
                    max="1"
                    step="0.05"
                    :value="activeBranding.watermarkOpacity"
                    @input="updateBranding({ watermarkOpacity: Number($event.target.value) })"
                    class="nle-slider w-full accent-indigo-500"
                >
            </div>
        </div>
    </div>

    <!-- 3. Progress Bar Retensi & Auto Zoom Punch-In -->
    <div class="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
        <div class="flex items-center justify-between gap-2">
            <div>
                <label for="frame-progress-bar-enabled" class="block cursor-pointer font-semibold text-slate-200">
                    Progress Bar Retensi
                </label>
                <span class="block text-[10px] text-slate-400">
                    Garis progres 0% &rarr; 100% di tepi video.
                </span>
            </div>
            <input
                id="frame-progress-bar-enabled"
                name="progress_bar_enabled"
                type="checkbox"
                :checked="activeBranding.progressBarEnabled"
                @change="updateBranding({ progressBarEnabled: $event.target.checked })"
                class="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
            >
        </div>

        <div
            x-show="activeBranding.progressBarEnabled"
            x-cloak
            class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2"
        >
            <div class="flex items-center gap-1">
                <button
                    type="button"
                    @click="updateBranding({ progressBarPosition: 'top' })"
                    :class="activeBranding.progressBarPosition === 'top' ? 'border-indigo-400 bg-indigo-500/20 text-white' : 'border-slate-700 bg-slate-900 text-slate-300'"
                    class="rounded border px-2 py-0.5 text-[10px] font-semibold"
                >
                    Atas
                </button>
                <button
                    type="button"
                    @click="updateBranding({ progressBarPosition: 'bottom' })"
                    :class="activeBranding.progressBarPosition === 'bottom' ? 'border-indigo-400 bg-indigo-500/20 text-white' : 'border-slate-700 bg-slate-900 text-slate-300'"
                    class="rounded border px-2 py-0.5 text-[10px] font-semibold"
                >
                    Bawah
                </button>
            </div>
            <div class="flex items-center gap-1.5">
                <label for="frame-progress-bar-color" class="text-[11px] font-semibold text-slate-300">Warna</label>
                <input
                    id="frame-progress-bar-color"
                    name="progress_bar_color"
                    type="color"
                    :value="activeBranding.progressBarColor"
                    @input="updateBranding({ progressBarColor: $event.target.value })"
                    class="h-7 w-9 rounded border-slate-700 bg-slate-900"
                >
            </div>
        </div>

        <div class="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
            <div>
                <label for="branding-punchin-enabled" class="block cursor-pointer font-semibold text-slate-200">
                    Auto Zoom Punch-In
                </label>
                <span class="block text-[10px] text-slate-400">
                    Zoom dinamis bergantian menjaga atensi penonton.
                </span>
            </div>
            <input
                id="branding-punchin-enabled"
                name="punch_in_enabled"
                type="checkbox"
                :checked="activeBranding.punchInEnabled"
                @change="updateBranding({ punchInEnabled: $event.target.checked })"
                class="h-4 w-4 rounded border-slate-600 bg-slate-950 text-cyan-500 focus:ring-cyan-500"
            >
        </div>

        <div
            x-show="activeBranding.punchInEnabled"
            x-cloak
            class="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2"
        >
            <div>
                <label for="branding-punchin-interval" class="block text-[10px] text-slate-300">Interval</label>
                <select
                    id="branding-punchin-interval"
                    name="punch_in_interval"
                    :value="String(activeBranding.punchInIntervalSeconds)"
                    @change="updateBranding({ punchInIntervalSeconds: Number($event.target.value) })"
                    class="mt-0.5 block min-h-[32px] w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100"
                >
                    <option value="3">Tiap 3 detik</option>
                    <option value="5">Tiap 5 detik</option>
                    <option value="8">Tiap 8 detik</option>
                    <option value="10">Tiap 10 detik</option>
                </select>
            </div>
            <div>
                <label for="branding-punchin-scale" class="block text-[10px] text-slate-300">Skala Zoom</label>
                <select
                    id="branding-punchin-scale"
                    name="punch_in_scale"
                    :value="String(activeBranding.punchInScale)"
                    @change="updateBranding({ punchInScale: Number($event.target.value) })"
                    class="mt-0.5 block min-h-[32px] w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100"
                >
                    <option value="1.06">1.06x Halus</option>
                    <option value="1.1">1.10x Standar</option>
                    <option value="1.15">1.15x Tegas</option>
                </select>
            </div>
        </div>
    </div>

    <!-- 4. Track A2 — BGM Lokal & Auto-Ducking -->
    <div class="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
        <div class="flex items-center justify-between gap-2">
            <div>
                <span class="block font-semibold text-emerald-300">Track A2 &mdash; BGM &amp; Auto-Ducking</span>
                <span class="block text-[10px] text-slate-400">
                    Musik latar lokal (MP3/WAV) dengan penurunan otomatis saat vokal masuk.
                </span>
            </div>
            <button
                type="button"
                x-show="bgmFile"
                x-cloak
                @click="clearBgmFile()"
                class="shrink-0 text-[10px] font-semibold text-rose-300 hover:text-rose-200"
            >
                Hapus BGM
            </button>
        </div>

        <label
            for="branding-bgm-input"
            class="inline-flex min-h-[34px] w-full cursor-pointer items-center justify-center rounded-lg border border-dashed border-emerald-500/45 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
        >
            <span x-text="bgmFile ? 'Ganti Musik Latar (MP3/WAV)' : '+ Pilih Musik Latar Lokal'"></span>
            <input
                id="branding-bgm-input"
                name="bgm_audio_file"
                type="file"
                accept="audio/*"
                class="sr-only"
                @change="handleBgmFileInput($event)"
            >
        </label>

        <div
            x-show="bgmFile"
            x-cloak
            class="space-y-2 border-t border-slate-800/80 pt-2"
        >
            <div class="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2 py-1 text-[10px] text-slate-300">
                <span class="truncate font-medium text-white" x-text="bgmFilename"></span>
                <span class="shrink-0 font-mono text-emerald-300" x-text="bgmDurationSeconds > 0 ? formatTime(bgmDurationSeconds) : 'Loop'"></span>
            </div>

            <div>
                <div class="flex justify-between text-[11px] text-slate-300">
                    <label for="branding-bgm-volume">Volume BGM</label>
                    <span class="font-mono text-emerald-300" x-text="Math.round(activeAudioMix.bgmVolume * 100) + '%'"></span>
                </div>
                <input
                    id="branding-bgm-volume"
                    name="bgm_volume"
                    type="range"
                    min="0.05"
                    max="0.8"
                    step="0.05"
                    :value="activeAudioMix.bgmVolume"
                    @input="updateAudioMix({ bgmVolume: Number($event.target.value) })"
                    class="nle-slider w-full accent-emerald-500"
                >
            </div>

            <div class="grid grid-cols-2 items-center gap-2">
                <label class="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-200">
                    <input
                        id="branding-bgm-ducking"
                        name="bgm_ducking"
                        type="checkbox"
                        :checked="activeAudioMix.bgmDucking"
                        @change="updateAudioMix({ bgmDucking: $event.target.checked })"
                        class="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                    >
                    <span>Auto-Ducking Vokal</span>
                </label>

                <div>
                    <label for="branding-bgm-fade" class="sr-only">Durasi Fade In/Out BGM</label>
                    <select
                        id="branding-bgm-fade"
                        name="bgm_fade_seconds"
                        :value="String(activeAudioMix.bgmFadeSeconds)"
                        @change="updateAudioMix({ bgmFadeSeconds: Number($event.target.value) })"
                        class="block min-h-[30px] w-full rounded-lg border-slate-700 bg-slate-900 text-[11px] text-slate-100"
                    >
                        <option value="0">Tanpa Fade</option>
                        <option value="1">Fade 1 detik</option>
                        <option value="2">Fade 2 detik</option>
                        <option value="3">Fade 3 detik</option>
                    </select>
                </div>
            </div>
        </div>
    </div>
</div>

<section id="editor-style-mount" class="space-y-4 p-3.5 sm:p-4">
    <div class="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
        <div>
            <span class="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">Inspector Gaya</span>
            <h3 class="text-sm font-semibold text-white">Tampilan &amp; Preset Subtitle</h3>
        </div>
        <span class="text-[11px] text-slate-300" x-text="presets.length + ' preset'"></span>
    </div>

    <!-- Template Gaya Bawaan -->
    <div class="space-y-1.5">
        <span class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">Template Cepat</span>
        <div class="flex flex-wrap gap-1.5">
            <template x-for="tpl in builtInPresets" :key="tpl.id">
                <button
                    type="button"
                    @click="applyBuiltInPreset(tpl)"
                    :title="tpl.description"
                    class="inline-flex min-h-[34px] items-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[28px]"
                    x-text="tpl.name"
                ></button>
            </template>
        </div>
    </div>

    <!-- Preset Tersimpan Pengguna -->
    <div class="flex flex-wrap gap-1.5" x-show="presets.length > 0">
        <template x-for="preset in presets" :key="preset.id">
            <div class="inline-flex items-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950 text-[11px]">
                <button
                    type="button"
                    @click="applySavedPreset(preset)"
                    class="min-h-[34px] px-2.5 py-1 font-medium text-slate-200 transition hover:bg-slate-800 sm:min-h-[28px]"
                    x-text="preset.name"
                ></button>
                <button
                    type="button"
                    @click="deletePreset(preset.id)"
                    :aria-label="'Hapus preset ' + preset.name"
                    title="Hapus preset"
                    class="min-h-[34px] border-l border-slate-800 px-2 py-1 text-rose-300 transition hover:bg-rose-500/20 sm:min-h-[28px]"
                >
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
        </template>
    </div>

    <!-- Controls Gaya -->
    <div class="grid grid-cols-2 gap-2.5 text-xs">
        <div>
            <label for="style-font-family" class="block text-[11px] font-semibold text-slate-300">Font</label>
            <select
                id="style-font-family"
                name="font_family"
                :value="project.style_preset.fontFamily"
                @change="selectFontFamily($event.target.value)"
                class="mt-1 block min-h-[36px] w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100"
            >
                <option value="Poppins">Poppins</option>
                <option value="Lato">Lato</option>
                <option value="Montserrat">Montserrat ExtraBold</option>
                <option value="Anton">Anton (Viral Impact)</option>
                <option value="BebasNeue">Bebas Neue</option>
                <option value="CustomFont" x-show="customFontFile || isCustomFontSelected" x-text="customFontFilename ? 'Kustom: ' + customFontFilename : 'Font Kustom (unggah ulang)'"></option>
            </select>
        </div>

        <div>
            <span class="block text-[11px] font-semibold text-slate-300">Posisi</span>
            <div class="mt-1 grid grid-cols-3 gap-1 rounded-lg border border-slate-700 bg-slate-950 p-0.5">
                <div>
                    <input
                        id="style-pos-top"
                        name="position"
                        type="radio"
                        value="top"
                        x-model="project.style_preset.position"
                        @change="setSubtitlePositionY(null)"
                        class="peer sr-only"
                    >
                    <label
                        for="style-pos-top"
                        class="flex min-h-[30px] cursor-pointer items-center justify-center rounded text-[11px] font-medium text-slate-300 transition peer-checked:bg-indigo-600 peer-checked:text-white"
                    >
                        Atas
                    </label>
                </div>
                <div>
                    <input
                        id="style-pos-middle"
                        name="position"
                        type="radio"
                        value="middle"
                        x-model="project.style_preset.position"
                        @change="setSubtitlePositionY(null)"
                        class="peer sr-only"
                    >
                    <label
                        for="style-pos-middle"
                        class="flex min-h-[30px] cursor-pointer items-center justify-center rounded text-[11px] font-medium text-slate-300 transition peer-checked:bg-indigo-600 peer-checked:text-white"
                    >
                        Tengah
                    </label>
                </div>
                <div>
                    <input
                        id="style-pos-bottom"
                        name="position"
                        type="radio"
                        value="bottom"
                        x-model="project.style_preset.position"
                        @change="setSubtitlePositionY(null)"
                        class="peer sr-only"
                    >
                    <label
                        for="style-pos-bottom"
                        class="flex min-h-[30px] cursor-pointer items-center justify-center rounded text-[11px] font-medium text-slate-300 transition peer-checked:bg-indigo-600 peer-checked:text-white"
                    >
                        Bawah
                    </label>
                </div>
            </div>
        </div>

        <div>
            <label for="style-font-size" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Ukuran Font</span>
                <span class="font-mono text-indigo-300" x-text="project.style_preset.fontSize + 'px'"></span>
            </label>
            <input
                id="style-font-size"
                name="font_size"
                type="range"
                min="14"
                max="64"
                x-model.number="project.style_preset.fontSize"
                @input="scheduleSaveProject()"
                class="nle-slider mt-1 w-full accent-indigo-500"
            >
        </div>

        <div>
            <label for="style-margin-v" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Margin Vertikal</span>
                <span class="font-mono text-indigo-300" x-text="project.style_preset.marginV + 'px'"></span>
            </label>
            <input
                id="style-margin-v"
                name="margin_v"
                type="range"
                min="10"
                max="140"
                x-model.number="project.style_preset.marginV"
                @input="scheduleSaveProject()"
                class="nle-slider mt-1 w-full accent-indigo-500"
            >
        </div>

        <div>
            <label for="style-outline-width" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Tebal Outline</span>
                <span class="font-mono text-indigo-300" x-text="project.style_preset.outlineWidth + 'px'"></span>
            </label>
            <input
                id="style-outline-width"
                name="outline_width"
                type="range"
                min="0"
                max="8"
                x-model.number="project.style_preset.outlineWidth"
                @input="scheduleSaveProject()"
                class="nle-slider mt-1 w-full accent-indigo-500"
            >
        </div>

        <div>
            <label for="style-bg-opacity" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Opasitas Latar</span>
                <span class="font-mono text-indigo-300" x-text="Math.round(project.style_preset.backgroundOpacity * 100) + '%'"></span>
            </label>
            <input
                id="style-bg-opacity"
                name="background_opacity"
                type="range"
                min="0"
                max="1"
                step="0.05"
                x-model.number="project.style_preset.backgroundOpacity"
                @input="scheduleSaveProject()"
                class="nle-slider mt-1 w-full accent-indigo-500"
            >
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
            <div class="flex items-center gap-1.5">
                <label for="style-primary-color" class="text-[11px] font-semibold text-slate-300">Teks</label>
                <input
                    id="style-primary-color"
                    name="primary_color"
                    type="color"
                    x-model="project.style_preset.primaryColor"
                    @input="scheduleSaveProject()"
                    class="h-7 w-9 rounded border-slate-700 bg-slate-950"
                >
            </div>
            <div class="flex items-center gap-1.5">
                <label for="style-outline-color" class="text-[11px] font-semibold text-slate-300">Garis</label>
                <input
                    id="style-outline-color"
                    name="outline_color"
                    type="color"
                    x-model="project.style_preset.outlineColor"
                    @input="scheduleSaveProject()"
                    class="h-7 w-9 rounded border-slate-700 bg-slate-950"
                >
            </div>
        </div>

        <div class="flex items-center gap-1.5">
            <label for="style-bg-color" class="text-[11px] font-semibold text-slate-300">Latar</label>
            <input
                id="style-bg-color"
                name="background_color"
                type="color"
                x-model="project.style_preset.backgroundColor"
                @input="scheduleSaveProject()"
                class="h-7 w-9 rounded border-slate-700 bg-slate-950"
            >
        </div>

        <div class="inline-flex min-h-[34px] items-center gap-2 text-slate-200">
            <input
                id="style-bold"
                name="bold"
                type="checkbox"
                x-model="project.style_preset.bold"
                @change="scheduleSaveProject()"
                class="h-4 w-4 rounded border-slate-700 bg-slate-950 text-indigo-500"
            >
            <label for="style-bold" class="cursor-pointer">Tebal (Bold)</label>
        </div>

        <div class="inline-flex min-h-[34px] items-center gap-2 text-slate-200">
            <input
                id="style-uppercase"
                name="uppercase"
                type="checkbox"
                x-model="project.style_preset.uppercase"
                @change="scheduleSaveProject()"
                class="h-4 w-4 rounded border-slate-700 bg-slate-950 text-indigo-500"
            >
            <label for="style-uppercase" class="cursor-pointer">Huruf Kapital</label>
        </div>
    </div>

    <!-- Pro Typography: Font Kustom, Drop Shadow, Pop/Bounce & Posisi Bebas -->
    <div class="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs">
        <span class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">Pro Typography</span>

        <div class="flex items-center gap-2">
            <label
                for="style-custom-font-input"
                class="inline-flex min-h-[32px] flex-1 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-indigo-400 hover:text-white"
            >
                <span x-text="customFontFile ? 'Ganti Font .TTF Kustom' : '+ Unggah Font .TTF Kustom'"></span>
                <input
                    id="style-custom-font-input"
                    name="custom_font_file"
                    type="file"
                    accept=".ttf,.otf,font/ttf,font/otf"
                    class="sr-only"
                    @change="handleCustomFontInput($event)"
                >
            </label>
            <button
                type="button"
                x-show="customFontFile"
                x-cloak
                @click="clearCustomFont()"
                class="min-h-[32px] rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/20"
            >
                Hapus
            </button>
        </div>

        <p
            x-show="customFontMissing"
            x-cloak
            role="alert"
            class="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200"
        >
            Proyek ini memakai font kustom. Unggah ulang berkas .TTF agar tampilan &amp; ekspor sesuai (sementara memakai Poppins).
        </p>

        <div>
            <label for="style-shadow-depth" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Drop Shadow</span>
                <span class="font-mono text-indigo-300" x-text="(project.style_preset.shadowDepth || 0) + 'px'"></span>
            </label>
            <input
                id="style-shadow-depth"
                name="shadow_depth"
                type="range"
                min="0"
                max="8"
                step="1"
                :value="project.style_preset.shadowDepth || 0"
                @input="setSubtitleShadow($event.target.value)"
                class="nle-slider mt-1 w-full accent-indigo-500"
            >
        </div>

        <div class="inline-flex min-h-[30px] items-center gap-2 text-slate-200">
            <input
                id="style-pop-animation"
                name="pop_animation"
                type="checkbox"
                :checked="Boolean(project.style_preset.popAnimation)"
                @change="setSubtitlePop($event.target.checked)"
                class="h-4 w-4 rounded border-slate-700 bg-slate-950 text-indigo-500"
            >
            <label for="style-pop-animation" class="cursor-pointer">Animasi Pop / Bounce saat cue muncul</label>
        </div>

        <div class="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5">
            <span class="text-[11px] text-slate-300">
                Seret subtitle di Monitor untuk posisi bebas
                <span
                    x-show="subtitleHasCustomPosition"
                    x-cloak
                    class="ml-1 font-mono text-indigo-300"
                    x-text="'(' + project.style_preset.positionY + '%)'"
                ></span>
            </span>
            <button
                type="button"
                x-show="subtitleHasCustomPosition"
                x-cloak
                @click="resetSubtitlePosition()"
                class="shrink-0 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
            >
                Reset Posisi
            </button>
        </div>
    </div>

    <!-- Mode Karaoke / Highlight Kata Aktif -->
    <div class="space-y-2.5 rounded-xl border border-indigo-500/25 bg-slate-950/75 p-3 text-xs">
        <div>
            <label for="style-highlight-mode" class="block text-[11px] font-semibold uppercase tracking-wide text-indigo-300">
                Karaoke Kata Aktif
            </label>
            <span class="block text-[11px] text-slate-400">
                Sorot kata per ketukan saat preview &amp; render MP4.
            </span>
        </div>

        <select
            id="style-highlight-mode"
            name="highlight_mode"
            x-model="project.style_preset.highlightMode"
            @change="scheduleSaveProject()"
            class="block min-h-[36px] w-full rounded-lg border-slate-700 bg-slate-900 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
        >
            <option value="none">Mati (Subtitle Biasa)</option>
            <option value="word-color">Sorot Warna Kata (Viral Shorts)</option>
            <option value="word-box">Kapsul / Blok Kata (Reels Pop)</option>
        </select>

        <div
            x-show="(project.style_preset.highlightMode || 'none') !== 'none'"
            x-cloak
            class="flex flex-wrap items-center justify-between gap-2 pt-0.5"
        >
            <div class="flex items-center gap-2">
                <label for="style-highlight-color" class="text-[11px] font-semibold text-slate-300">
                    Warna Sorot
                </label>
                <input
                    id="style-highlight-color"
                    name="highlight_color"
                    type="color"
                    x-model="project.style_preset.highlightColor"
                    @input="scheduleSaveProject()"
                    class="h-7 w-9 rounded border-slate-700 bg-slate-900"
                >
            </div>

            <div class="flex items-center gap-1.5" role="group" aria-label="Pilihan cepat warna sorot karaoke">
                <button
                    type="button"
                    @click="setHighlightColor('#FACC15')"
                    aria-label="Pilih warna sorot kuning"
                    title="Kuning Viral (#FACC15)"
                    class="h-6 w-6 rounded-full border border-white/25 bg-[#FACC15] transition hover:scale-110"
                ></button>
                <button
                    type="button"
                    @click="setHighlightColor('#34D399')"
                    aria-label="Pilih warna sorot emerald"
                    title="Hijau Emerald (#34D399)"
                    class="h-6 w-6 rounded-full border border-white/25 bg-[#34D399] transition hover:scale-110"
                ></button>
                <button
                    type="button"
                    @click="setHighlightColor('#6366F1')"
                    aria-label="Pilih warna sorot indigo"
                    title="Indigo Pop (#6366F1)"
                    class="h-6 w-6 rounded-full border border-white/25 bg-[#6366F1] transition hover:scale-110"
                ></button>
                <button
                    type="button"
                    @click="setHighlightColor('#FB7185')"
                    aria-label="Pilih warna sorot rose"
                    title="Merah Muda (#FB7185)"
                    class="h-6 w-6 rounded-full border border-white/25 bg-[#FB7185] transition hover:scale-110"
                ></button>
            </div>
        </div>
    </div>

    <!-- Simpan Preset Baru -->
    <div class="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
        <label for="style-new-preset-name" class="sr-only">Nama preset gaya baru</label>
        <input
            id="style-new-preset-name"
            name="new_preset_name"
            type="text"
            x-model="newPresetName"
            placeholder="Nama preset baru..."
            class="min-h-[36px] flex-1 rounded-lg border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-400"
        >
        <button
            type="button"
            @click="saveNewPreset()"
            class="inline-flex min-h-[36px] items-center rounded-lg bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
            Simpan
        </button>
    </div>
</section>

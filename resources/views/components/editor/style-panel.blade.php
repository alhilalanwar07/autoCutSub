<section id="editor-style-mount" class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
    <div class="flex items-center justify-between border-b border-slate-800 pb-3">
        <h3 class="text-sm font-semibold text-white">Gaya Subtitle &amp; Preset</h3>
        <span class="text-xs text-slate-300" x-text="presets.length + ' preset tersimpan'"></span>
    </div>

    <!-- Template Gaya Bawaan -->
    <div class="space-y-1.5">
        <span class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">Template Cepat</span>
        <div class="flex flex-wrap gap-2">
            <template x-for="tpl in builtInPresets" :key="tpl.id">
                <button
                    type="button"
                    @click="applyBuiltInPreset(tpl)"
                    :title="tpl.description"
                    class="inline-flex min-h-[36px] items-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[30px]"
                    x-text="tpl.name"
                ></button>
            </template>
        </div>
    </div>

    <!-- Preset Chips Tersimpan Pengguna -->
    <div class="flex flex-wrap gap-2" x-show="presets.length > 0">
        <template x-for="preset in presets" :key="preset.id">
            <div class="inline-flex items-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950 text-xs">
                <button
                    type="button"
                    @click="applySavedPreset(preset)"
                    class="min-h-[36px] px-2.5 py-1 font-medium text-slate-200 transition hover:bg-slate-800 sm:min-h-[30px]"
                    x-text="preset.name"
                ></button>
                <button
                    type="button"
                    @click="deletePreset(preset.id)"
                    :aria-label="'Hapus preset ' + preset.name"
                    title="Hapus preset"
                    class="min-h-[36px] border-l border-slate-800 px-2 py-1 text-rose-300 transition hover:bg-rose-500/20 sm:min-h-[30px]"
                >
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
        </template>
    </div>

    <!-- Controls Gaya -->
    <div class="grid grid-cols-2 gap-3 text-xs">
        <div>
            <label for="style-font-family" class="block text-[11px] font-semibold text-slate-300">Font</label>
            <select
                id="style-font-family"
                name="font_family"
                x-model="project.style_preset.fontFamily"
                @change="scheduleSaveProject()"
                class="mt-1 block min-h-[38px] w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100"
            >
                <option value="Poppins">Poppins</option>
                <option value="Lato">Lato</option>
            </select>
        </div>

        <div>
            <label for="style-position" class="block text-[11px] font-semibold text-slate-300">Posisi</label>
            <select
                id="style-position"
                name="position"
                x-model="project.style_preset.position"
                @change="scheduleSaveProject()"
                class="mt-1 block min-h-[38px] w-full rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100"
            >
                <option value="bottom">Bawah</option>
                <option value="middle">Tengah</option>
                <option value="top">Atas</option>
            </select>
        </div>

        <div>
            <label for="style-font-size" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Ukuran Font</span>
                <span x-text="project.style_preset.fontSize + 'px'"></span>
            </label>
            <input
                id="style-font-size"
                name="font_size"
                type="range"
                min="14"
                max="64"
                x-model.number="project.style_preset.fontSize"
                @input="scheduleSaveProject()"
                class="mt-2 w-full accent-indigo-500"
            >
        </div>

        <div>
            <label for="style-margin-v" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Margin Vertikal</span>
                <span x-text="project.style_preset.marginV + 'px'"></span>
            </label>
            <input
                id="style-margin-v"
                name="margin_v"
                type="range"
                min="10"
                max="140"
                x-model.number="project.style_preset.marginV"
                @input="scheduleSaveProject()"
                class="mt-2 w-full accent-indigo-500"
            >
        </div>

        <div>
            <label for="style-outline-width" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Tebal Outline</span>
                <span x-text="project.style_preset.outlineWidth + 'px'"></span>
            </label>
            <input
                id="style-outline-width"
                name="outline_width"
                type="range"
                min="0"
                max="8"
                x-model.number="project.style_preset.outlineWidth"
                @input="scheduleSaveProject()"
                class="mt-2 w-full accent-indigo-500"
            >
        </div>

        <div>
            <label for="style-bg-opacity" class="flex justify-between text-[11px] font-semibold text-slate-300">
                <span>Opasitas Latar</span>
                <span x-text="Math.round(project.style_preset.backgroundOpacity * 100) + '%'"></span>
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
                class="mt-2 w-full accent-indigo-500"
            >
        </div>

        <div class="flex flex-wrap items-center gap-3">
            <div class="flex items-center gap-2">
                <label for="style-primary-color" class="text-[11px] font-semibold text-slate-300">Teks</label>
                <input
                    id="style-primary-color"
                    name="primary_color"
                    type="color"
                    x-model="project.style_preset.primaryColor"
                    @input="scheduleSaveProject()"
                    class="h-8 w-10 rounded border-slate-700 bg-slate-950"
                >
            </div>
            <div class="flex items-center gap-2">
                <label for="style-outline-color" class="text-[11px] font-semibold text-slate-300">Outline</label>
                <input
                    id="style-outline-color"
                    name="outline_color"
                    type="color"
                    x-model="project.style_preset.outlineColor"
                    @input="scheduleSaveProject()"
                    class="h-8 w-10 rounded border-slate-700 bg-slate-950"
                >
            </div>
        </div>

        <div class="flex items-center gap-2">
            <label for="style-bg-color" class="text-[11px] font-semibold text-slate-300">Latar</label>
            <input
                id="style-bg-color"
                name="background_color"
                type="color"
                x-model="project.style_preset.backgroundColor"
                @input="scheduleSaveProject()"
                class="h-8 w-10 rounded border-slate-700 bg-slate-950"
            >
        </div>

        <div class="inline-flex min-h-[36px] items-center gap-2 text-slate-200">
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

        <div class="inline-flex min-h-[36px] items-center gap-2 text-slate-200">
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

    <!-- Simpan Preset Baru -->
    <div class="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
        <label for="style-new-preset-name" class="sr-only">Nama preset gaya baru</label>
        <input
            id="style-new-preset-name"
            name="new_preset_name"
            type="text"
            x-model="newPresetName"
            placeholder="Nama preset baru (mis. Podcast Kuning)"
            class="min-h-[38px] flex-1 rounded-lg border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-400"
        >
        <button
            type="button"
            @click="saveNewPreset()"
            class="inline-flex min-h-[38px] items-center rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
            Simpan Preset
        </button>
    </div>
</section>

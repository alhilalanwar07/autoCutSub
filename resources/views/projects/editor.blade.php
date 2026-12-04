<x-studio-layout>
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
        data-export-vtt-url="{{ route('projects.export.vtt', $project) }}"
        data-export-txt-url="{{ route('projects.export.txt', $project) }}"
        data-clips-url="{{ route('api.projects.clips.index', $project) }}"
        data-discover-clips-url="{{ route('api.projects.clips.discover', $project) }}"
        data-flash-status="{{ session('status') ?? '' }}"
        class="nle-shell"
    >
        <x-editor.toolbar />

        <main
            id="main-content"
            tabindex="-1"
            class="nle-workspace focus:outline-none"
            :class="{ 'nle-workspace--drawer-collapsed': layoutPreset === 'mobile-portrait' && !mobileDrawerOpen }"
        >
            <!-- Program Monitor + Custom Transport -->
            <div class="nle-area-monitor flex flex-col overflow-hidden">
                <x-editor.video-stage />
            </div>

            <!-- Multi-Track Timeline -->
            <div class="nle-area-timeline flex flex-col overflow-hidden border-t border-slate-800/90">
                <x-editor.timeline />
            </div>

            <!-- Left Pane (Desktop: Segmen / Subtitle AI | Compact-Side & Mobile: Saat tab Segmen/Subtitle aktif) -->
            <aside
                aria-label="Panel Subtitle dan Segmen"
                x-show="isLeftAreaVisible"
                class="nle-area-left flex flex-col overflow-hidden border-t border-slate-800/90 bg-[#0D1424] sm:border-l sm:border-t-0 lg:border-l-0 lg:border-r"
            >
                <!-- Header Tab Desktop (>= 1024px) -->
                <div class="hidden h-9 shrink-0 grid-cols-3 border-b border-slate-800/80 bg-[#0A101D] lg:grid">
                    <button
                        type="button"
                        @click="activeLeftTab = 'clips'"
                        :class="activeLeftTab === 'clips' ? 'border-b-2 border-cyan-400 bg-slate-900/80 text-cyan-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-xs font-semibold transition"
                    >
                        Klip (<span x-text="clipsCount"></span>)
                    </button>
                    <button
                        type="button"
                        @click="activeLeftTab = 'segments'"
                        :class="activeLeftTab === 'segments' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-xs font-semibold transition"
                    >
                        Segmen (<span x-text="project.segments.length"></span>)
                    </button>
                    <button
                        type="button"
                        @click="activeLeftTab = 'subtitle'"
                        :class="activeLeftTab === 'subtitle' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-xs font-semibold transition"
                    >
                        Subtitle AI
                    </button>
                </div>

                <!-- Header 6-Tab untuk Tablet & Mobile Landscape -->
                <div
                    x-show="layoutPreset === 'compact-side'"
                    class="grid h-9 shrink-0 grid-cols-6 border-b border-slate-800/80 bg-[#0A101D]"
                >
                    <button
                        type="button"
                        @click="selectCompactTab('clips')"
                        :class="activeCompactTab === 'clips' ? 'border-b-2 border-cyan-400 bg-slate-900/80 text-cyan-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Klip
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('autocut')"
                        :class="activeCompactTab === 'autocut' ? 'border-b-2 border-emerald-400 bg-slate-900/80 text-emerald-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Potong
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('frame')"
                        :class="activeCompactTab === 'frame' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-indigo-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Frame
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('subtitle')"
                        :class="activeCompactTab === 'subtitle' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Sub AI
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('segments')"
                        :class="activeCompactTab === 'segments' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Segmen
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('style')"
                        :class="activeCompactTab === 'style' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Gaya
                    </button>
                </div>

                <div class="min-h-0 flex-1 overflow-y-auto">
                    <div x-show="showClipsTabContent" x-cloak>
                        <x-editor.clips-panel />
                    </div>
                    <div x-show="showSegmentsTabContent" class="h-full">
                        <x-editor.segment-list />
                    </div>
                    <div x-show="showSubtitleTabContent" x-cloak>
                        <x-editor.subtitle-panel />
                    </div>
                </div>
            </aside>

            <!-- Right Inspector (Desktop: Auto Cut / Frame / Gaya | Compact-Side & Mobile: Saat tab kanan aktif) -->
            <aside
                aria-label="Inspector Auto Cut, Frame, dan Gaya"
                x-show="isRightAreaVisible"
                class="nle-area-right flex flex-col overflow-hidden border-t border-slate-800/90 bg-[#0D1424] sm:border-l sm:border-t-0"
            >
                <!-- Header Tab Desktop (>= 1024px) -->
                <div class="hidden h-9 shrink-0 grid-cols-3 border-b border-slate-800/80 bg-[#0A101D] lg:grid">
                    <button
                        type="button"
                        @click="activeRightTab = 'autocut'"
                        :class="activeRightTab === 'autocut' ? 'border-b-2 border-emerald-400 bg-slate-900/80 text-emerald-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-xs font-semibold transition"
                    >
                        Auto Cut
                    </button>
                    <button
                        type="button"
                        @click="activeRightTab = 'frame'"
                        :class="activeRightTab === 'frame' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-indigo-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-xs font-semibold transition"
                    >
                        Frame &amp; Efek
                    </button>
                    <button
                        type="button"
                        @click="activeRightTab = 'style'"
                        :class="activeRightTab === 'style' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-xs font-semibold transition"
                    >
                        Gaya
                    </button>
                </div>

                <!-- Header 6-Tab untuk Tablet & Mobile Landscape -->
                <div
                    x-show="layoutPreset === 'compact-side'"
                    class="grid h-9 shrink-0 grid-cols-6 border-b border-slate-800/80 bg-[#0A101D]"
                >
                    <button
                        type="button"
                        @click="selectCompactTab('clips')"
                        :class="activeCompactTab === 'clips' ? 'border-b-2 border-cyan-400 bg-slate-900/80 text-cyan-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Klip
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('autocut')"
                        :class="activeCompactTab === 'autocut' ? 'border-b-2 border-emerald-400 bg-slate-900/80 text-emerald-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Potong
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('frame')"
                        :class="activeCompactTab === 'frame' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-indigo-300' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Frame
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('subtitle')"
                        :class="activeCompactTab === 'subtitle' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Sub AI
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('segments')"
                        :class="activeCompactTab === 'segments' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Segmen
                    </button>
                    <button
                        type="button"
                        @click="selectCompactTab('style')"
                        :class="activeCompactTab === 'style' ? 'border-b-2 border-indigo-400 bg-slate-900/80 text-white' : 'text-slate-400 hover:text-slate-200'"
                        class="text-[10px] font-semibold transition"
                    >
                        Gaya
                    </button>
                </div>

                <div class="min-h-0 flex-1 overflow-y-auto">
                    <div x-show="showAutocutTabContent">
                        <x-editor.autocut-panel />
                    </div>
                    <div x-show="showFrameTabContent" x-cloak>
                        <x-editor.frame-panel />
                    </div>
                    <div x-show="showStyleTabContent" x-cloak>
                        <x-editor.style-panel />
                    </div>
                </div>
            </aside>

            <!-- Bottom Dock Khusus Smartphone Portrait -->
            <div class="nle-area-dock">
                <x-editor.mobile-dock />
            </div>
        </main>

        <x-editor.export-modal />
        <x-editor.shortcuts-modal />
        <x-ui.toast-stack />
    </div>
</x-studio-layout>

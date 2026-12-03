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
        data-flash-status="{{ session('status') ?? '' }}"
        class="min-h-screen bg-slate-950 text-slate-100"
    >
        <x-editor.toolbar />

        <div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            <div class="grid gap-6 lg:grid-cols-12">
                <div class="space-y-6 lg:col-span-7">
                    <x-editor.video-stage />
                    <x-editor.autocut-panel />
                </div>

                <div class="space-y-6 lg:col-span-5">
                    <x-editor.subtitle-panel />
                    <x-editor.segment-list />
                    <x-editor.style-panel />
                </div>
            </div>
        </div>

        <x-editor.shortcuts-modal />
        <x-ui.toast-stack />
    </div>
</x-app-layout>

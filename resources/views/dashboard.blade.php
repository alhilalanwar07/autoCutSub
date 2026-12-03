@php
    $filters = $filters ?? ['q' => '', 'status' => ''];
    $hasActiveFilter = ($filters['q'] ?? '') !== '' || ($filters['status'] ?? '') !== '';
    $statusBadgeClasses = [
        'draft' => 'border-slate-700 bg-slate-800 text-slate-200',
        'cut_ready' => 'border-amber-500/30 bg-amber-500/10 text-amber-300',
        'subtitled' => 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
        'exported' => 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    ];
@endphp

<x-app-layout>
    <x-slot name="header">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <h2 class="text-xl font-semibold leading-tight text-white">
                    Dasbor Proyek AutoCutSub
                </h2>
                <p class="mt-1 text-sm text-slate-300">
                    Video besar tetap di browser Anda; riwayat subtitle <code class="rounded bg-slate-800 px-1 py-0.5 text-xs text-indigo-300">.srt</code>, parameter cut, dan preset gaya tersimpan aman di database.
                </p>
            </div>
        </div>
    </x-slot>

    <div class="py-8">
        <div class="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
            @if (session('status'))
                <div
                    role="status"
                    class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-200"
                >
                    {{ session('status') }}
                </div>
            @endif

            <!-- Buat Proyek Baru -->
            <section class="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-sm">
                <h3 class="text-base font-semibold text-white">Buat Proyek Baru</h3>
                <p class="mt-1 text-sm text-slate-300">
                    Mulai proyek baru untuk menjalankan Auto Cut No Voice dan Auto Subtitle Hybrid.
                </p>

                <form method="POST" action="{{ route('projects.store') }}" class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    @csrf

                    <div class="sm:col-span-2">
                        <label for="title" class="block text-xs font-semibold uppercase tracking-wide text-slate-300">
                            Judul Proyek
                        </label>
                        <input
                            id="title"
                            name="title"
                            type="text"
                            value="{{ old('title') }}"
                            required
                            placeholder="Contoh: Tutorial Laravel Hostinger Ep. 1"
                            class="mt-1 block min-h-[42px] w-full rounded-lg border-slate-700 bg-slate-950 text-sm text-slate-100 placeholder-slate-400 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                        >
                        <x-input-error :messages="$errors->get('title')" class="mt-1" />
                    </div>

                    <div>
                        <label for="language" class="block text-xs font-semibold uppercase tracking-wide text-slate-300">
                            Bahasa Audio
                        </label>
                        <select
                            id="language"
                            name="language"
                            class="mt-1 block min-h-[42px] w-full rounded-lg border-slate-700 bg-slate-950 text-sm text-slate-100 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            <option value="id" @selected(old('language', 'id') === 'id')>Bahasa Indonesia (id)</option>
                            <option value="en" @selected(old('language') === 'en')>English (en)</option>
                            <option value="auto" @selected(old('language') === 'auto')>Deteksi Otomatis</option>
                        </select>
                        <x-input-error :messages="$errors->get('language')" class="mt-1" />
                    </div>

                    <div>
                        <label for="transcription_mode" class="block text-xs font-semibold uppercase tracking-wide text-slate-300">
                            Mode Transkripsi
                        </label>
                        <select
                            id="transcription_mode"
                            name="transcription_mode"
                            class="mt-1 block min-h-[42px] w-full rounded-lg border-slate-700 bg-slate-950 text-sm text-slate-100 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            <option value="auto" @selected(old('transcription_mode', 'auto') === 'auto')>Auto Hybrid (API + Fallback)</option>
                            <option value="api" @selected(old('transcription_mode') === 'api')>Khusus Groq API</option>
                            <option value="local" @selected(old('transcription_mode') === 'local')>Khusus Lokal Browser</option>
                        </select>
                        <x-input-error :messages="$errors->get('transcription_mode')" class="mt-1" />
                    </div>

                    <div>
                        <label for="local_model" class="block text-xs font-semibold uppercase tracking-wide text-slate-300">
                            Model Lokal Fallback
                        </label>
                        <div class="mt-1 flex gap-2">
                            <select
                                id="local_model"
                                name="local_model"
                                class="block min-h-[42px] w-full rounded-lg border-slate-700 bg-slate-950 text-sm text-slate-100 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                            >
                                <option value="whisper-small" @selected(old('local_model', 'whisper-small') === 'whisper-small')>whisper-small (Akurat ID)</option>
                                <option value="whisper-base" @selected(old('local_model') === 'whisper-base')>whisper-base (Ringan)</option>
                            </select>
                            <button
                                type="submit"
                                class="inline-flex min-h-[42px] shrink-0 items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                            >
                                Buat
                            </button>
                        </div>
                        <x-input-error :messages="$errors->get('local_model')" class="mt-1" />
                    </div>
                </form>
            </section>

            <!-- Daftar Riwayat Proyek + Pencarian & Filter -->
            <section class="rounded-2xl border border-slate-800 bg-slate-900 shadow-sm">
                <div class="flex flex-col gap-4 border-b border-slate-800 px-6 py-4 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <h3 class="text-base font-semibold text-white">Riwayat Proyek &amp; Subtitle</h3>
                        <p class="mt-0.5 text-xs text-slate-300">
                            Menampilkan <span class="font-semibold text-white">{{ $projects->count() }}</span> dari <span class="font-semibold text-white">{{ $projects->total() }}</span> proyek
                        </p>
                    </div>

                    <form method="GET" action="{{ route('dashboard') }}" class="flex flex-wrap items-end gap-2.5">
                        <div class="min-w-[200px] flex-1 sm:flex-none">
                            <label for="filter-q" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                                Cari Judul / File
                            </label>
                            <input
                                id="filter-q"
                                name="q"
                                type="search"
                                value="{{ $filters['q'] ?? '' }}"
                                placeholder="Cari judul atau nama video..."
                                class="mt-1 block min-h-[42px] w-full rounded-lg border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 placeholder-slate-400 focus:border-indigo-500 focus:ring-indigo-500 sm:w-56"
                            >
                        </div>

                        <div>
                            <label for="filter-status" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                                Status
                            </label>
                            <select
                                id="filter-status"
                                name="status"
                                class="mt-1 block min-h-[42px] rounded-lg border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-indigo-500 focus:ring-indigo-500"
                            >
                                <option value="">Semua Status</option>
                                <option value="draft" @selected(($filters['status'] ?? '') === 'draft')>draft</option>
                                <option value="cut_ready" @selected(($filters['status'] ?? '') === 'cut_ready')>cut_ready</option>
                                <option value="subtitled" @selected(($filters['status'] ?? '') === 'subtitled')>subtitled</option>
                                <option value="exported" @selected(($filters['status'] ?? '') === 'exported')>exported</option>
                            </select>
                        </div>

                        <button
                            type="submit"
                            class="inline-flex min-h-[42px] items-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                        >
                            Filter
                        </button>

                        @if ($hasActiveFilter)
                            <a
                                href="{{ route('dashboard') }}"
                                class="inline-flex min-h-[42px] items-center rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                            >
                                Reset
                            </a>
                        @endif
                    </form>
                </div>

                @if ($projects->isEmpty())
                    <div class="px-6 py-12 text-center">
                        <p class="text-sm font-medium text-slate-200">
                            {{ $hasActiveFilter ? 'Tidak ada proyek yang cocok dengan filter pencarian.' : 'Belum ada proyek tersimpan.' }}
                        </p>
                        <p class="mt-1 text-xs text-slate-400">
                            {{ $hasActiveFilter ? 'Ubah kata kunci pencarian atau klik tombol Reset di atas.' : 'Buat proyek pertama Anda menggunakan formulir di atas.' }}
                        </p>
                    </div>
                @else
                    <!-- Mobile Cards (< 768px) -->
                    <div class="grid gap-3 p-4 md:hidden">
                        @foreach ($projects as $project)
                            @php($badgeClass = $statusBadgeClasses[$project->status] ?? $statusBadgeClasses['draft'])
                            <article class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <h4 class="truncate text-sm font-semibold text-white">{{ $project->title }}</h4>
                                        <p class="mt-0.5 truncate text-xs text-slate-400">
                                            {{ $project->source_filename ?: 'File video lokal belum dipilih' }}
                                        </p>
                                    </div>
                                    <span class="inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold {{ $badgeClass }}">
                                        {{ $project->status }}
                                    </span>
                                </div>

                                <div class="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                                    <span class="rounded bg-slate-800 px-2 py-0.5 font-medium text-slate-200">
                                        {{ $project->transcription_source }}
                                    </span>
                                    <span class="rounded bg-indigo-500/15 px-2 py-0.5 font-medium text-indigo-300">
                                        {{ strtoupper($project->language) }}
                                    </span>
                                    <span>{{ $project->segments_count }} segmen</span>
                                    <span class="text-slate-400">&bull; {{ $project->updated_at?->diffForHumans() }}</span>
                                </div>

                                <div class="grid grid-cols-3 gap-2 pt-1">
                                    <a
                                        href="{{ route('projects.editor', $project) }}"
                                        class="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-indigo-600 px-3 py-2 text-center text-xs font-semibold text-white transition hover:bg-indigo-500"
                                    >
                                        Editor
                                    </a>
                                    <a
                                        href="{{ route('projects.export.srt', $project) }}"
                                        class="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-center text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                                    >
                                        .SRT
                                    </a>
                                    <button
                                        type="button"
                                        x-data=""
                                        @click="$dispatch('open-confirm-modal', {
                                            title: 'Hapus Proyek',
                                            message: @js('Hapus proyek "' . $project->title . '" beserta seluruh segmen subtitle-nya?'),
                                            confirmText: 'Ya, Hapus',
                                            action: @js(route('projects.destroy', $project)),
                                            method: 'DELETE'
                                        })"
                                        class="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                                    >
                                        Hapus
                                    </button>
                                </div>
                            </article>
                        @endforeach
                    </div>

                    <!-- Desktop Table (>= 768px) -->
                    <div class="hidden overflow-x-auto md:block">
                        <table class="min-w-full divide-y divide-slate-800 text-sm">
                            <thead class="bg-slate-950/70 text-left text-xs font-semibold uppercase tracking-wider text-slate-300">
                                <tr>
                                    <th class="px-6 py-3.5">Proyek</th>
                                    <th class="px-6 py-3.5">Sumber &amp; Bahasa</th>
                                    <th class="px-6 py-3.5">Segmen SRT</th>
                                    <th class="px-6 py-3.5">Status</th>
                                    <th class="px-6 py-3.5">Diperbarui</th>
                                    <th class="px-6 py-3.5 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-800/80 bg-slate-900">
                                @foreach ($projects as $project)
                                    @php($badgeClass = $statusBadgeClasses[$project->status] ?? $statusBadgeClasses['draft'])
                                    <tr class="transition hover:bg-slate-800/40">
                                        <td class="px-6 py-4">
                                            <div class="font-semibold text-white">{{ $project->title }}</div>
                                            <div class="mt-0.5 text-xs text-slate-400">
                                                {{ $project->source_filename ?: 'File video lokal belum dipilih' }}
                                            </div>
                                        </td>
                                        <td class="px-6 py-4">
                                            <div class="flex flex-wrap items-center gap-1.5">
                                                <span class="inline-flex rounded-md bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-200">
                                                    {{ $project->transcription_source }}
                                                </span>
                                                <span class="inline-flex rounded-md bg-indigo-500/15 px-2 py-0.5 text-xs font-medium text-indigo-300">
                                                    {{ strtoupper($project->language) }}
                                                </span>
                                            </div>
                                        </td>
                                        <td class="px-6 py-4 text-slate-200">
                                            {{ $project->segments_count }} segmen
                                        </td>
                                        <td class="px-6 py-4">
                                            <span class="inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold {{ $badgeClass }}">
                                                {{ $project->status }}
                                            </span>
                                        </td>
                                        <td class="px-6 py-4 text-xs text-slate-300">
                                            {{ $project->updated_at?->diffForHumans() }}
                                        </td>
                                        <td class="px-6 py-4 text-right">
                                            <div class="inline-flex items-center gap-2">
                                                <a
                                                    href="{{ route('projects.editor', $project) }}"
                                                    class="inline-flex min-h-[34px] items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                                                >
                                                    Buka Editor
                                                </a>
                                                <a
                                                    href="{{ route('projects.export.srt', $project) }}"
                                                    class="inline-flex min-h-[34px] items-center rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                                                >
                                                    Unduh .SRT
                                                </a>
                                                <button
                                                    type="button"
                                                    x-data=""
                                                    @click="$dispatch('open-confirm-modal', {
                                                        title: 'Hapus Proyek',
                                                        message: @js('Hapus proyek "' . $project->title . '" beserta seluruh segmen subtitle-nya?'),
                                                        confirmText: 'Ya, Hapus',
                                                        action: @js(route('projects.destroy', $project)),
                                                        method: 'DELETE'
                                                    })"
                                                    class="inline-flex min-h-[34px] items-center rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                                                >
                                                    Hapus
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                @endforeach
                            </tbody>
                        </table>
                    </div>

                    @if ($projects->hasPages())
                        <div class="border-t border-slate-800 px-6 py-4">
                            {{ $projects->links() }}
                        </div>
                    @endif
                @endif
            </section>
        </div>
    </div>

    <x-ui.confirm-modal />
</x-app-layout>

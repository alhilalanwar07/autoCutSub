@php
    $filters = $filters ?? ['q' => '', 'status' => ''];
    $hasActiveFilter = ($filters['q'] ?? '') !== '' || ($filters['status'] ?? '') !== '';
    $hasFormErrors = $errors->hasAny(['title', 'language', 'transcription_mode', 'local_model']);
    $statusBadgeClasses = [
        'draft' => 'border-slate-700 bg-slate-800/90 text-slate-200',
        'cut_ready' => 'border-amber-500/30 bg-amber-500/10 text-amber-300',
        'subtitled' => 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
        'exported' => 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    ];
    $formatDuration = function (?float $seconds): string {
        if ($seconds === null || $seconds <= 0) {
            return '--:--';
        }
        $mins = (int) floor($seconds / 60);
        $secs = (int) round($seconds % 60);
        if ($secs === 60) {
            $mins += 1;
            $secs = 0;
        }
        return sprintf('%02d:%02d', $mins, $secs);
    };
@endphp

<x-app-layout>
    <div x-data="{ showCreatePanel: @js($hasFormErrors) }" class="py-6 sm:py-8">
        <div class="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
            <!-- Studio Hub Hero Bar -->
            <section class="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-gradient-to-br from-[#0F172A] via-[#0B1221] to-[#070B14] p-5 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                    <span class="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                        Project Studio Hub
                    </span>
                    <h1 class="mt-2 text-xl font-bold tracking-tight text-white sm:text-2xl">
                        Ruang Kerja Video Editor Anda
                    </h1>
                    <p class="mt-1 max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                        Video besar diproses 100% di browser Anda; riwayat proyek, segmen <code class="rounded bg-slate-800 px-1 py-0.5 text-xs text-indigo-300">.srt</code>, parameter cut, dan preset gaya tersimpan aman.
                    </p>
                </div>

                <button
                    type="button"
                    @click="showCreatePanel = !showCreatePanel"
                    :aria-expanded="showCreatePanel.toString()"
                    class="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 md:hidden"
                >
                    <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z" />
                    </svg>
                    <span x-text="showCreatePanel ? 'Tutup Form' : 'Proyek Baru'"></span>
                </button>
            </section>

            @if (session('status'))
                <div
                    role="status"
                    class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-200"
                >
                    {{ session('status') }}
                </div>
            @endif

            <!-- Buat Proyek Baru (Selalu tampil di md:, toggleable di mobile) -->
            <section
                :class="showCreatePanel ? 'block' : 'hidden md:block'"
                class="rounded-2xl border border-slate-800 bg-[#0D1424] p-5 shadow-sm sm:p-6"
            >
                <div class="flex items-center justify-between">
                    <div>
                        <h2 class="text-base font-semibold text-white">Buat Proyek Baru</h2>
                        <p class="mt-0.5 text-xs text-slate-300 sm:text-sm">
                            Siapkan workspace NLE untuk Auto Cut No Voice dan Auto Subtitle Hybrid.
                        </p>
                    </div>
                </div>

                <form method="POST" action="{{ route('projects.store') }}" class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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

            <!-- Galeri Studio Proyek + Pencarian & Filter -->
            <section class="rounded-2xl border border-slate-800 bg-[#0D1424] shadow-sm">
                <div class="flex flex-col gap-4 border-b border-slate-800 px-5 py-4 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <h2 class="text-base font-semibold text-white">Riwayat Proyek &amp; Subtitle</h2>
                        <p class="mt-0.5 text-xs text-slate-300">
                            Menampilkan <span class="font-semibold text-white">{{ $projects->count() }}</span> dari <span class="font-semibold text-white">{{ $projects->total() }}</span> proyek
                        </p>
                    </div>

                    <form method="GET" action="{{ route('dashboard') }}" class="flex flex-wrap items-end gap-2.5">
                        <div class="min-w-[190px] flex-1 sm:flex-none">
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
                    <!-- Studio Card Grid: 1 kolom HP, 2 kolom Tablet, 3 kolom Laptop/Desktop -->
                    <div class="grid gap-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
                        @foreach ($projects as $project)
                            @php($badgeClass = $statusBadgeClasses[$project->status] ?? $statusBadgeClasses['draft'])
                            <article class="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#070B14] transition hover:border-indigo-500/40">
                                <!-- Visual 16:9 Studio Thumbnail Header -->
                                <a
                                    href="{{ route('projects.editor', $project) }}"
                                    class="relative flex aspect-video items-center justify-center overflow-hidden border-b border-slate-800/80 bg-gradient-to-br from-slate-900 via-[#0B1120] to-indigo-950/30 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                                >
                                    <div class="flex flex-col items-center gap-2 text-center">
                                        <span class="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300 transition group-hover:scale-105 group-hover:bg-indigo-600 group-hover:text-white">
                                            <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                                <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                                            </svg>
                                        </span>
                                        <span class="max-w-[220px] truncate text-xs font-medium text-slate-300">
                                            {{ $project->source_filename ?: 'Siap pilih video lokal' }}
                                        </span>
                                    </div>

                                    <span class="absolute left-3 top-3 inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur {{ $badgeClass }}">
                                        {{ $project->status }}
                                    </span>

                                    <span class="absolute bottom-2.5 right-3 rounded bg-slate-950/85 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
                                        {{ $formatDuration($project->cut_duration_seconds ?? $project->source_duration_seconds) }}
                                    </span>
                                </a>

                                <!-- Metadata & Aksi -->
                                <div class="flex flex-1 flex-col justify-between gap-3 p-4">
                                    <div>
                                        <h3 class="truncate text-sm font-semibold text-white">
                                            {{ $project->title }}
                                        </h3>

                                        <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                                            <span class="rounded bg-slate-800 px-2 py-0.5 font-medium text-slate-200">
                                                {{ $project->transcription_source }}
                                            </span>
                                            <span class="rounded bg-indigo-500/15 px-2 py-0.5 font-medium text-indigo-300">
                                                {{ strtoupper($project->language) }}
                                            </span>
                                            <span class="text-slate-300">
                                                {{ $project->segments_count }} segmen
                                            </span>
                                        </div>

                                        <p class="mt-2 text-[11px] text-slate-400">
                                            Diperbarui {{ $project->updated_at?->diffForHumans() }}
                                        </p>
                                    </div>

                                    <div class="flex items-center gap-2 pt-1">
                                        <a
                                            href="{{ route('projects.editor', $project) }}"
                                            class="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[36px]"
                                        >
                                            Buka Editor
                                        </a>
                                        <a
                                            href="{{ route('projects.export.srt', $project) }}"
                                            class="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[36px]"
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
                                            aria-label="{{ 'Hapus proyek ' . $project->title }}"
                                            class="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 sm:min-h-[36px]"
                                        >
                                            Hapus
                                        </button>
                                    </div>
                                </div>
                            </article>
                        @endforeach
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

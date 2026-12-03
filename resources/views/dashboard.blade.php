<x-app-layout>
    <x-slot name="header">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <h2 class="text-xl font-semibold leading-tight text-gray-900">
                    Dasbor Proyek AutoCutSub
                </h2>
                <p class="text-sm text-gray-500">
                    Video besar tetap di browser Anda; riwayat subtitle `.srt`, parameter cut, dan preset gaya tersimpan aman di database.
                </p>
            </div>
        </div>
    </x-slot>

    <div class="py-8">
        <div class="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
            @if (session('status'))
                <div class="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                    {{ session('status') }}
                </div>
            @endif

            <!-- Buat Proyek Baru -->
            <section class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
                <h3 class="text-base font-semibold text-gray-900">Buat Proyek Baru</h3>
                <p class="mt-1 text-sm text-gray-500">
                    Mulai proyek baru untuk menjalankan Auto Cut No Voice dan Auto Subtitle Hybrid.
                </p>

                <form method="POST" action="{{ route('projects.store') }}" class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    @csrf

                    <div class="sm:col-span-2">
                        <label for="title" class="block text-xs font-semibold uppercase tracking-wide text-gray-600">
                            Judul Proyek
                        </label>
                        <input
                            id="title"
                            name="title"
                            type="text"
                            value="{{ old('title') }}"
                            required
                            placeholder="Contoh: Tutorial Laravel Hostinger Ep. 1"
                            class="mt-1 block w-full rounded-lg border-gray-300 text-sm shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                        >
                        <x-input-error :messages="$errors->get('title')" class="mt-1" />
                    </div>

                    <div>
                        <label for="language" class="block text-xs font-semibold uppercase tracking-wide text-gray-600">
                            Bahasa Audio
                        </label>
                        <select
                            id="language"
                            name="language"
                            class="mt-1 block w-full rounded-lg border-gray-300 text-sm shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            <option value="id" @selected(old('language', 'id') === 'id')>Bahasa Indonesia (id)</option>
                            <option value="en" @selected(old('language') === 'en')>English (en)</option>
                            <option value="auto" @selected(old('language') === 'auto')>Deteksi Otomatis</option>
                        </select>
                        <x-input-error :messages="$errors->get('language')" class="mt-1" />
                    </div>

                    <div>
                        <label for="transcription_mode" class="block text-xs font-semibold uppercase tracking-wide text-gray-600">
                            Mode Transkripsi
                        </label>
                        <select
                            id="transcription_mode"
                            name="transcription_mode"
                            class="mt-1 block w-full rounded-lg border-gray-300 text-sm shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            <option value="auto" @selected(old('transcription_mode', 'auto') === 'auto')>Auto Hybrid (API + Fallback)</option>
                            <option value="api" @selected(old('transcription_mode') === 'api')>Khusus Groq API</option>
                            <option value="local" @selected(old('transcription_mode') === 'local')>Khusus Lokal Browser</option>
                        </select>
                        <x-input-error :messages="$errors->get('transcription_mode')" class="mt-1" />
                    </div>

                    <div>
                        <label for="local_model" class="block text-xs font-semibold uppercase tracking-wide text-gray-600">
                            Model Lokal Fallback
                        </label>
                        <div class="mt-1 flex gap-2">
                            <select
                                id="local_model"
                                name="local_model"
                                class="block w-full rounded-lg border-gray-300 text-sm shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                            >
                                <option value="whisper-small" @selected(old('local_model', 'whisper-small') === 'whisper-small')>whisper-small (Akurat ID)</option>
                                <option value="whisper-base" @selected(old('local_model') === 'whisper-base')>whisper-base (Ringan)</option>
                            </select>
                            <button
                                type="submit"
                                class="inline-flex shrink-0 items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
                            >
                                Buat
                            </button>
                        </div>
                        <x-input-error :messages="$errors->get('local_model')" class="mt-1" />
                    </div>
                </form>
            </section>

            <!-- Daftar Riwayat Proyek -->
            <section class="rounded-xl border border-gray-200 bg-white shadow-sm">
                <div class="flex items-center justify-between border-b border-gray-200 px-6 py-4">
                    <h3 class="text-base font-semibold text-gray-900">Riwayat Proyek &amp; Subtitle</h3>
                    <span class="text-xs font-medium text-gray-500">Total: {{ $projects->total() }} proyek</span>
                </div>

                @if ($projects->isEmpty())
                    <div class="px-6 py-12 text-center">
                        <p class="text-sm font-medium text-gray-700">Belum ada proyek tersimpan.</p>
                        <p class="mt-1 text-xs text-gray-500">Buat proyek pertama Anda menggunakan formulir di atas.</p>
                    </div>
                @else
                    <div class="overflow-x-auto">
                        <table class="min-w-full divide-y divide-gray-200 text-sm">
                            <thead class="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                                <tr>
                                    <th class="px-6 py-3">Proyek</th>
                                    <th class="px-6 py-3">Sumber &amp; Bahasa</th>
                                    <th class="px-6 py-3">Segmen SRT</th>
                                    <th class="px-6 py-3">Status</th>
                                    <th class="px-6 py-3">Diperbarui</th>
                                    <th class="px-6 py-3 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-100 bg-white">
                                @foreach ($projects as $project)
                                    <tr class="hover:bg-gray-50/80">
                                        <td class="px-6 py-4">
                                            <div class="font-semibold text-gray-900">{{ $project->title }}</div>
                                            <div class="mt-0.5 text-xs text-gray-500">
                                                {{ $project->source_filename ?: 'File video lokal belum dipilih' }}
                                            </div>
                                        </td>
                                        <td class="px-6 py-4">
                                            <div class="flex flex-wrap items-center gap-1.5">
                                                <span class="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                                                    {{ $project->transcription_source }}
                                                </span>
                                                <span class="inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                                                    {{ strtoupper($project->language) }}
                                                </span>
                                            </div>
                                        </td>
                                        <td class="px-6 py-4 text-gray-700">
                                            {{ $project->segments_count }} segmen
                                        </td>
                                        <td class="px-6 py-4">
                                            <span class="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                                {{ $project->status }}
                                            </span>
                                        </td>
                                        <td class="px-6 py-4 text-xs text-gray-500">
                                            {{ $project->updated_at?->diffForHumans() }}
                                        </td>
                                        <td class="px-6 py-4 text-right">
                                            <div class="inline-flex items-center gap-2">
                                                <a
                                                    href="{{ route('projects.editor', $project) }}"
                                                    class="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
                                                >
                                                    Buka Editor
                                                </a>
                                                <a
                                                    href="{{ route('projects.export.srt', $project) }}"
                                                    class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
                                                >
                                                    Unduh .SRT
                                                </a>
                                                <form
                                                    method="POST"
                                                    action="{{ route('projects.destroy', $project) }}"
                                                    onsubmit="return confirm('Hapus proyek ini beserta seluruh segmen subtitle-nya?')"
                                                >
                                                    @csrf
                                                    @method('DELETE')
                                                    <button
                                                        type="submit"
                                                        class="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                                                    >
                                                        Hapus
                                                    </button>
                                                </form>
                                            </div>
                                        </td>
                                    </tr>
                                @endforeach
                            </tbody>
                        </table>
                    </div>

                    @if ($projects->hasPages())
                        <div class="border-t border-gray-200 px-6 py-4">
                            {{ $projects->links() }}
                        </div>
                    @endif
                @endif
            </section>
        </div>
    </div>
</x-app-layout>

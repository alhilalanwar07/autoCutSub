<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>{{ config('app.name', 'AutoCutSub') }} — Editor Video Auto Cut & Auto Subtitle Hybrid</title>
        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=figtree:400,500,600,700&display=swap" rel="stylesheet" />
        @vite(['resources/css/app.css', 'resources/js/app.js'])
    </head>
    <body class="min-h-screen bg-slate-950 text-slate-100 antialiased">
        <div class="relative isolate overflow-hidden">
            <header class="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
                <div class="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
                    <a href="{{ url('/') }}" class="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white">
                        <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-extrabold text-white">AC</span>
                        <span>AutoCutSub</span>
                    </a>

                    <nav class="flex items-center gap-3">
                        @auth
                            <a href="{{ route('dashboard') }}" class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500">
                                Buka Dasbor
                            </a>
                        @else
                            <a href="{{ route('login') }}" class="rounded-lg px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800 hover:text-white">
                                Masuk
                            </a>
                            @if (config('autocutsub.allow_registration'))
                                <a href="{{ route('register') }}" class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500">
                                    Daftar Akun
                                </a>
                            @endif
                        @endauth
                    </nav>
                </div>
            </header>

            <main class="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
                <div class="max-w-3xl">
                    <span class="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-300">
                        100% Video Diproses di Browser &bull; Hybrid Groq + Lokal Whisper
                    </span>
                    <h1 class="mt-6 text-4xl font-bold tracking-tight text-white sm:text-5xl">
                        Potong Jeda Hening &amp; Buat Subtitle Akurat Tanpa Upload Video Besar
                    </h1>
                    <p class="mt-5 text-lg leading-relaxed text-slate-300">
                        AutoCutSub menggabungkan pemrosesan audio/video client-side lewat Web Audio API + FFmpeg.wasm dengan transkripsi cepat Groq Whisper API serta fallback otomatis ke model lokal di browser.
                    </p>

                    <div class="mt-8 flex flex-wrap items-center gap-4">
                        @auth
                            <a href="{{ route('dashboard') }}" class="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500">
                                Masuk ke Dasbor Proyek
                            </a>
                        @else
                            <a href="{{ route('login') }}" class="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500">
                                Mulai Sekarang (Login)
                            </a>
                            @if (config('autocutsub.allow_registration'))
                                <a href="{{ route('register') }}" class="rounded-xl border border-slate-700 bg-slate-900 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800">
                                    Buat Akun Baru
                                </a>
                            @endif
                        @endauth
                    </div>
                </div>

                <section class="mt-16 grid gap-6 md:grid-cols-2">
                    <div class="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
                        <div class="text-xs font-semibold uppercase tracking-wider text-emerald-400">Fitur Inti 01</div>
                        <h2 class="mt-2 text-xl font-semibold text-white">Auto Cut No Voice (100% Client-Side)</h2>
                        <p class="mt-2 text-sm leading-relaxed text-slate-300">
                            Deteksi bagian hening secara presisi menggunakan Web Audio API dengan kontrol threshold dB, durasi jeda minimum, dan padding kata agar ujung kalimat tidak terpotong, lalu gabungkan klip langsung via FFmpeg.wasm.
                        </p>
                    </div>

                    <div class="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
                        <div class="text-xs font-semibold uppercase tracking-wider text-indigo-400">Fitur Inti 02</div>
                        <h2 class="mt-2 text-xl font-semibold text-white">Auto Subtitle Hybrid (Groq + Whisper Lokal)</h2>
                        <p class="mt-2 text-sm leading-relaxed text-slate-300">
                            Ekstrak audio MP3 ringan (16 kHz) dari video hasil cut untuk ditranskripsi oleh Groq <code class="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-indigo-300">whisper-large-v3-turbo</code>. Jika kuota habis atau offline, browser otomatis beralih ke <code class="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-indigo-300">whisper-small</code> / <code class="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-indigo-300">whisper-base</code> lokal.
                        </p>
                    </div>
                </section>
            </main>
        </div>
    </body>
</html>

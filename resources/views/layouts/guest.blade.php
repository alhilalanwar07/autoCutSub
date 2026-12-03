<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="dark">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        <title>{{ config('app.name', 'AutoCutSub') }}</title>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg">

        @vite(['resources/css/app.css', 'resources/js/app.js'])
    </head>
    <body class="min-h-screen bg-slate-950 font-sans text-slate-100 antialiased selection:bg-indigo-500/30 selection:text-indigo-200">
        <a
            href="#main-content"
            class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
            Lewati ke konten utama
        </a>

        <main
            id="main-content"
            class="flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6"
        >
            <div class="mb-6 text-center">
                <a
                    href="/"
                    class="inline-flex items-center gap-3 rounded-xl px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                    <x-application-logo class="h-10 w-10" />
                    <span class="text-xl font-bold tracking-tight text-white">AutoCutSub</span>
                </a>
            </div>

            <div class="w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 px-6 py-6 shadow-2xl shadow-black/40 sm:max-w-md">
                {{ $slot }}
            </div>
        </main>
    </body>
</html>

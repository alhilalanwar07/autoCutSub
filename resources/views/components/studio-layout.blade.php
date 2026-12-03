<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="dark">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        <title>{{ config('app.name', 'AutoCutSub') }} — Studio Editor</title>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg">

        @vite(['resources/css/app.css', 'resources/js/app.js'])
        @stack('scripts')
    </head>
    <body class="h-[100dvh] overflow-hidden bg-[#070B14] font-sans text-slate-100 antialiased select-none selection:bg-indigo-500/30 selection:text-indigo-200">
        <a
            href="#main-content"
            class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
            Lewati ke ruang kerja editor
        </a>

        {{ $slot }}
    </body>
</html>

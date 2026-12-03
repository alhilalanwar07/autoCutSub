@props(['active'])

@php
$classes = ($active ?? false)
    ? 'flex min-h-[44px] w-full items-center border-l-4 border-indigo-400 bg-indigo-500/15 pe-4 ps-3 py-2 text-start text-base font-medium text-indigo-200 transition duration-150 ease-in-out focus:bg-indigo-500/20 focus:outline-none'
    : 'flex min-h-[44px] w-full items-center border-l-4 border-transparent pe-4 ps-3 py-2 text-start text-base font-medium text-slate-300 transition duration-150 ease-in-out hover:border-slate-600 hover:bg-slate-800 hover:text-white focus:bg-slate-800 focus:text-white focus:outline-none';
@endphp

<a {{ $attributes->merge(['class' => $classes]) }}>
    {{ $slot }}
</a>

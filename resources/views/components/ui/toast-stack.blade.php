<div
    class="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    aria-label="Notifikasi Editor"
>
    <template x-for="toast in toasts" :key="toast.id">
        <div
            :role="toast.type === 'error' ? 'alert' : 'status'"
            :aria-live="toast.type === 'error' ? 'assertive' : 'polite'"
            :class="{
                'border-emerald-500/40 bg-slate-900/95 text-emerald-200': toast.type === 'success',
                'border-rose-500/40 bg-slate-900/95 text-rose-200': toast.type === 'error',
                'border-amber-500/40 bg-slate-900/95 text-amber-200': toast.type === 'warning',
                'border-indigo-500/40 bg-slate-900/95 text-slate-100': toast.type === 'info'
            }"
            class="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs shadow-2xl shadow-black/50 backdrop-blur"
        >
            <div class="flex-1 space-y-2">
                <p class="leading-relaxed" x-text="toast.message"></p>
                <template x-if="toast.action">
                    <button
                        type="button"
                        @click="handleToastAction(toast)"
                        class="inline-flex min-h-[34px] items-center rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                        x-text="toast.action.label"
                    ></button>
                </template>
            </div>

            <button
                type="button"
                @click="dismissToast(toast.id)"
                aria-label="Tutup notifikasi"
                class="inline-flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
                <span aria-hidden="true">&times;</span>
            </button>
        </div>
    </template>
</div>

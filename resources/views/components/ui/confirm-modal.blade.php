<div
    x-data="{
        open: false,
        title: 'Konfirmasi Hapus',
        message: 'Apakah Anda yakin ingin melanjutkan tindakan ini?',
        confirmText: 'Hapus',
        action: '',
        method: 'DELETE',
        openModal(detail) {
            this.title = detail?.title || 'Konfirmasi Hapus';
            this.message = detail?.message || 'Apakah Anda yakin ingin melanjutkan tindakan ini?';
            this.confirmText = detail?.confirmText || 'Hapus';
            this.action = detail?.action || '';
            this.method = detail?.method || 'DELETE';
            this.open = true;
            this.$nextTick(() => this.$refs.cancelBtn?.focus());
        },
        closeModal() {
            this.open = false;
        }
    }"
    x-on:open-confirm-modal.window="openModal($event.detail)"
    x-on:keydown.escape.window="if (open) closeModal()"
    x-show="open"
    x-cloak
    role="dialog"
    aria-modal="true"
    aria-labelledby="confirm-modal-title"
    class="fixed inset-0 z-50 flex items-center justify-center p-4"
>
    <div
        x-show="open"
        x-transition.opacity
        @click="closeModal()"
        class="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
    ></div>

    <div
        x-show="open"
        x-transition
        class="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl"
    >
        <h2 id="confirm-modal-title" class="text-base font-semibold text-white" x-text="title"></h2>
        <p class="mt-2 text-sm leading-relaxed text-slate-300" x-text="message"></p>

        <form method="POST" :action="action" class="mt-6 flex flex-wrap justify-end gap-2.5">
            @csrf
            <input type="hidden" name="_method" :value="method">

            <button
                type="button"
                x-ref="cancelBtn"
                @click="closeModal()"
                class="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:min-h-[38px]"
            >
                Batal
            </button>

            <button
                type="submit"
                class="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 sm:min-h-[38px]"
                x-text="confirmText"
            ></button>
        </form>
    </div>
</div>

# Dokumen Audit Kesiapan Produksi — AutoCutSub

**Target Rilis:** Production (Hostinger Shared Hosting + Hybrid Client-Side FFmpeg.wasm & Whisper)  
**Cakupan Audit:** Front-End Architecture, Design System & Visual Polish, UI/UX & Accessibility (WCAG 2.2 AA), Core Web Vitals & Asset Optimization.

---

## Pilar 1: Clean Code & Kode Ramah Developer (Maintainability & DX)

### 1.1 Prinsip Penulisan Kode (SOLID, DRY, KISS) & Type Safety
- **Item Pemeriksaan:** Pemisahan tanggung jawab (*Single Responsibility Principle*) antara HTTP API client, state store Alpine.js, Web Worker client, parser `.srt`, riwayat undo/redo, serta penghapusan boilerplate/dead dependency (`axios`, `bootstrap.js`, `@tailwindcss/vite`).
- **Pass Criteria:**
  - Tidak ada berkas TypeScript monolitik > 350–400 baris atau menampung UI state + network fetch + logika parsing sekaligus.
  - `npx tsc --noEmit` lulus dengan `strict: true` dan nol pemakaian `any` eksplisit.
  - Fungsi pembantu bersifat *pure function* agar mudah diuji unit (Vitest) tanpa ketergantungan DOM/browser penuh.
- **Bad Practice vs Best Practice:**

```ts
// Bad Practice — fetch API, manipulasi DOM, dan state UI menumpuk dalam 1 berkas (1.153 baris)
async saveNewPreset() {
    const res = await fetch(this.endpoints.presetsUrl, {
        method: 'POST',
        headers: { 'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '' },
        body: JSON.stringify({ name: this.newPresetName }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

// Best Practice — HTTP client terisolasi di resources/ts/api/projectApi.ts
const created = await this.apiClient.createPreset({
    name,
    settings: this.project.style_preset,
    is_default: this.newPresetDefault,
});
```

- **Rekomendasi Tools:** TypeScript (`strict: true`), Vitest + `jsdom`, Laravel Pint.

### 1.2 Pengorganisasian Struktur Folder yang Scalable
- **Item Pemeriksaan:** Struktur `resources/ts/`, `resources/views/components/`, dan `tests/ts/`.
- **Pass Criteria:**
  - `resources/ts/` terbagi ke folder domain: `api/`, `audio/`, `state/`, `subtitles/`, `workers/`.
  - Entry point `resources/ts/editor.ts` bertindak sebagai *bootstrapper* tipis (< 25 baris).
  - `resources/views/projects/editor.blade.php` bertindak sebagai komposer tata letak (< 90 baris) yang memanggil komponen Blade `x-editor.*` dan `x-ui.*`.
- **Rekomendasi Tools:** Struktur modul ESNext + Blade Anonymous Components.

### 1.3 Setup Linting, Formatting & Pre-Commit Hooks
- **Item Pemeriksaan:** ESLint 9 Flat Config, Prettier + `prettier-plugin-tailwindcss`, dan Husky + `lint-staged`.
- **Pass Criteria:**
  - `npm run check` (`tsc --noEmit && eslint && prettier --check && vitest run`) wajib keluar dengan kode 0 sebelum merge/push.
  - `scripts/setup-husky.mjs` aman terhadap lingkungan CI atau shared hosting (`--omit=dev`) saat instalasi produksi tanpa `.git`.
- **Rekomendasi Tools:** ESLint 9 (`typescript-eslint`), Prettier (`prettier-plugin-tailwindcss`), Husky v9, `lint-staged`.

**Checklist Remediasi Pilar 1:**
- [x] Hapus `axios`, `resources/js/bootstrap.js`, dan `@tailwindcss/vite`.
- [x] Pecah `resources/ts/editor.ts` menjadi modul `api/projectApi.ts`, `workers/whisperClient.ts`, `subtitles/overlayStyle.ts`, `subtitles/srtParser.ts`, `subtitles/segmentHistory.ts`, `state/editorStore.ts`.
- [x] Tambahkan ESLint 9, Prettier + Tailwind plugin, Husky + `lint-staged`, dan 5 suite Vitest di `tests/ts/`.

---

## Pilar 2: UI Modern & Konsistensi Estetika (Visual Polish)

### 2.1 Implementasi Design System & Design Tokens
- **Item Pemeriksaan:** Konsistensi tema warna antara halaman publik, Auth (Breeze), Profil, Dasbor, dan Studio Editor.
- **Pass Criteria:**
  - Seluruh aplikasi mengadopsi **Unified Dark Studio** lewat semantic CSS custom properties di `:root` (`--surface-canvas`, `--surface-card`, `--surface-elevated`, `--border-subtle`, `--text-primary`, `--text-muted`, `--accent-primary`, `--accent-success`, `--accent-danger`) beserta `color-scheme: dark`.
  - Komponen modal dan dropdown Breeze bebas dari card putih terang yang bertabrakan dengan tema studio.
- **Bad Practice vs Best Practice:**

```css
/* Bad Practice — halaman dashboard putih terang sementara editor dark slate */
<div class="min-h-screen bg-gray-100">...</div>

/* Best Practice — token studio konsisten di seluruh rute */
:root {
    color-scheme: dark;
    --surface-canvas: #020617;
    --surface-card: #0f172a;
}
```

- **Rekomendasi Tools:** Tailwind CSS v3 + CSS Custom Properties + Chrome DevTools Computed Styles.

### 2.2 Layout Modern & Stabilitas Visual (`aspect-video`, Grid, Flexbox)
- **Item Pemeriksaan:** Stage video preview, tata letak dasbor, dan kartu auth/profil.
- **Pass Criteria:**
  - Wadah video player terkunci dengan `aspect-video` sehingga tidak ada lompatan tinggi saat transisi dari dropzone ke `<video>`.
  - Dasbor menampilkan daftar kartu mobile (`md:hidden`) agar bebas scroll horizontal di viewport `< 768px`, dan tabel penuh di desktop (`hidden md:block`).
- **Rekomendasi Tools:** Chrome DevTools Device Toolbar (`375px`, `768px`, `1440px`).

### 2.3 Loading State Estetik & Mikro-Animasi
- **Item Pemeriksaan:** Indikator analisis waveform, progress FFmpeg/Whisper, dan hormat terhadap `prefers-reduced-motion`.
- **Pass Criteria:**
  - Skeleton pulse overlay (`aria-busy="true"`) muncul di atas kanvas waveform selama `isAnalyzingAudio` aktif.
  - Seluruh progress bar memiliki atribut ARIA (`role="progressbar"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`).
  - Media query `@media (prefers-reduced-motion: reduce)` menonaktifkan transisi/animasi berlebih.
- **Rekomendasi Tools:** Chrome DevTools Rendering (`Emulate prefers-reduced-motion`).

**Checklist Remediasi Pilar 2:**
- [x] Definisikan Design Tokens Dark Studio di `resources/css/app.css` & `tailwind.config.js`.
- [x] Selaraskan seluruh Breeze views, layouts, components, dashboard, dan welcome page ke Dark Studio.
- [x] Kunci wadah preview video dengan `aspect-video` dan tambahkan skeleton waveform.

---

## Pilar 3: UX Terkini & Interaksi Intuitif (User Experience)

### 3.1 Responsivitas & Touch Targets (`>= 44–48px`)
- **Item Pemeriksaan:** Tombol aksi toolbar, tombol segmen mobile, hamburger navigasi, dan aksi baris dasbor.
- **Pass Criteria:**
  - Kontrol interaktif memiliki tinggi minimal `min-h-[44px]` pada mobile (`sm:min-h-[34px]`/`38px` pada desktop bila padat) dan jarak aman antar tombol (`gap-2`).
- **Rekomendasi Tools:** Chrome DevTools Mobile Emulation & Touch Target Inspector.

### 3.2 Form Handling Modern & Inline Validation
- **Item Pemeriksaan:** Editor segmen subtitle (start/end/text), form filter dasbor, dan pencarian/penggantian teks massal.
- **Pass Criteria:**
  - Validasi waktu segmen berjalan real-time (menandai `end_seconds <= start_seconds`, negatif, teks kosong, atau overlap dengan segmen berikutnya) lengkap dengan `aria-invalid` dan `role="alert"`.
  - Fitur produktivitas Pro Studio tersedia: Undo/Redo (30 langkah), Impor `.SRT` lokal, Split & Merge segmen, Cari & Ganti massal, dan 3 template gaya cepat.
- **Rekomendasi Tools:** Vitest (`segmentHistory.test.ts`, `srtParser.test.ts`).

### 3.3 Aksesibilitas (WCAG 2.2 AA) & Navigasi Keyboard
- **Item Pemeriksaan:** Atribut `id`, `name`, `<label for>`, kontras warna, skip-to-content, modal konfirmasi aksesibel, dan pintasan keyboard.
- **Pass Criteria:**
  - **0 issues** pada Chrome DevTools Issues panel (*No label associated with a form field* & *id/name attribute*).
  - Skip-to-content link tersedia pada layout utama (`<a href="#main-content">`).
  - Kontras teks terhadap `bg-slate-900`/`slate-950` minimal `>= 4.5:1` (hindari teks abu-abu pudar `text-slate-500` untuk informasi penting).
  - Mengganti native `window.confirm()` dengan `<x-ui.confirm-modal />` aksesibel + keyboard `Escape`.
  - Pintasan keyboard studio: `Space` (play/pause), `Alt+ArrowLeft/Right` (±2 dtk), `Ctrl+S` (simpan), `Ctrl+Z` / `Ctrl+Shift+Z` (undo/redo), `?` (daftar pintasan).
- **Bad Practice vs Best Practice:**

```html
<!-- Bad Practice — memicu 12 DevTools A11y issues karena tanpa for/id/name -->
<label class="text-[11px] font-semibold">Bahasa</label>
<select x-model="project.language">...</select>

<!-- Best Practice — keterikatan label eksplisit + id + name -->
<label for="sub-language" class="block text-[11px] font-semibold uppercase tracking-wide text-slate-300">Bahasa</label>
<select id="sub-language" name="language" x-model="project.language">...</select>
```

- **Rekomendasi Tools:** Chrome DevTools Issues Panel, Lighthouse Accessibility, Keyboard-only Tab Audit.

### 3.4 Feedback Instan (Toast Notification Stack)
- **Item Pemeriksaan:** Pemberitahuan sukses, error, dan aksi fallback Whisper lokal.
- **Pass Criteria:**
  - Notifikasi melayang di pojok kanan bawah (`fixed bottom-4 right-4 z-50`) dengan `aria-live="polite"` / `role="alert"`, tidak menggeser tata letak halaman (*zero layout shift*).
- **Rekomendasi Tools:** `<x-ui.toast-stack />` + `editorStore.ts`.

**Checklist Remediasi Pilar 3:**
- [x] Pasangkan `<label for>`, `id`, dan `name` ke 100% kontrol di editor & dasbor (termasuk baris segmen dinamis `:for` / `:id` / `:name`).
- [x] Ganti alert statis editor dengan Toast Stack + tombol aksi fallback Whisper lokal, dan ganti `confirm()` dasbor dengan `<x-ui.confirm-modal />`.
- [x] Tambahkan pintasan keyboard + modal bantuan, Undo/Redo, Impor `.SRT`, Split/Merge, dan Cari & Ganti.

---

## Pilar 4: Performa Render & Optimasi Tampilan

### 4.1 Core Web Vitals (CLS, LCP, INP)
- **Item Pemeriksaan:** Pergeseran tata letak saat load video/toast (CLS), waktu muat halaman & aset font (LCP), dan responsivitas slider waveform/drag (INP).
- **Pass Criteria:**
  - `CLS = 0` berkat stage video `aspect-video` terkunci dan floating toast overlay.
  - Menggambar ulang kanvas waveform di-throttle via `requestAnimationFrame` agar slider `Threshold` / `Min Silence` / `Padding` dan event `timeupdate` tidak memicu layout/paint thrashing.
  - Penghapusan `axios` + `bootstrap.js` menyusutkan bundle `app.js` dari `115.74 kB` menjadi < `55 kB` raw.
- **Rekomendasi Tools:** Chrome DevTools Performance Panel, Vite Build Analyzer / Rollup output.

### 4.2 Optimasi Aset Visual & Font Self-Hosted
- **Item Pemeriksaan:** Penghapusan dependensi font pihak ketiga (`fonts.bunny.net`), format `.woff2` untuk web vs `.ttf` untuk `FFmpeg.wasm`, dan ikon tab SVG.
- **Pass Criteria:**
  - 0 permintaan eksternal ke `fonts.bunny.net` di seluruh halaman Blade.
  - CSS `@font-face` memuat `Poppins` (400/500/600/700) dan `Lato` (400/700) format `.woff2` self-hosted dengan `font-display: swap`, sementara keempat berkas `.ttf` di `public/fonts/` tetap dipertahankan utuh khusus untuk `libass`/`drawtext` di `FFmpeg.wasm`.
  - `public/favicon.svg` terpasang di seluruh layout (tidak ada error `404 /favicon.ico` atau ikon kosong).
- **Rekomendasi Tools:** Chrome DevTools Network Panel, `scripts/copy-ffmpeg-assets.mjs`.

**Checklist Remediasi Pilar 4:**
- [x] Hapus semua referensi `fonts.bunny.net` dan pasang `<link rel="icon" type="image/svg+xml" href="/favicon.svg">`.
- [x] Salin `.woff2` Latin dari `@fontsource/poppins` & `@fontsource/lato` saat `npm run build` tanpa mengganggu `.ttf` untuk FFmpeg.
- [x] Terapkan `requestAnimationFrame` throttle pada `scheduleWaveformRedraw()`.

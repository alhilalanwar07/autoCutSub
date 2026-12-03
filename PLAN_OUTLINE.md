# Rencana Garis Besar Proyek: AutoCutSub

> **Status:** Garis Besar Terkonfirmasi (*Decisions Locked*). Rencana teknis detail (skema tabel database, daftar file, kontrak endpoint, dan detail konfigurasi Vite/Workers) akan disusun setelah berpindah workspace ke `c:\laragon\www\AutoCutSub`.

---

## Keputusan Teknis yang Sudah Ditetapkan

1. **Stack Frontend (Paling Ringan):** **Blade + Alpine.js + Vanilla TypeScript** melalui Laravel Vite, ditambah Web Workers terpisah untuk `FFmpeg.wasm` dan `Transformers.js`.
2. **Autentikasi:** **Pakai Login** menggunakan **Laravel Breeze (Blade stack)** lengkap dengan proteksi route `auth`, pembatasan rate limit (`throttle`), serta opsi kontrol pendaftaran (`ALLOW_REGISTRATION`) di `.env`.
3. **Model Fallback Lokal & Penyimpanan Database:**
   - **Default Model Fallback:** **`whisper-small` (quantized via `Transformers.js`)** sebagai pilihan terbaik untuk akurasi transkripsi Bahasa Indonesia, disertai toggle ke **`whisper-base`** bagi perangkat dengan RAM lebih kecil atau koneksi lambat.
   - **Penyimpanan Riwayat:** Menyimpan **riwayat proyek, segmen subtitle / file `.srt`, dan preset gaya subtitle** di database (MySQL/SQLite per `user_id`) — file video besar tidak pernah disimpan di server.
4. **Target Versi PHP:** **PHP 8.5** (sudah selaras langsung antara Laragon lokal `PHP 8.5.8` dan hPanel Hostinger `PHP 8.5`).

---

## Tujuan Proyek

Membangun aplikasi web editor video berbasis **Laravel + Vite (PHP 8.5)** yang dirancang khusus agar bisa berjalan di **Shared Hosting Hostinger** (tanpa VPS, tanpa Docker, dan tanpa FFmpeg terpasang di server). Fokus aplikasi pada **2 fitur inti** tanpa Chat AI:

1. **Auto Cut No Voice (100% Client-Side):** Deteksi bagian tanpa suara (*silence*) dan pemotongan video langsung di browser menggunakan `Web Audio API` + `FFmpeg.wasm` tanpa mengunggah file video besar ke server.
2. **Auto Subtitle Hybrid (API Utama + Fallback Lokal Otomatis):**
   - **Jalur Utama (Opsi B):** Mengekstrak audio MP3 ringan di browser lalu mengirimnya ke backend Laravel terautentikasi (`POST /api/transcribe`) → **Groq Whisper API (`whisper-large-v3-turbo`)** untuk hasil cepat dan akurat.
   - **Jalur Cadangan (Opsi A — Otomatis):** Jika kuota API habis (`429`), kredensial/saldo bermasalah (`401`/`402`/`403`), atau server error (`5xx`), Laravel mengembalikan respons fallback sehingga browser otomatis beralih menjalankan **Whisper lokal di browser (`Transformers.js`, default `whisper-small` + opsi `whisper-base`)**.

---

## Arsitektur Garis Besar

```mermaid
flowchart TD
    L["Login User (Laravel Breeze + Blade)"] --> A["Video Lokal di Browser (Tanpa Upload Video ke Server)"]
    A --> B["1. Auto Cut No Voice (Web Audio API + FFmpeg.wasm Worker)"]
    B --> C["2. Ekstrak Audio MP3 Ringan (Dari Video Hasil Cut)"]
    C --> D["3. Laravel Backend Terautentikasi (POST /api/transcribe)"]
    D --> E["Groq Whisper API (whisper-large-v3-turbo)"]
    E -->|"HTTP 200 Sukses"| G["Format Subtitle Seragam (start, end, text)"]
    E -->|"429 Kuota Habis / 401-403 / 5xx"| F["Respons JSON (fallback: true) -> Whisper Lokal Browser (Transformers.js: whisper-small / base)"]
    F --> G
    G --> H["4. Editor Subtitle & Styling + Auto-Save Riwayat/SRT ke DB"]
    H --> I["5. Ekspor .SRT atau Burn-in MP4 Permanen (FFmpeg.wasm)"]
```

---

## Fase Pengembangan (Garis Besar)

### Fase 1 — Setup Laravel 13 (PHP 8.5), Auth & Fondasi Shared Hosting
- Inisialisasi proyek Laravel baru di `c:\laragon\www\AutoCutSub` dengan target **PHP 8.5** dan **Laravel Breeze (Blade + Alpine.js)** untuk sistem login.
- Konfigurasi `.env` untuk `GROQ_API_KEY` (serta opsi key cadangan), `ALLOW_REGISTRATION`, dan koneksi database (MySQL untuk Hostinger / SQLite untuk uji lokal).
- Pembuatan Laravel Middleware `CrossOriginIsolation` untuk menyuntikkan header `Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Embedder-Policy: credentialless` khusus pada route editor terautentikasi.
- Penyiapan `.htaccess` ramah LiteSpeed Shared Hosting serta struktur siap deploy ke `public_html`.

### Fase 2 — Database Riwayat Proyek/SRT & Backend API Transkripsi
- Migrasi tabel `projects` (judul, metadata video lokal seperti nama/durasi/parameter silence, sumber transkrip `groq`/`local`, preset gaya subtitle, dan `user_id`) serta `subtitle_segments` atau penyimpanan JSON/SRT terstruktur.
- CRUD endpoint ringan (`ProjectController`) untuk membuat, membuka ulang riwayat `.srt`, menyunting, dan mengekspor `.srt` langsung dari proyek tersimpan.
- `TranscribeController` (`POST /api/transcribe` dilindungi `auth` + `throttle`): validasi upload audio ringan (`<= 25 MB`), panggil Groq Whisper API, dan kembalikan `{ "fallback": true, "reason": "..." }` secara otomatis bila kuota habis (`429`), key bermasalah (`401`/`402`/`403`), atau server error (`5xx`).

### Fase 3 — Frontend Auto Cut No Voice (Blade + Alpine + Vanilla TS)
- Input video lokal (drag-and-drop) dan pembacaan sinyal audio lewat `Web Audio API` (termasuk saat membuka ulang proyek dari riwayat untuk re-proses/ekspor).
- Visualisasi *waveform* dan kontrol ambang jeda hening: threshold volume (`dB`), durasi diam minimum (ms), dan *padding* aman agar ujung kata tidak terpotong.
- Pemotongan dan penggabungan klip di background Web Worker menggunakan `FFmpeg.wasm` + preview hasil cut.

### Fase 4 — Frontend Auto Subtitle Hybrid, Fallback Model & Editor
- Ekstraksi audio MP3 mono ringan (16 kHz) dari **video hasil Auto Cut** agar timestamp subtitle 100% sinkron.
- Pemanggilan `/api/transcribe` dengan fallback otomatis ke **Transformers.js Web Worker**: default **`whisper-small`** (terbaik untuk Bahasa Indonesia) dengan opsi pemilih ke **`whisper-base`** (lebih ringan) + cache model di IndexedDB/CacheStorage browser.
- Penyediaan pemilih mode manual (*Auto Hybrid / Khusus API / Khusus Lokal Offline*).
- Editor interaktif untuk koreksi teks/timing subtitle, pengaturan gaya (font, ukuran, warna, outline, posisi), auto-save riwayat proyek/`.srt` ke database Laravel, serta ekspor ke `.srt` dan *burn-in* permanen ke MP4 via `FFmpeg.wasm`.

### Fase 5 — Pengujian & Panduan Deploy Hostinger Shared Hosting
- Automated feature tests Laravel (login/auth guard, kepemilikan riwayat proyek per user, header COOP/COEP di route editor, validasi upload audio, mock Groq sukses `200`, dan simulasi fallback `429`/`401`/`500`).
- Build aset produksi Vite (`npm run build`), uji alur lengkap di browser lokal Laragon, dan penyusunan panduan deploy ke Shared Hosting Hostinger (hPanel PHP 8.5 + MySQL + SSL).

---

## Catatan Teknis & Risiko Penting

> [!IMPORTANT]
> **Kesesuaian Versi PHP 8.5 & Tooling Lokal**
> Lingkungan lokal Laragon terdeteksi menggunakan **PHP 8.5.8**, **Composer 2.8.12**, **Node v24.11.1**, dan **npm 11.16.0**, dan Hostinger juga diset pada **PHP 8.5**. Pastikan seluruh ekstensi PHP yang diperlukan Laravel (seperti `curl`, `fileinfo`, `mbstring`, `openssl`, `pdo_mysql`) aktif di menu PHP Extensions hPanel.

> [!IMPORTANT]
> **Syarat Wajib Browser untuk Hybrid Client-Side**
> 1. Domain/subdomain di Hostinger wajib aktif **HTTPS (SSL)** agar `FFmpeg.wasm`, `Web Audio API`, dan `WebGPU` diizinkan berjalan oleh browser.
> 2. Gunakan header `Cross-Origin-Embedder-Policy: credentialless` hanya pada route editor (tidak di seluruh aplikasi) agar multi-thread `FFmpeg.wasm` aktif tanpa memblokir aset eksternal atau unduhan model Whisper dari Hugging Face CDN saat fallback lokal berjalan.

> [!WARNING]
> **Urutan Proses & Riwayat Proyek Tanpa Upload Video**
> 1. **Auto Cut No Voice wajib dijalankan sebelum Auto Subtitle**, lalu ekstraksi audio diambil dari video hasil cut supaya timestamp sinkron.
> 2. Karena video tidak di-upload ke Shared Hosting, tabel riwayat proyek menyimpan **SRT, segmen teks, preset gaya, dan parameter cut** di database; jika pengguna membuka riwayat untuk export video ulang, browser cukup meminta file video lokal terkait (atau langsung unduh `.srt` kapan saja).

---

## Verifikasi Garis Besar (Rencana Pengujian Saat Implementasi)

- **Automated Tests (Laravel):** `php artisan test` untuk menguji autentikasi login, otorisasi riwayat proyek/SRT, keberadaan header COOP/COEP, validasi `/api/transcribe`, mock Groq HTTP `200`, serta simulasi fallback HTTP `429`/`401`/`500`.
- **Build Produksi:** `npm run build` memastikan seluruh bundle Blade/Alpine/TypeScript serta Web Worker `FFmpeg.wasm` & `Transformers.js` terkompilasi ke `public/build`.
- **Manual End-to-End Verification di Browser:**
  1. Uji login, buat proyek baru, jalankan *Auto Cut No Voice*, lalu periksa hasil potongan tidak memotong kata.
  2. Uji *Auto Subtitle* jalur Groq API hingga tersimpan otomatis ke riwayat database dan bisa diunduh `.srt` maupun *burn-in* MP4.
  3. Uji *Auto Subtitle* dengan simulasi API key habis/salah (`fallback: true`) untuk memastikan perpindahan otomatis ke `whisper-small`/`whisper-base` di browser berjalan mulus.

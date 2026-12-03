# AutoCutSub

Aplikasi web editor video berbasis **Laravel 13 (PHP 8.5) + Vite + Alpine.js + Vanilla TypeScript** yang dirancang agar dapat berjalan di **Shared Hosting Hostinger** tanpa VPS, tanpa Docker, dan tanpa FFmpeg di server.

## Fitur Inti

1. **Auto Cut No Voice (100% Client-Side)**
   - Deteksi jeda hening berbasis `Web Audio API` (kontrol threshold volume dB, durasi jeda minimum ms, dan *padding* ujung kata) dengan visualisasi waveform interaktif.
   - Pemotongan dan penggabungan klip video langsung di browser menggunakan `FFmpeg.wasm` tanpa mengunggah file video besar ke server.

2. **Auto Subtitle Hybrid (Groq API + Fallback Lokal Otomatis)**
   - **Jalur Utama:** Ekstrak audio MP3 ringan (16 kHz mono) di browser lalu kirim ke backend Laravel terautentikasi (`POST /api/transcribe`) &rarr; **Groq Whisper API (`whisper-large-v3-turbo`)**.
   - **Jalur Cadangan Otomatis:** Jika `GROQ_API_KEY` kosong, kuota habis (`429`), masalah auth/billing (`401`–`403`), atau server error (`5xx`), Laravel mengembalikan `fallback: true` dan browser otomatis beralih menjalankan **Whisper lokal (`@huggingface/transformers`: default `whisper-small` + opsi `whisper-base`)** di Web Worker (WebGPU / WASM + Cache API).
   - Editor segmen & gaya subtitle interaktif (live overlay, auto-save riwayat proyek & `.srt` ke database, manajemen preset gaya, unduh `.srt`, dan ekspor *burn-in* MP4).

## Mulai Cepat (Lokal)

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate

npm install
npm run build

php artisan serve
```

> **Catatan:** Untuk menjalankan fitur `FFmpeg.wasm` dan `WebGPU` di lingkungan produksi atau domain custom, aktifkan **HTTPS/SSL** dan biarkan middleware `CrossOriginIsolation` aktif pada route editor (`/projects/{project}/editor`).

## Pengujian

```bash
npx tsc --noEmit
php artisan test
```

## Dokumentasi Proyek

- [Garis Besar Proyek](PLAN_OUTLINE.md)
- [Rencana Teknis Detail](TECHNICAL_PLAN.md)
- [Panduan Deploy Shared Hosting Hostinger](DEPLOY_HOSTINGER.md)

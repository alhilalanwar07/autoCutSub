# Rencana Teknis Detail (Technical Blueprint): AutoCutSub

> **Dokumen Spesifikasi Terkunci** — Panduan arsitektur, skema database, kontrak API, desain frontend/Web Workers, dan strategi deployment Shared Hosting Hostinger untuk **Fase 1 hingga Fase 5**.

---

## 1. Ringkasan Stack & Lingkungan Target

| Komponen | Spesifikasi | Catatan |
|---|---|---|
| **Backend Framework** | Laravel 13 (PHP 8.5) | Laragon lokal (`PHP 8.5.8`) & Hostinger hPanel (`PHP 8.5`) |
| **Autentikasi** | Laravel Breeze (Blade + Alpine.js) | Session auth, rate limit, toggle `ALLOW_REGISTRATION` |
| **Database** | SQLite (uji lokal) / MySQL 8+ (produksi Hostinger) | Tanpa kolom `ENUM` spesifik MySQL; seluruh tipe portabel |
| **Frontend** | Blade + Tailwind CSS + Alpine.js + Vanilla TypeScript | Dikompilasi lewat Vite ke `public/build` |
| **Media Engine (Browser)** | Web Audio API + `@ffmpeg/ffmpeg` (`@ffmpeg/core-mt` / `@ffmpeg/core`) | Berjalan di Web Worker terpisah (`ffmpeg.worker.ts`), tanpa upload video ke server |
| **Transkripsi Utama** | Groq Whisper API (`whisper-large-v3-turbo`) | Via `POST /api/transcribe` (maks 25 MB audio MP3 ringan) |
| **Transkripsi Cadangan** | `@huggingface/transformers` v4 (`whisper.worker.ts`) | Default `onnx-community/whisper-small`, opsi `onnx-community/whisper-base`, WebGPU + WASM fallback, cache Cache API / IndexedDB |

---

## 2. Skema Database

Seluruh migrasi menggunakan tipe standar (`id`, `foreignId`, `string`, `decimal`, `text`, `json`, `boolean`, `timestamps`) agar 100% kompatibel antara **SQLite** dan **MySQL 8 / MariaDB**.

### 2.1 Tabel `users` (bawaan Laravel 13 + Breeze)
- `id`, `name`, `email` (unique), `email_verified_at`, `password`, `remember_token`, `timestamps`.

### 2.2 Tabel `projects`
Menyimpan metadata proyek, pengaturan pemotongan jeda hening, hasil segmen cut, serta preset gaya subtitle milik user (file video tidak pernah disimpan di server).

| Kolom | Tipe | Default / Constraint | Keterangan |
|---|---|---|---|
| `id` | `bigint unsigned` | PK | ID proyek |
| `user_id` | `bigint unsigned` | FK -> `users.id` (`cascadeOnDelete`) | Pemilik proyek |
| `title` | `string(255)` | Required | Nama proyek |
| `source_filename` | `string(255)` | Nullable | Nama file video lokal terakhir |
| `source_duration_seconds` | `decimal(10,3)` | Nullable | Durasi video asli sebelum cut |
| `cut_duration_seconds` | `decimal(10,3)` | Nullable | Durasi video setelah Auto Cut |
| `language` | `string(16)` | `'id'` | Kode bahasa (`id`, `en`, `auto`, dll.) |
| `transcription_source` | `string(24)` | `'none'` | `none \| groq \| local_small \| local_base \| manual` |
| `transcription_mode` | `string(24)` | `'auto'` | `auto \| api \| local` |
| `local_model` | `string(32)` | `'whisper-small'` | `whisper-small \| whisper-base` |
| `cut_settings` | `json` | Nullable | Parameter Auto Cut No Voice |
| `cut_segments` | `json` | Nullable | Array rentang waktu kept/cut (`[{start, end}]`) |
| `style_preset` | `json` | Nullable | Konfigurasi gaya subtitle aktif proyek |
| `status` | `string(24)` | `'draft'` | `draft \| cut_ready \| subtitled \| exported` |
| `created_at`, `updated_at` | `timestamps` | - | Indeks komposit `['user_id', 'updated_at']` |

**Bentuk JSON `cut_settings`:**
```json
{
  "enabled": true,
  "thresholdDb": -35,
  "minSilenceMs": 450,
  "paddingMs": 120
}
```

**Bentuk JSON `cut_segments`:**
```json
[
  { "start": 0.42, "end": 4.85 },
  { "start": 5.90, "end": 12.10 }
]
```

**Bentuk JSON `style_preset`:**
```json
{
  "fontFamily": "Inter",
  "fontSize": 28,
  "primaryColor": "#FFFFFF",
  "outlineColor": "#000000",
  "outlineWidth": 3,
  "backgroundColor": "#000000",
  "backgroundOpacity": 0.45,
  "position": "bottom",
  "marginV": 48,
  "bold": true,
  "uppercase": false
}
```

### 2.3 Tabel `subtitle_segments`
| Kolom | Tipe | Default / Constraint | Keterangan |
|---|---|---|---|
| `id` | `bigint unsigned` | PK | ID segmen |
| `project_id` | `bigint unsigned` | FK -> `projects.id` (`cascadeOnDelete`) | Relasi proyek |
| `sequence` | `unsignedInteger` | Required | Nomor urut cue `1..N` |
| `start_seconds` | `decimal(10,3)` | Required | Waktu mulai relatif terhadap video hasil cut |
| `end_seconds` | `decimal(10,3)` | Required | Waktu selesai (`>= start_seconds`) |
| `text` | `text` | Required | Teks subtitle |
| `created_at`, `updated_at` | `timestamps` | - | Indeks komposit `['project_id', 'sequence']` |

### 2.4 Tabel `subtitle_style_presets`
| Kolom | Tipe | Default / Constraint | Keterangan |
|---|---|---|---|
| `id` | `bigint unsigned` | PK | ID preset |
| `user_id` | `bigint unsigned` | FK -> `users.id` (`cascadeOnDelete`) | Pemilik preset |
| `name` | `string(100)` | Required | Nama preset gaya (mis. *Podcast Kuning*) |
| `settings` | `json` | Required | Objek gaya subtitle |
| `is_default` | `boolean` | `false` | Penanda preset default milik user |
| `created_at`, `updated_at` | `timestamps` | - | Indeks komposit `['user_id', 'name']` |

---

## 3. Kontrak Route Web & JSON API

### 3.1 Web Routes (Blade + Breeze)
| Method | Path | Middleware | Controller / Aksi | Keterangan |
|---|---|---|---|---|
| `GET` | `/` | - | Redirect -> `/dashboard` jika login, atau view `welcome` | Halaman awal |
| `GET/POST` | `/register` | `guest`, `registration.enabled` | Breeze `RegisteredUserController` | Mengembalikan `403` jika `ALLOW_REGISTRATION=false` |
| `GET` | `/dashboard` | `auth` | `ProjectController@index` | Daftar riwayat proyek + form buat proyek baru |
| `POST` | `/projects` | `auth` | `ProjectController@store` | Membuat proyek baru dan redirect ke editor |
| `GET` | `/projects/{project}/editor` | `auth`, `coi` | `ProjectController@editor` | Workspace editor dengan header COOP + COEP `credentialless` |
| `GET` | `/projects/{project}/export/srt` | `auth` | `ProjectController@exportSrt` | Mengunduh file `.srt` dari segmen tersimpan (`text/plain; charset=UTF-8`) |
| `DELETE` | `/projects/{project}` | `auth` | `ProjectController@destroy` | Menghapus proyek milik user |
| `GET/PATCH/DELETE` | `/profile` | `auth` | Breeze `ProfileController` | Pengaturan profil akun |

### 3.2 Session-Authenticated JSON API (`/api/*`)
Seluruh endpoint `/api/*` menggunakan middleware `auth` (session cookie + CSRF token dari Laravel Web middleware, tanpa perlu token terpisah) dan otorisasi Policy per `user_id` (`403 Forbidden` untuk proyek/preset milik user lain, `401 Unauthorized` untuk guest).

1. **`POST /api/transcribe`** (`middleware: ['auth', 'throttle:transcribe']`)
   - **Request (`multipart/form-data`):**
     - `audio` *(required, file, <= 25600 KB)*: ekstensi `mp3,mpga,wav,m4a,ogg,webm,flac,mp4` dengan MIME media audio/video valid.
     - `language` *(optional, string, max:16, regex `/^[a-zA-Z\-]+$/`)*: misalnya `id`, `en`, atau `auto`.
   - **Response `200 OK` (Groq Sukses):**
     ```json
     {
       "fallback": false,
       "source": "groq",
       "model": "whisper-large-v3-turbo",
       "language": "id",
       "duration": 18.42,
       "text": "Halo semuanya, selamat datang di AutoCutSub.",
       "segments": [
         { "sequence": 1, "start": 0.0, "end": 3.45, "text": "Halo semuanya, selamat datang di AutoCutSub." }
       ]
     }
     ```
   - **Response `200 OK` (Trigger Fallback Otomatis ke Browser):**
     Dikembalikan saat `GROQ_API_KEY` kosong (`api_key_missing`), kuota habis `429` (`quota_exceeded`), masalah key/billing `401/402/403` (`auth_or_billing_error`), server Groq error `5xx` (`upstream_server_error`), error jaringan/timeout (`network_error`), atau request ditolak `4xx` (`upstream_request_error`) setelah mencoba seluruh key utama + cadangan:
     ```json
     {
       "fallback": true,
       "source": "fallback",
       "reason": "quota_exceeded",
       "upstream_status": 429,
       "message": "Kuota Groq API habis. Beralih otomatis ke Whisper lokal di browser."
     }
     ```

2. **`GET /api/projects` & `POST /api/projects`**
   - Mengambil daftar proyek user atau membuat proyek baru via AJAX.
3. **`GET /api/projects/{project}`, `PATCH /api/projects/{project}`, `DELETE /api/projects/{project}`**
   - Membaca detail proyek + segmen, melakukan auto-save metadata / `cut_settings` / `cut_segments` / `style_preset` / `status`, atau menghapus proyek.
4. **`PUT /api/projects/{project}/segments`**
   - Request: `{ "segments": [{ "start_seconds": 0.0, "end_seconds": 2.5, "text": "..." }], "transcription_source": "groq", "language": "id" }`
   - Mengganti seluruh segmen proyek secara transaksional (`sequence` `1..N`), memperbarui `status` menjadi `subtitled` bila ada segmen, dan mengembalikan JSON proyek + `segments` + teks `srt` terformat.
5. **`GET /api/style-presets`, `POST /api/style-presets`, `DELETE /api/style-presets/{preset}`**
   - Mengelola preset gaya subtitle tersimpan per user.

---

## 4. Arsitektur Frontend & Web Workers (Fase 3 & Fase 4)

### 4.1 Struktur Modul TypeScript (`resources/ts/`)
- `resources/ts/editor.ts`: Entry point halaman editor, mendaftarkan komponen Alpine.js `autoCutSubEditor` dan mengorkestrasi state proyek, preview video, auto-save ke Laravel API, serta komunikasi ke dua Web Worker.
- `resources/ts/audio/silenceDetector.ts`: Mendekode file video lokal lewat `AudioContext.decodeAudioData()`, menghitung RMS per jendela (~20 ms) terhadap `thresholdDb`, menggabungkan jeda >= `minSilenceMs`, menerapkan `paddingMs` di kedua sisi ucapan, dan menghasilkan daftar segmen bicara (`cut_segments`) serta data *waveform* untuk canvas.
- `resources/ts/subtitles/srtClient.ts` & `assBuilder.ts`: Konversi array segmen menjadi string `.srt` dan `.ass` (mengonversi warna hex `#RRGGBB` + opacity menjadi format `&HAABBGGRR` untuk `libass`).
- `resources/ts/workers/ffmpeg.worker.ts`:
  - Memuat `@ffmpeg/ffmpeg` dengan `@ffmpeg/core-mt` (di-host lokal di `public/vendor/ffmpeg/` saat `window.crossOriginIsolated === true`) dan fallback ke `@ffmpeg/core` single-thread jika `SharedArrayBuffer` tidak tersedia.
  - Menyediakan 3 operasi:
    1. `cutVideo(videoFile, keptSegments)`: memotong dan menggabungkan segmen non-hening dengan `-ss/-to` + filter `concat` atau re-encode ringan H.264/AAC (`ultrafast`) agar titik potong presisi frame tanpa artefak.
    2. `extractAudioMp3(cutVideoBlob)`: mengekstrak audio mono `16000 Hz` (`libmp3lame`, bitrate `64k`, `<= 25 MB`) dari **video hasil Auto Cut** agar timestamp subtitle 100% sinkron.
    3. `burnSubtitles(cutVideoBlob, assContent, srtContent, stylePreset, fontUrl)`: menulis file video, font `.ttf` yang dibundel di `public/fonts/`, dan subtitle ke MEMFS FFmpeg; mendeteksi dukungan filter `ass`/`subtitles` via `-filters` atau `-buildconf` dan memakai `ass=subs.ass:fontsdir=.` (dengan fallback `drawtext` jika filter `libass` tidak tersedia).
- `resources/ts/workers/whisper.worker.ts`:
  - Memuat `@huggingface/transformers` v4 untuk `automatic-speech-recognition`.
  - Mendukung pilihan model: default `onnx-community/whisper-small` (akurasi terbaik untuk Bahasa Indonesia) dan opsi ringan `onnx-community/whisper-base`.
  - Otomatis memilih `device: 'webgpu'` bila tersedia (dengan `dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }`) atau fallback ke `device: 'wasm'` (`dtype: 'q8'`).
  - Memanfaatkan Cache API bawaan browser agar bobot model tersimpan offline setelah unduhan pertama, sambil mengirimkan progress unduhan & status per chunk ke UI.

### 4.2 Urutan Alur Kerja di Editor
1. User membuka/membuat proyek -> memilih file video lokal (tidak pernah diunggah ke server).
2. **Langkah 1 — Auto Cut No Voice:** Analisis audio di browser + pengaturan `thresholdDb`, `minSilenceMs`, `paddingMs` + pratinjau waveform -> render `cutVideo` via `ffmpeg.worker.ts` (atau mode lewati cut jika video sudah bersih).
3. **Langkah 2 — Auto Subtitle Hybrid:** Ekstrak MP3 ringan 16kHz dari video hasil cut ->
   - Mode **Auto Hybrid** *(default)*: kirim MP3 ke `POST /api/transcribe`. Jika `fallback: true`, otomatis kirim PCM `Float32Array` 16kHz ke `whisper.worker.ts` (`whisper-small` / `whisper-base`).
   - Mode **Khusus API**: hanya panggil `/api/transcribe` (tampilkan error/saran fallback bila gagal).
   - Mode **Khusus Lokal Offline**: langsung jalankan `whisper.worker.ts` di browser tanpa menghubungi backend transkripsi.
4. **Langkah 3 — Editor & Ekspor:** Sunting teks/timestamp per segmen, atur gaya subtitle dengan live overlay preview di pemutar video, auto-save ke database Laravel, unduh `.srt`, atau jalankan *burn-in* MP4 permanen di browser.

---

## 5. Strategi Deployment Shared Hosting Hostinger

1. **Lingkungan Server:**
   - hPanel -> PHP Version **8.5** dengan ekstensi aktif: `bcmath`, `ctype`, `curl`, `dom`, `fileinfo`, `filter`, `gd`, `mbstring`, `openssl`, `pdo_mysql`, `tokenizer`, `xml`, `zip`.
   - SSL/HTTPS aktif penuh (syarat mutlak browser untuk `WebGPU`, `AudioWorklet/Web Audio`, dan `CrossOriginIsolation` di domain produksi).
2. **Struktur Direktori Aman di Hostinger:**
   - Letakkan kode Laravel di `/home/<user>/autocutsub_app` (di luar `public_html`) dan isi `public/` ke `/home/<user>/public_html` (menyesuaikan path `index.php` ke `../autocutsub_app/vendor/autoload.php` & `../autocutsub_app/bootstrap/app.php`), atau arahkan DocumentRoot subdomain langsung ke folder `public/`.
3. **Header COOP/COEP Terisolasi:**
   - Middleware `CrossOriginIsolation` **hanya** dipasang pada route `/projects/{project}/editor` agar `SharedArrayBuffer` (`@ffmpeg/core-mt`) aktif di editor tanpa mengganggu halaman login/dashboard dan tetap mengizinkan fetch model Hugging Face CDN berkat nilai `Cross-Origin-Embedder-Policy: credentialless`.
   - `public/.htaccess` menyertakan tipe MIME `.wasm` (`application/wasm`) dan `.mjs` (`application/javascript`) serta cache immutable untuk `/build/` di LiteSpeed/Apache tanpa menyuntikkan COEP secara global.
4. **Build Lokal Sebelum Upload:**
   - Jalankan `npm run build` di lokal sebelum mengunggah ke Shared Hosting (Shared Hosting tidak perlu Node.js), lalu jalankan `php artisan migrate --force`, `php artisan config:cache`, `php artisan route:cache`, dan `php artisan view:cache`.

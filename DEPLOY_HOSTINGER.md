# Panduan Deployment AutoCutSub ke Shared Hosting Hostinger

Panduan ini dirancang khusus agar **AutoCutSub (Laravel 13 + Vite)** berjalan lancar di **Shared Hosting Hostinger** tanpa VPS, tanpa Docker, dan tanpa FFmpeg terpasang di server.

---

## 1. Prasyarat di hPanel Hostinger

1. **Versi PHP:** Pastikan **PHP 8.5** aktif melalui menu *Advanced -> PHP Configuration*.
2. **Ekstensi PHP Wajib:** Pastikan ekstensi berikut aktif:
   - `bcmath`, `ctype`, `curl`, `dom`, `fileinfo`, `filter`, `gd`, `mbstring`, `openssl`, `pdo_mysql`, `tokenizer`, `xml`, `zip`.
3. **Database MySQL:** Buat database MySQL + user database melalui menu *Databases -> Management*, lalu catat nama database, username, dan password-nya.
4. **SSL / HTTPS Wajib Aktif:** Aktifkan SSL gratis (*Force HTTPS*) untuk domain/subdomain target. Browser modern mewajibkan HTTPS agar `Web Audio API`, `WebGPU`, dan `CrossOriginIsolation` (`SharedArrayBuffer` untuk `FFmpeg.wasm`) dapat berjalan.

---

## 2. Build Aset Produksi di Komputer Lokal

Shared Hosting tidak memerlukan Node.js. Kompilasi seluruh aset TypeScript, Tailwind, Web Worker (`whisper.worker.ts`), serta penyalinan binary `FFmpeg.wasm` dilakukan di lokal sebelum upload:

```bash
composer install --no-dev --optimize-autoloader
npm install
npm run build
```

Pastikan direktori berikut sudah terisi sebelum mengunggah:
- `public/build/manifest.json` beserta seluruh bundle `.js` / `.css` (termasuk chunk worker)
- `public/vendor/ffmpeg/mt/` (`ffmpeg-core.js`, `ffmpeg-core.wasm`, `ffmpeg-core.worker.js`)
- `public/vendor/ffmpeg/st/` (`ffmpeg-core.js`, `ffmpeg-core.wasm`)
- `public/fonts/` (`Poppins-Regular.ttf`, `Poppins-Bold.ttf`, `Lato-Regular.ttf`, `Lato-Bold.ttf`, `Montserrat-Regular.ttf`, `Montserrat-ExtraBold.ttf`, `Anton-Regular.ttf`, `BebasNeue-Regular.ttf`)

---

## 3. Struktur Folder Aman di Shared Hosting

Jangan meletakkan folder `.env`, `app/`, `config/`, atau `vendor/` langsung di dalam `public_html`. Gunakan struktur terpisah:

### Opsi A — Domain Utama (`public_html`)
1. Unggah seluruh proyek Laravel (kecuali folder `public/`, `node_modules/`, `.git/`) ke `/home/<USER_HOSTINGER>/autocutsub_app/`.
2. Unggah **isi** dari folder lokal `public/` ke `/home/<USER_HOSTINGER>/public_html/`.
3. Ubah path pada `/home/<USER_HOSTINGER>/public_html/index.php`:
   ```php
   if (file_exists($maintenance = __DIR__.'/../autocutsub_app/storage/framework/maintenance.php')) {
       require $maintenance;
   }

   require __DIR__.'/../autocutsub_app/vendor/autoload.php';

   $app = require_once __DIR__.'/../autocutsub_app/bootstrap/app.php';
   $app->handleRequest(Request::capture());
   ```

### Opsi B — Subdomain (misal `editor.domainanda.com`)
1. Letakkan seluruh folder proyek di `/home/<USER_HOSTINGER>/autocutsub_app/`.
2. Pada pengaturan subdomain di hPanel, arahkan **Document Root** langsung ke `/home/<USER_HOSTINGER>/autocutsub_app/public`.

---

## 4. Konfigurasi `.env` Produksi

Salin `.env.example` menjadi `.env` di `/home/<USER_HOSTINGER>/autocutsub_app/.env`, lalu sesuaikan nilai produksi:

```dotenv
APP_NAME=AutoCutSub
APP_ENV=production
APP_KEY=base64:ISI_DENGAN_KEY_HASIL_GENERATE
APP_DEBUG=false
APP_URL=https://domainanda.com

APP_LOCALE=id
APP_FALLBACK_LOCALE=en

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=u123456789_autocutsub
DB_USERNAME=u123456789_admin
DB_PASSWORD=password_mysql_kuat

SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=database

# Registrasi: biarkan true saat membuat akun admin pertama, lalu ubah ke false bila aplikasi privat
ALLOW_REGISTRATION=true

# Groq Whisper API (opsional tapi disarankan untuk jalur cepat utama)
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
GROQ_BACKUP_API_KEYS=
GROQ_WHISPER_MODEL=whisper-large-v3-turbo
GROQ_API_BASE_URL=https://api.groq.com/openai/v1
GROQ_TIMEOUT=90

TRANSCRIBE_MAX_AUDIO_KB=25600
TRANSCRIBE_RATE_LIMIT=15
```

> **Catatan:** Jika `APP_KEY` masih kosong, jalankan `php artisan key:generate` melalui SSH Hostinger (atau salin hasil generate dari lokal).

---

## 5. Migrasi Database & Cache Produksi

Masuk via SSH Hostinger ke folder `/home/<USER_HOSTINGER>/autocutsub_app` dan jalankan:

```bash
php artisan migrate --force
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

Setelah mendaftarkan akun pertama di `/register`, ubah `ALLOW_REGISTRATION=false` di `.env` (jika aplikasi hanya untuk penggunaan pribadi/tim internal) lalu jalankan ulang `php artisan config:cache`.

### Migrasi via Route Browser (Jika Hosting Tanpa SSH)

Jika Shared Hosting tidak menyediakan akses SSH untuk menjalankan `php artisan migrate`:

1. Buka berkas `.env` lewat *File Manager* hPanel dan isi token acak yang kuat:
   ```dotenv
   MIGRATE_ROUTE_TOKEN=ganti_dengan_token_acak_panjang_anda
   ```
2. Buka di browser:
   - Jalankan migrasi tertunda: `https://domainanda.com/maintenance/migrate?token=ganti_dengan_token_acak_panjang_anda`
   - Cek status tabel migrasi: `https://domainanda.com/maintenance/migrate/status?token=ganti_dengan_token_acak_panjang_anda`
3. Setelah respons JSON menampilkan `"ok": true`, **kosongkan kembali** nilai `MIGRATE_ROUTE_TOKEN=` pada `.env` agar route migrasi terkunci nonaktif (`403`).

---

## 6. Verifikasi & Troubleshooting

1. **Verifikasi Header Multi-Thread Editor:**
   Buka `/projects/{id}/editor` setelah login dan pastikan badge kanan atas menampilkan **`COOP/COEP Aktif (MT)`**. Jika memeriksa lewat DevTools -> Network -> Response Headers dokumen editor, harus muncul:
   - `Cross-Origin-Opener-Policy: same-origin`
   - `Cross-Origin-Embedder-Policy: credentialless`
2. **File `.wasm` / `.mjs` di LiteSpeed:**
   `public/.htaccess` sudah menyertakan `AddType application/wasm .wasm` dan `AddType application/javascript .mjs` serta aturan cache `/build/`. Jangan menghapus file `.htaccess` saat upload.
3. **Jika Memakai Cloudflare di Depan Hostinger:**
   - Pastikan Cloudflare tidak menghapus header `Cross-Origin-Opener-Policy` atau `Cross-Origin-Embedder-Policy`.
   - Matikan *Rocket Loader* di Cloudflare karena dapat mengganggu loading module worker Vite dan Alpine.js.
   - Jika `COOP/COEP` diblokir oleh proxy pihak ketiga, AutoCutSub tetap otomatis beralih aman ke `FFmpeg.wasm` mode Single-Thread (`/vendor/ffmpeg/st/`) dan Whisper lokal `WASM q8`.
4. **Jika Kuota Groq Habis (`429`) atau Tanpa `GROQ_API_KEY`:**
   - Laravel otomatis mengembalikan `{ "fallback": true }` dan browser langsung mengunduh serta men-cache model `onnx-community/whisper-small` (atau `whisper-base`) ke Cache API browser untuk transkripsi offline.

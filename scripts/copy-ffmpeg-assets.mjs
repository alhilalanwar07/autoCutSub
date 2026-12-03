import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, '..');

const copies = [
    {
        from: 'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js',
        to: 'public/vendor/ffmpeg/st/ffmpeg-core.js',
    },
    {
        from: 'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
        to: 'public/vendor/ffmpeg/st/ffmpeg-core.wasm',
    },
    {
        from: 'node_modules/@ffmpeg/core-mt/dist/esm/ffmpeg-core.js',
        to: 'public/vendor/ffmpeg/mt/ffmpeg-core.js',
    },
    {
        from: 'node_modules/@ffmpeg/core-mt/dist/esm/ffmpeg-core.wasm',
        to: 'public/vendor/ffmpeg/mt/ffmpeg-core.wasm',
    },
    {
        from: 'node_modules/@ffmpeg/core-mt/dist/esm/ffmpeg-core.worker.js',
        to: 'public/vendor/ffmpeg/mt/ffmpeg-core.worker.js',
    },
    {
        from: 'node_modules/@fontsource/poppins/files/poppins-latin-400-normal.woff2',
        to: 'public/fonts/Poppins-Regular.woff2',
    },
    {
        from: 'node_modules/@fontsource/poppins/files/poppins-latin-500-normal.woff2',
        to: 'public/fonts/Poppins-Medium.woff2',
    },
    {
        from: 'node_modules/@fontsource/poppins/files/poppins-latin-600-normal.woff2',
        to: 'public/fonts/Poppins-SemiBold.woff2',
    },
    {
        from: 'node_modules/@fontsource/poppins/files/poppins-latin-700-normal.woff2',
        to: 'public/fonts/Poppins-Bold.woff2',
    },
    {
        from: 'node_modules/@fontsource/lato/files/lato-latin-400-normal.woff2',
        to: 'public/fonts/Lato-Regular.woff2',
    },
    {
        from: 'node_modules/@fontsource/lato/files/lato-latin-700-normal.woff2',
        to: 'public/fonts/Lato-Bold.woff2',
    },
];

for (const item of copies) {
    const src = resolve(rootDir, item.from);
    const dest = resolve(rootDir, item.to);

    if (!existsSync(src)) {
        throw new Error(`Aset tidak ditemukan: ${src}. Jalankan npm install terlebih dahulu.`);
    }

    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(src, dest);
}

console.log(`Copied ${copies.length} FFmpeg & self-hosted WOFF2 font assets to public/.`);

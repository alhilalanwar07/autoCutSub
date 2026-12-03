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
];

for (const item of copies) {
    const src = resolve(rootDir, item.from);
    const dest = resolve(rootDir, item.to);

    if (!existsSync(src)) {
        throw new Error(`Asset FFmpeg tidak ditemukan: ${src}. Jalankan npm install terlebih dahulu.`);
    }

    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(src, dest);
}

console.log(`Copied ${copies.length} FFmpeg core assets to public/vendor/ffmpeg/.`);

import { CUSTOM_FONT_FAMILY } from './fontCatalog';

export const MAX_CUSTOM_FONT_BYTES = 8 * 1024 * 1024;

export type CustomFontValidation = { ok: true } | { ok: false; message: string };

/**
 * Memvalidasi berkas font kustom (.ttf / .otf, maksimal 8 MB) sebelum didaftarkan ke browser & FFmpeg.
 */
export function validateCustomFontFile(filename: string, sizeBytes: number): CustomFontValidation {
    if (!/\.(ttf|otf)$/i.test(filename.trim())) {
        return { ok: false, message: 'Pilih berkas font berformat .TTF atau .OTF.' };
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
        return { ok: false, message: 'Berkas font kosong atau tidak dapat dibaca.' };
    }
    if (sizeBytes > MAX_CUSTOM_FONT_BYTES) {
        return { ok: false, message: 'Ukuran font kustom maksimal 8 MB.' };
    }
    return { ok: true };
}

/**
 * Mendaftarkan font kustom ke browser via FontFace API dengan nama keluarga tetap "CustomFont".
 */
export async function registerCustomFontFace(file: File): Promise<void> {
    if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
        throw new Error('Browser ini tidak mendukung FontFace API untuk font kustom.');
    }

    const face = new FontFace(CUSTOM_FONT_FAMILY, await file.arrayBuffer());
    await face.load();

    const stale: FontFace[] = [];
    document.fonts.forEach((existing) => {
        if (existing.family.replace(/["']/g, '') === CUSTOM_FONT_FAMILY) {
            stale.push(existing);
        }
    });
    stale.forEach((existing) => document.fonts.delete(existing));
    document.fonts.add(face);
}

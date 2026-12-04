/**
 * Menggabungkan beberapa slice state Alpine sambil mempertahankan deskriptor getter
 * sehingga computed property tetap reaktif di runtime.
 */
export function mergeAlpineSlices<T extends object>(...slices: object[]): T {
    const merged = {} as T;
    for (const slice of slices) {
        Object.defineProperties(merged, Object.getOwnPropertyDescriptors(slice));
    }
    return merged;
}

export function slugifyTitle(title: string): string {
    const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug || 'autocutsub-project';
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function toCoiAssetUrl(assetPath: string): string {
    const resolved = new URL(assetPath, window.location.origin);

    // Leave Vite dev server URLs untouched (vite.config.js already emits COEP headers)
    if (resolved.origin !== window.location.origin) {
        return resolved.href;
    }

    if (
        resolved.pathname.startsWith('/build/assets/') ||
        resolved.pathname.startsWith('/vendor/ffmpeg/')
    ) {
        return `${window.location.origin}/coi-assets${resolved.pathname}${resolved.search}`;
    }

    return resolved.href;
}

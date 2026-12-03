<?php

namespace App\Http\Controllers;

use Symfony\Component\HttpFoundation\BinaryFileResponse;

class CoiAssetController extends Controller
{
    private const ALLOWED_PATH_PATTERN = '/^(build\/assets\/[A-Za-z0-9._-]+\.(?:js|mjs|wasm)|vendor\/ffmpeg\/(?:st|mt)\/ffmpeg-core\.(?:js|wasm|worker\.js))$/';

    /**
     * Serve bundled worker and WASM assets with strict COEP and CORP headers.
     */
    public function show(string $path): BinaryFileResponse
    {
        if (str_contains($path, '..') || str_contains($path, '\\') || preg_match(self::ALLOWED_PATH_PATTERN, $path) !== 1) {
            abort(404);
        }

        $publicRoot = realpath(public_path());
        $fullPath = realpath(public_path($path));

        if (
            $publicRoot === false
            || $fullPath === false
            || ! str_starts_with($fullPath, $publicRoot.DIRECTORY_SEPARATOR)
            || ! is_file($fullPath)
        ) {
            abort(404);
        }

        $contentType = str_ends_with($path, '.wasm')
            ? 'application/wasm'
            : 'application/javascript; charset=UTF-8';

        $cacheControl = str_starts_with($path, 'build/assets/')
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=86400';

        return response()->file($fullPath, [
            'Content-Type' => $contentType,
            'Cross-Origin-Embedder-Policy' => 'credentialless',
            'Cross-Origin-Resource-Policy' => 'same-origin',
            'Cache-Control' => $cacheControl,
        ]);
    }
}

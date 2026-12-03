<?php

namespace Tests\Feature;

use Tests\TestCase;

class CoiAssetDeliveryTest extends TestCase
{
    public function test_coi_assets_endpoint_serves_ffmpeg_js_and_wasm_with_coep_and_corp_headers(): void
    {
        $jsPath = public_path('vendor/ffmpeg/st/ffmpeg-core.js');
        $wasmPath = public_path('vendor/ffmpeg/st/ffmpeg-core.wasm');

        if (! is_file($jsPath) || ! is_file($wasmPath)) {
            $this->markTestSkipped('FFmpeg vendor assets have not been copied.');
        }

        $jsResponse = $this->get('/coi-assets/vendor/ffmpeg/st/ffmpeg-core.js');
        $jsResponse->assertOk();
        $jsResponse->assertHeader('Cross-Origin-Embedder-Policy', 'credentialless');
        $jsResponse->assertHeader('Cross-Origin-Resource-Policy', 'same-origin');
        $this->assertStringContainsString('application/javascript', (string) $jsResponse->headers->get('Content-Type'));

        $wasmResponse = $this->get('/coi-assets/vendor/ffmpeg/st/ffmpeg-core.wasm');
        $wasmResponse->assertOk();
        $wasmResponse->assertHeader('Cross-Origin-Embedder-Policy', 'credentialless');
        $wasmResponse->assertHeader('Cross-Origin-Resource-Policy', 'same-origin');
        $this->assertSame('application/wasm', $wasmResponse->headers->get('Content-Type'));
    }

    public function test_coi_assets_endpoint_rejects_disallowed_or_traversal_paths(): void
    {
        $this->get('/coi-assets/../../.env')->assertNotFound();
        $this->get('/coi-assets/index.php')->assertNotFound();
        $this->get('/coi-assets/build/manifest.json')->assertNotFound();
        $this->get('/coi-assets/vendor/ffmpeg/st/nonexistent.js')->assertNotFound();
    }
}

<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;

class TranscribeAudioRequest extends FormRequest
{
    private const ALLOWED_EXTENSIONS = ['mp3', 'mpga', 'wav', 'm4a', 'ogg', 'webm', 'flac', 'mp4'];

    private const ALLOWED_EXACT_MIMES = [
        'video/mp4',
        'video/webm',
        'video/ogg',
        'application/ogg',
        'application/octet-stream',
    ];

    private const EMPTY_FAKE_MIMES = [
        'application/x-empty',
        'inode/x-empty',
    ];

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $maxKb = (int) config('autocutsub.transcribe.max_audio_kb', 25600);

        return [
            'audio' => [
                'required',
                'file',
                "max:{$maxKb}",
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (! $value instanceof UploadedFile) {
                        $fail('Berkas audio tidak valid.');

                        return;
                    }

                    $extension = strtolower($value->getClientOriginalExtension());
                    if (! in_array($extension, self::ALLOWED_EXTENSIONS, true)) {
                        $fail('Format audio harus berupa mp3, mpga, wav, m4a, ogg, webm, flac, atau mp4.');

                        return;
                    }

                    $detectedMime = strtolower((string) $value->getMimeType());
                    $clientMime = strtolower((string) $value->getClientMimeType());

                    if ($this->isAllowedMediaMime($detectedMime)) {
                        return;
                    }

                    if (
                        in_array($detectedMime, self::EMPTY_FAKE_MIMES, true)
                        && $this->isAllowedMediaMime($clientMime)
                    ) {
                        return;
                    }

                    $fail('Tipe MIME berkas audio tidak diizinkan.');
                },
            ],
            'language' => ['nullable', 'string', 'max:16', 'regex:/^[a-zA-Z\-]+$/'],
        ];
    }

    private function isAllowedMediaMime(string $mime): bool
    {
        return str_starts_with($mime, 'audio/')
            || in_array($mime, self::ALLOWED_EXACT_MIMES, true);
    }
}

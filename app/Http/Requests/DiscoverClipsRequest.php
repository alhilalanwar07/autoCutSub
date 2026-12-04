<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class DiscoverClipsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'max_clips' => ['sometimes', 'integer', 'min:1', 'max:10'],
            'min_duration' => ['sometimes', 'numeric', 'min:5', 'max:120'],
            'max_duration' => ['sometimes', 'numeric', 'min:10', 'max:180'],
            'replace_existing' => ['sometimes', 'boolean'],
            'audio_peaks' => ['sometimes', 'array', 'max:50'],
            'audio_peaks.*.time' => ['required_with:audio_peaks', 'numeric', 'min:0'],
            'audio_peaks.*.energy' => ['required_with:audio_peaks', 'numeric', 'min:0', 'max:1'],
        ];
    }
}

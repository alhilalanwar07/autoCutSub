<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SyncSegmentsRequest extends FormRequest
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
            'segments' => ['present', 'array', 'max:5000'],
            'segments.*.start_seconds' => ['required', 'numeric', 'min:0'],
            'segments.*.end_seconds' => ['required', 'numeric', 'gte:segments.*.start_seconds'],
            'segments.*.text' => ['required', 'string', 'max:2000'],
            'transcription_source' => ['sometimes', 'in:none,groq,local_small,local_base,manual'],
            'language' => ['sometimes', 'string', 'max:16'],
        ];
    }
}

<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProjectRequest extends FormRequest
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
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'source_filename' => ['sometimes', 'nullable', 'string', 'max:255'],
            'source_duration_seconds' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:86400'],
            'cut_duration_seconds' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:86400'],
            'language' => ['sometimes', 'required', 'string', 'max:16'],
            'transcription_source' => ['sometimes', 'required', 'in:none,groq,local_small,local_base,manual'],
            'transcription_mode' => ['sometimes', 'required', 'in:auto,api,local'],
            'local_model' => ['sometimes', 'required', 'in:whisper-small,whisper-base'],
            'cut_settings' => ['sometimes', 'nullable', 'array'],
            'cut_segments' => ['sometimes', 'nullable', 'array', 'max:5000'],
            'cut_segments.*.start' => ['required_with:cut_segments', 'numeric', 'min:0'],
            'cut_segments.*.end' => ['required_with:cut_segments', 'numeric', 'gte:cut_segments.*.start'],
            'style_preset' => ['sometimes', 'nullable', 'array'],
            'clipper_config' => ['sometimes', 'nullable', 'array'],
            'status' => ['sometimes', 'required', 'in:draft,cut_ready,subtitled,exported'],
        ];
    }
}

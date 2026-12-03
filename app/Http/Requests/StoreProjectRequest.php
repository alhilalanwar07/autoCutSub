<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreProjectRequest extends FormRequest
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
            'title' => ['required', 'string', 'max:255'],
            'source_filename' => ['nullable', 'string', 'max:255'],
            'language' => ['nullable', 'string', 'max:16'],
            'transcription_mode' => ['nullable', 'in:auto,api,local'],
            'local_model' => ['nullable', 'in:whisper-small,whisper-base'],
        ];
    }
}

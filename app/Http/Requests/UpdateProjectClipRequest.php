<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProjectClipRequest extends FormRequest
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
            'title' => ['sometimes', 'required', 'string', 'max:180'],
            'hook_text' => ['sometimes', 'nullable', 'string', 'max:255'],
            'start_seconds' => ['sometimes', 'required', 'numeric', 'min:0'],
            'end_seconds' => ['sometimes', 'required', 'numeric', 'min:0.1'],
            'viral_score' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100'],
            'viral_reason' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'reframe_config' => ['sometimes', 'nullable', 'array'],
            'branding_config' => ['sometimes', 'nullable', 'array'],
            'status' => ['sometimes', 'required', 'in:draft,ready,exported'],
        ];
    }
}

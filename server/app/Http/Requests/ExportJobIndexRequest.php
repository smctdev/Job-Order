<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ExportJobIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'string', Rule::in(['pending', 'processing', 'completed', 'failed'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'sort_by' => [
                'sometimes',
                'nullable',
                'string',
                Rule::in(['id', 'status', 'progress', 'created_at', 'updated_at']),
            ],
            'sort_direction' => [
                'sometimes',
                'nullable',
                'string',
                Rule::in(['asc', 'desc']),
            ],
        ];
    }
}
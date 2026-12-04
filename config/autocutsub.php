<?php

return [
    'allow_registration' => filter_var(env('ALLOW_REGISTRATION', true), FILTER_VALIDATE_BOOLEAN),

    'groq' => [
        'api_key' => env('GROQ_API_KEY', ''),
        'backup_api_keys' => array_values(array_filter(array_map(
            static fn (string $key): string => trim($key),
            explode(',', (string) env('GROQ_BACKUP_API_KEYS', ''))
        ))),
        'base_url' => rtrim((string) env('GROQ_API_BASE_URL', 'https://api.groq.com/openai/v1'), '/'),
        'model' => env('GROQ_WHISPER_MODEL', 'whisper-large-v3-turbo'),
        'llm_model' => env('GROQ_LLM_MODEL', 'llama-3.3-70b-versatile'),
        'timeout' => (int) env('GROQ_TIMEOUT', 90),
    ],

    'transcribe' => [
        'max_audio_kb' => (int) env('TRANSCRIBE_MAX_AUDIO_KB', 25600),
        'rate_limit_per_minute' => (int) env('TRANSCRIBE_RATE_LIMIT', 15),
    ],

    'clip_discover' => [
        'rate_limit_per_minute' => (int) env('CLIP_DISCOVER_RATE_LIMIT', 10),
    ],

    'maintenance' => [
        'migrate_token' => (string) env('MIGRATE_ROUTE_TOKEN', ''),
        'rate_limit_per_minute' => (int) env('MIGRATE_RATE_LIMIT', 10),
    ],
];

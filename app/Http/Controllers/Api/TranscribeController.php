<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\TranscribeAudioRequest;
use App\Services\GroqTranscriptionService;
use Illuminate\Http\JsonResponse;

class TranscribeController extends Controller
{
    public function store(TranscribeAudioRequest $request, GroqTranscriptionService $service): JsonResponse
    {
        $result = $service->transcribe(
            $request->file('audio'),
            $request->validated('language')
        );

        return response()->json($result, 200);
    }
}

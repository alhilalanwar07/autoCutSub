<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreStylePresetRequest;
use App\Models\Project;
use App\Models\SubtitleStylePreset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class StylePresetController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $presets = $request->user()
            ->subtitleStylePresets()
            ->latest()
            ->get();

        return response()->json([
            'data' => $presets,
        ]);
    }

    public function store(StoreStylePresetRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $user = $request->user();
        $isDefault = (bool) ($validated['is_default'] ?? false);

        $preset = DB::transaction(function () use ($user, $validated, $isDefault): SubtitleStylePreset {
            if ($isDefault) {
                $user->subtitleStylePresets()->update(['is_default' => false]);
            }

            return $user->subtitleStylePresets()->create([
                'name' => $validated['name'],
                'settings' => array_merge(Project::DEFAULT_STYLE_PRESET, $validated['settings']),
                'is_default' => $isDefault,
            ]);
        });

        return response()->json([
            'data' => $preset,
        ], 201);
    }

    public function destroy(SubtitleStylePreset $preset): JsonResponse
    {
        Gate::authorize('delete', $preset);

        $preset->delete();

        return response()->json([
            'deleted' => true,
        ]);
    }
}

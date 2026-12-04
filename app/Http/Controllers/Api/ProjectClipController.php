<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\DiscoverClipsRequest;
use App\Http\Requests\StoreProjectClipRequest;
use App\Http\Requests\UpdateProjectClipRequest;
use App\Models\Project;
use App\Models\ProjectClip;
use App\Services\GroqClipFinderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ProjectClipController extends Controller
{
    public function index(Project $project): JsonResponse
    {
        Gate::authorize('view', $project);

        $clips = $project->clips()
            ->get()
            ->map(static fn (ProjectClip $clip): array => $clip->toEditorArray())
            ->values();

        return response()->json([
            'data' => $clips,
        ]);
    }

    public function store(StoreProjectClipRequest $request, Project $project): JsonResponse
    {
        Gate::authorize('update', $project);

        $validated = $request->validated();
        $nextSequence = ((int) $project->clips()->max('sequence')) + 1;

        $clip = $project->clips()->create([
            'sequence' => $nextSequence,
            'title' => trim((string) $validated['title']),
            'hook_text' => array_key_exists('hook_text', $validated) && $validated['hook_text'] !== null
                ? trim((string) $validated['hook_text'])
                : null,
            'start_seconds' => round((float) $validated['start_seconds'], 3),
            'end_seconds' => round((float) $validated['end_seconds'], 3),
            'viral_score' => $validated['viral_score'] ?? null,
            'viral_reason' => $validated['viral_reason'] ?? null,
            'reframe_config' => $validated['reframe_config'] ?? null,
            'branding_config' => $validated['branding_config'] ?? null,
            'status' => $validated['status'] ?? 'draft',
        ]);

        return response()->json([
            'data' => $clip->toEditorArray(),
        ], 201);
    }

    public function update(UpdateProjectClipRequest $request, Project $project, ProjectClip $clip): JsonResponse
    {
        Gate::authorize('update', $project);
        abort_unless($clip->project_id === $project->id, 404);

        $validated = $request->validated();
        $nextStart = array_key_exists('start_seconds', $validated)
            ? round((float) $validated['start_seconds'], 3)
            : (float) $clip->start_seconds;
        $nextEnd = array_key_exists('end_seconds', $validated)
            ? round((float) $validated['end_seconds'], 3)
            : (float) $clip->end_seconds;

        if ($nextEnd <= $nextStart) {
            return response()->json([
                'message' => 'Waktu akhir klip harus lebih besar dari waktu mulai.',
                'errors' => ['end_seconds' => ['Waktu akhir klip harus lebih besar dari waktu mulai.']],
            ], 422);
        }

        if (array_key_exists('start_seconds', $validated)) {
            $validated['start_seconds'] = $nextStart;
        }
        if (array_key_exists('end_seconds', $validated)) {
            $validated['end_seconds'] = $nextEnd;
        }

        $clip->update($validated);

        return response()->json([
            'data' => $clip->fresh()->toEditorArray(),
        ]);
    }

    public function destroy(Project $project, ProjectClip $clip): JsonResponse
    {
        Gate::authorize('update', $project);
        abort_unless($clip->project_id === $project->id, 404);

        DB::transaction(function () use ($project, $clip): void {
            $clip->delete();

            $remaining = $project->clips()->get();
            foreach ($remaining as $idx => $item) {
                $seq = $idx + 1;
                if ($item->sequence !== $seq) {
                    $item->update(['sequence' => $seq]);
                }
            }
        });

        return response()->json([
            'deleted' => true,
        ]);
    }

    public function discover(
        DiscoverClipsRequest $request,
        Project $project,
        GroqClipFinderService $finder
    ): JsonResponse {
        Gate::authorize('update', $project);

        $project->load('segments');
        if ($project->segments->isEmpty()) {
            return response()->json([
                'message' => 'Jalankan Auto Subtitle terlebih dahulu agar AI Viral Finder dapat membaca transkrip video.',
            ], 422);
        }

        $validated = $request->validated();
        $maxClips = (int) ($validated['max_clips'] ?? 5);
        $minDuration = (float) ($validated['min_duration'] ?? 15.0);
        $maxDuration = max($minDuration + 5.0, (float) ($validated['max_duration'] ?? 75.0));
        $replaceExisting = (bool) ($validated['replace_existing'] ?? false);
        $audioPeaks = is_array($validated['audio_peaks'] ?? null) ? $validated['audio_peaks'] : [];

        $result = $finder->discover(
            $project->segments,
            (float) ($project->cut_duration_seconds ?: $project->source_duration_seconds ?: 0.0),
            $audioPeaks,
            $maxClips,
            $minDuration,
            $maxDuration,
            (string) ($project->language ?: 'id')
        );

        if (! ($result['ok'] ?? false)) {
            return response()->json([
                'reason' => $result['reason'] ?? 'discover_failed',
                'message' => $result['message'] ?? 'Gagal menganalisis momen viral.',
            ], (int) ($result['status'] ?? 502));
        }

        $discoveredClips = is_array($result['clips'] ?? null) ? $result['clips'] : [];

        $allClips = DB::transaction(function () use ($project, $discoveredClips, $replaceExisting): array {
            if ($replaceExisting) {
                $project->clips()->delete();
            }

            $sequence = ((int) $project->clips()->max('sequence')) + 1;
            $now = now();
            $records = [];

            foreach ($discoveredClips as $candidate) {
                $records[] = [
                    'project_id' => $project->id,
                    'sequence' => $sequence,
                    'title' => $candidate['title'],
                    'hook_text' => $candidate['hook_text'],
                    'start_seconds' => $candidate['start_seconds'],
                    'end_seconds' => $candidate['end_seconds'],
                    'viral_score' => $candidate['viral_score'],
                    'viral_reason' => $candidate['viral_reason'],
                    'reframe_config' => null,
                    'branding_config' => null,
                    'status' => 'draft',
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
                $sequence++;
            }

            if ($records !== []) {
                $project->clips()->insert($records);
            }

            return $project->clips()
                ->get()
                ->map(static fn (ProjectClip $clip): array => $clip->toEditorArray())
                ->values()
                ->all();
        });

        return response()->json([
            'model' => $result['model'] ?? null,
            'created' => count($discoveredClips),
            'data' => $allClips,
        ], 201);
    }
}

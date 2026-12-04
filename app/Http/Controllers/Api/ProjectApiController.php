<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProjectRequest;
use App\Http\Requests\SyncSegmentsRequest;
use App\Http\Requests\UpdateProjectRequest;
use App\Models\Project;
use App\Services\SrtFormatter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ProjectApiController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $projects = $request->user()
            ->projects()
            ->withCount(['segments', 'clips'])
            ->latest('updated_at')
            ->get()
            ->map(static fn (Project $project): array => $project->toEditorPayload());

        return response()->json([
            'data' => $projects,
        ]);
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $project = $request->user()->projects()->create([
            'title' => $validated['title'],
            'source_filename' => $validated['source_filename'] ?? null,
            'language' => $validated['language'] ?? 'id',
            'transcription_mode' => $validated['transcription_mode'] ?? 'auto',
            'local_model' => $validated['local_model'] ?? 'whisper-small',
            'cut_settings' => Project::DEFAULT_CUT_SETTINGS,
            'style_preset' => Project::DEFAULT_STYLE_PRESET,
            'clipper_config' => Project::DEFAULT_CLIPPER_CONFIG,
            'status' => 'draft',
        ]);

        $project->load(['segments', 'clips']);

        return response()->json([
            'data' => $project->toEditorPayload(),
        ], 201);
    }

    public function show(Project $project): JsonResponse
    {
        Gate::authorize('view', $project);

        $project->load(['segments', 'clips']);

        return response()->json([
            'data' => $project->toEditorPayload(),
        ]);
    }

    public function update(UpdateProjectRequest $request, Project $project): JsonResponse
    {
        Gate::authorize('update', $project);

        $validated = $request->validated();

        if (array_key_exists('cut_settings', $validated) && is_array($validated['cut_settings'])) {
            $validated['cut_settings'] = array_merge($project->resolvedCutSettings(), $validated['cut_settings']);
        }

        if (array_key_exists('style_preset', $validated) && is_array($validated['style_preset'])) {
            $validated['style_preset'] = array_merge($project->resolvedStylePreset(), $validated['style_preset']);
        }

        if (array_key_exists('clipper_config', $validated) && is_array($validated['clipper_config'])) {
            $validated['clipper_config'] = $project->mergeClipperConfig($validated['clipper_config']);
        }

        $project->update($validated);
        $project->load(['segments', 'clips']);

        return response()->json([
            'data' => $project->toEditorPayload(),
        ]);
    }

    public function destroy(Project $project): JsonResponse
    {
        Gate::authorize('delete', $project);

        $project->delete();

        return response()->json([
            'deleted' => true,
        ]);
    }

    /**
     * Atomically replace all subtitle segments for a project and return the formatted SRT text.
     */
    public function syncSegments(SyncSegmentsRequest $request, Project $project, SrtFormatter $formatter): JsonResponse
    {
        Gate::authorize('update', $project);

        $validated = $request->validated();
        $rawSegments = $validated['segments'];

        $updatedProject = DB::transaction(function () use ($project, $validated, $rawSegments): Project {
            $project->segments()->delete();

            $records = [];
            $sequence = 1;
            $now = now();

            foreach ($rawSegments as $item) {
                $text = trim((string) $item['text']);
                if ($text === '') {
                    continue;
                }

                $start = max(0.0, round((float) $item['start_seconds'], 3));
                $end = max($start, round((float) $item['end_seconds'], 3));

                $mappedWords = [];
                if (is_array($item['words'] ?? null)) {
                    foreach ($item['words'] as $wordItem) {
                        if (! is_array($wordItem)) {
                            continue;
                        }
                        $wordText = trim((string) ($wordItem['word'] ?? ''));
                        if ($wordText === '') {
                            continue;
                        }
                        $wordStart = max(0.0, round((float) ($wordItem['start'] ?? $start), 3));
                        $wordEnd = max($wordStart, round((float) ($wordItem['end'] ?? $wordStart), 3));
                        $mappedWords[] = [
                            'word' => $wordText,
                            'start' => $wordStart,
                            'end' => $wordEnd,
                        ];
                    }
                }

                $records[] = [
                    'project_id' => $project->id,
                    'sequence' => $sequence,
                    'start_seconds' => $start,
                    'end_seconds' => $end,
                    'text' => $text,
                    'words' => $mappedWords !== [] ? json_encode($mappedWords, JSON_UNESCAPED_UNICODE) : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
                $sequence++;
            }

            if ($records !== []) {
                $project->segments()->insert($records);
            }

            $projectUpdates = [];
            if (array_key_exists('transcription_source', $validated)) {
                $projectUpdates['transcription_source'] = $validated['transcription_source'];
            }
            if (array_key_exists('language', $validated)) {
                $projectUpdates['language'] = $validated['language'];
            }
            if ($records !== []) {
                $projectUpdates['status'] = 'subtitled';
            }

            if ($projectUpdates !== []) {
                $project->update($projectUpdates);
            }

            return $project->fresh(['segments', 'clips']);
        });

        return response()->json([
            'data' => $updatedProject->toEditorPayload(),
            'srt' => $formatter->format($updatedProject->segments),
        ]);
    }
}

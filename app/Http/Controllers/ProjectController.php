<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreProjectRequest;
use App\Models\Project;
use App\Services\SrtFormatter;
use App\Services\SubtitleExporter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\View\View;

class ProjectController extends Controller
{
    private const ALLOWED_STATUSES = ['draft', 'cut_ready', 'subtitled', 'exported'];

    /**
     * Display the authenticated user's project history dashboard.
     */
    public function index(Request $request): View
    {
        $search = trim((string) $request->query('q', ''));
        $rawStatus = (string) $request->query('status', '');
        $status = in_array($rawStatus, self::ALLOWED_STATUSES, true) ? $rawStatus : '';

        $projects = $request->user()
            ->projects()
            ->withCount('segments')
            ->when($search !== '', function ($query) use ($search) {
                $query->where(function ($nested) use ($search) {
                    $nested->where('title', 'like', '%'.$search.'%')
                        ->orWhere('source_filename', 'like', '%'.$search.'%');
                });
            })
            ->when($status !== '', fn ($query) => $query->where('status', $status))
            ->latest('updated_at')
            ->paginate(12)
            ->withQueryString();

        return view('dashboard', [
            'projects' => $projects,
            'filters' => [
                'q' => $search,
                'status' => $status,
            ],
        ]);
    }

    /**
     * Create a new project and redirect into its isolated editor workspace.
     */
    public function store(StoreProjectRequest $request): RedirectResponse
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

        return redirect()
            ->route('projects.editor', $project)
            ->with('status', 'Proyek berhasil dibuat.');
    }

    /**
     * Render the editor workspace for a specific project (served with COOP/COEP headers).
     */
    public function editor(Request $request, Project $project): View
    {
        Gate::authorize('view', $project);

        $project->load(['segments', 'clips']);
        $presets = $request->user()->subtitleStylePresets()->latest()->get();

        return view('projects.editor', [
            'project' => $project,
            'presets' => $presets,
            'projectPayload' => $project->toEditorPayload(),
        ]);
    }

    /**
     * Export the project's stored subtitle segments as an .srt file download.
     */
    public function exportSrt(Project $project, SrtFormatter $formatter): Response
    {
        Gate::authorize('view', $project);

        $project->load(['segments', 'clips']);
        $srt = $formatter->format($project->segments);
        $safeFilename = Str::slug($project->title ?: 'autocutsub-subtitle') ?: 'autocutsub-subtitle';

        return response($srt, 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$safeFilename.'.srt"',
        ]);
    }

    /**
     * Export the project's stored subtitle segments as a WebVTT (.vtt) download.
     */
    public function exportVtt(Project $project, SubtitleExporter $exporter): Response
    {
        Gate::authorize('view', $project);

        $project->load(['segments', 'clips']);
        $vtt = $exporter->toVtt($project->segments);
        $safeFilename = Str::slug($project->title ?: 'autocutsub-subtitle') ?: 'autocutsub-subtitle';

        return response($vtt, 200, [
            'Content-Type' => 'text/vtt; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$safeFilename.'.vtt"',
        ]);
    }

    /**
     * Export the project's stored subtitle segments as a plain-text transcript (.txt).
     */
    public function exportTxt(Project $project, SubtitleExporter $exporter): Response
    {
        Gate::authorize('view', $project);

        $project->load(['segments', 'clips']);
        $txt = $exporter->toTxt($project->segments);
        $safeFilename = Str::slug($project->title ?: 'autocutsub-subtitle') ?: 'autocutsub-subtitle';

        return response($txt, 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$safeFilename.'.txt"',
        ]);
    }

    /**
     * Delete a project owned by the authenticated user.
     */
    public function destroy(Project $project): RedirectResponse
    {
        Gate::authorize('delete', $project);

        $project->delete();

        return redirect()
            ->route('dashboard')
            ->with('status', 'Proyek berhasil dihapus.');
    }
}

<?php

namespace App\Models;

use Database\Factories\ProjectFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Project extends Model
{
    /** @use HasFactory<ProjectFactory> */
    use HasFactory;

    public const DEFAULT_CUT_SETTINGS = [
        'enabled' => true,
        'thresholdDb' => -35,
        'minSilenceMs' => 450,
        'paddingMs' => 120,
    ];

    public const DEFAULT_STYLE_PRESET = [
        'fontFamily' => 'Poppins',
        'fontSize' => 28,
        'primaryColor' => '#FFFFFF',
        'outlineColor' => '#000000',
        'outlineWidth' => 3,
        'backgroundColor' => '#000000',
        'backgroundOpacity' => 0.45,
        'position' => 'bottom',
        'marginV' => 48,
        'bold' => true,
        'uppercase' => false,
        'highlightMode' => 'none',
        'highlightColor' => '#FACC15',
    ];

    public const DEFAULT_CLIPPER_CONFIG = [
        'speed' => 1.0,
        'reframe' => [
            'mode' => 'original',
            'cropX' => 0.5,
            'cropY' => 0.5,
            'zoom' => 1.0,
            'splitRatio' => 0.5,
            'topCamera' => [
                'cropX' => 0.25,
                'cropY' => 0.5,
                'zoom' => 1.0,
            ],
            'bottomCamera' => [
                'cropX' => 0.75,
                'cropY' => 0.5,
                'zoom' => 1.0,
            ],
            'keyframes' => [],
        ],
        'branding' => [
            'hookEnabled' => false,
            'hookText' => '',
            'hookStyle' => 'bold-pill',
            'hookDurationSeconds' => 4,
            'watermarkText' => '',
            'watermarkPosition' => 'top-right',
            'watermarkOpacity' => 0.8,
            'progressBarEnabled' => false,
            'progressBarColor' => '#6366F1',
            'progressBarPosition' => 'bottom',
            'punchInEnabled' => false,
            'punchInIntervalSeconds' => 5,
            'punchInScale' => 1.1,
        ],
        'audioMix' => [
            'bgmVolume' => 0.2,
            'bgmDucking' => true,
            'bgmFadeSeconds' => 1.0,
        ],
    ];

    protected $fillable = [
        'user_id',
        'title',
        'source_filename',
        'source_duration_seconds',
        'cut_duration_seconds',
        'language',
        'transcription_source',
        'transcription_mode',
        'local_model',
        'cut_settings',
        'cut_segments',
        'style_preset',
        'clipper_config',
        'status',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'source_duration_seconds' => 'float',
            'cut_duration_seconds' => 'float',
            'cut_settings' => 'array',
            'cut_segments' => 'array',
            'style_preset' => 'array',
            'clipper_config' => 'array',
        ];
    }

    /**
     * Owner of this project.
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Ordered subtitle segments belonging to this project.
     *
     * @return HasMany<SubtitleSegment, $this>
     */
    public function segments(): HasMany
    {
        return $this->hasMany(SubtitleSegment::class)->orderBy('sequence');
    }

    /**
     * Ordered multi-clip queue entries belonging to this project.
     *
     * @return HasMany<ProjectClip, $this>
     */
    public function clips(): HasMany
    {
        return $this->hasMany(ProjectClip::class)->orderBy('sequence');
    }

    /**
     * Merge saved cut settings with defaults.
     *
     * @return array<string, mixed>
     */
    public function resolvedCutSettings(): array
    {
        return array_merge(self::DEFAULT_CUT_SETTINGS, $this->cut_settings ?? []);
    }

    /**
     * Merge saved subtitle style preset with defaults.
     *
     * @return array<string, mixed>
     */
    public function resolvedStylePreset(): array
    {
        return array_merge(self::DEFAULT_STYLE_PRESET, $this->style_preset ?? []);
    }

    /**
     * Merge saved clipper configuration with structured defaults.
     *
     * @return array<string, mixed>
     */
    public function resolvedClipperConfig(): array
    {
        return $this->mergeClipperConfigArrays(self::DEFAULT_CLIPPER_CONFIG, $this->clipper_config ?? []);
    }

    /**
     * Deep-merge an incoming clipper_config patch with the currently resolved configuration.
     *
     * @param  array<string, mixed>  $patch
     * @return array<string, mixed>
     */
    public function mergeClipperConfig(array $patch): array
    {
        return $this->mergeClipperConfigArrays($this->resolvedClipperConfig(), $patch);
    }

    /**
     * Merge two nested clipper configuration arrays safely.
     *
     * @param  array<string, mixed>  $base
     * @param  array<string, mixed>  $patch
     * @return array<string, mixed>
     */
    private function mergeClipperConfigArrays(array $base, array $patch): array
    {
        $resolved = $base;

        if (array_key_exists('speed', $patch) && is_numeric($patch['speed'])) {
            $resolved['speed'] = round(max(0.5, min(2.0, (float) $patch['speed'])), 2);
        }

        if (isset($patch['reframe']) && is_array($patch['reframe'])) {
            $reframe = array_merge($base['reframe'] ?? [], $patch['reframe']);
            if (isset($patch['reframe']['topCamera']) && is_array($patch['reframe']['topCamera'])) {
                $reframe['topCamera'] = array_merge(
                    $base['reframe']['topCamera'] ?? [],
                    $patch['reframe']['topCamera']
                );
            }
            if (isset($patch['reframe']['bottomCamera']) && is_array($patch['reframe']['bottomCamera'])) {
                $reframe['bottomCamera'] = array_merge(
                    $base['reframe']['bottomCamera'] ?? [],
                    $patch['reframe']['bottomCamera']
                );
            }
            $resolved['reframe'] = $reframe;
        }

        if (isset($patch['branding']) && is_array($patch['branding'])) {
            $resolved['branding'] = array_merge($base['branding'] ?? [], $patch['branding']);
        }

        if (isset($patch['audioMix']) && is_array($patch['audioMix'])) {
            $resolved['audioMix'] = array_merge($base['audioMix'] ?? [], $patch['audioMix']);
        }

        return $resolved;
    }

    /**
     * Build normalized project payload for the editor and JSON API responses.
     *
     * @return array<string, mixed>
     */
    public function toEditorPayload(): array
    {
        $segments = $this->relationLoaded('segments')
            ? $this->segments->map(static fn (SubtitleSegment $segment): array => [
                'id' => $segment->id,
                'sequence' => $segment->sequence,
                'start_seconds' => $segment->start_seconds,
                'end_seconds' => $segment->end_seconds,
                'text' => $segment->text,
                'words' => is_array($segment->words) ? $segment->words : [],
            ])->values()->all()
            : [];

        $clips = $this->relationLoaded('clips')
            ? $this->clips->map(static fn (ProjectClip $clip): array => $clip->toEditorArray())->values()->all()
            : [];

        return [
            'id' => $this->id,
            'title' => $this->title,
            'source_filename' => $this->source_filename,
            'source_duration_seconds' => $this->source_duration_seconds,
            'cut_duration_seconds' => $this->cut_duration_seconds,
            'language' => $this->language,
            'transcription_source' => $this->transcription_source,
            'transcription_mode' => $this->transcription_mode,
            'local_model' => $this->local_model,
            'cut_settings' => $this->resolvedCutSettings(),
            'cut_segments' => $this->cut_segments ?? [],
            'style_preset' => $this->resolvedStylePreset(),
            'clipper_config' => $this->resolvedClipperConfig(),
            'status' => $this->status,
            'segments_count' => $this->segments_count ?? count($segments),
            'segments' => $segments,
            'clips_count' => $this->clips_count ?? count($clips),
            'clips' => $clips,
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

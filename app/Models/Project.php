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
            'status' => $this->status,
            'segments_count' => $this->segments_count ?? count($segments),
            'segments' => $segments,
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

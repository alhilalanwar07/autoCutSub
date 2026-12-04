<?php

namespace App\Models;

use Database\Factories\ProjectClipFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProjectClip extends Model
{
    /** @use HasFactory<ProjectClipFactory> */
    use HasFactory;

    protected $fillable = [
        'project_id',
        'sequence',
        'title',
        'hook_text',
        'start_seconds',
        'end_seconds',
        'viral_score',
        'viral_reason',
        'reframe_config',
        'branding_config',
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
            'sequence' => 'integer',
            'start_seconds' => 'float',
            'end_seconds' => 'float',
            'viral_score' => 'integer',
            'reframe_config' => 'array',
            'branding_config' => 'array',
        ];
    }

    /**
     * Parent project that owns this clip.
     *
     * @return BelongsTo<Project, $this>
     */
    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /**
     * Convert clip record into normalized editor payload array.
     *
     * @return array<string, mixed>
     */
    public function toEditorArray(): array
    {
        return [
            'id' => $this->id,
            'sequence' => $this->sequence,
            'title' => $this->title,
            'hook_text' => $this->hook_text,
            'start_seconds' => $this->start_seconds,
            'end_seconds' => $this->end_seconds,
            'viral_score' => $this->viral_score,
            'viral_reason' => $this->viral_reason,
            'reframe_config' => $this->reframe_config,
            'branding_config' => $this->branding_config,
            'status' => $this->status,
        ];
    }
}

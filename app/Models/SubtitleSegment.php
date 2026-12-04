<?php

namespace App\Models;

use Database\Factories\SubtitleSegmentFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SubtitleSegment extends Model
{
    /** @use HasFactory<SubtitleSegmentFactory> */
    use HasFactory;

    protected $fillable = [
        'project_id',
        'sequence',
        'start_seconds',
        'end_seconds',
        'text',
        'words',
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
            'words' => 'array',
        ];
    }

    /**
     * Parent project of this subtitle segment.
     *
     * @return BelongsTo<Project, $this>
     */
    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }
}

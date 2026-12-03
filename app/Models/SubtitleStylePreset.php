<?php

namespace App\Models;

use Database\Factories\SubtitleStylePresetFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SubtitleStylePreset extends Model
{
    /** @use HasFactory<SubtitleStylePresetFactory> */
    use HasFactory;

    protected $fillable = [
        'user_id',
        'name',
        'settings',
        'is_default',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'settings' => 'array',
            'is_default' => 'boolean',
        ];
    }

    /**
     * Owner of this preset.
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}

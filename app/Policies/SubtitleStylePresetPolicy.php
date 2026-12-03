<?php

namespace App\Policies;

use App\Models\SubtitleStylePreset;
use App\Models\User;

class SubtitleStylePresetPolicy
{
    /**
     * Determine whether the user can view the style preset.
     */
    public function view(User $user, SubtitleStylePreset $preset): bool
    {
        return $preset->user_id === $user->id;
    }

    /**
     * Determine whether the user can update the style preset.
     */
    public function update(User $user, SubtitleStylePreset $preset): bool
    {
        return $preset->user_id === $user->id;
    }

    /**
     * Determine whether the user can delete the style preset.
     */
    public function delete(User $user, SubtitleStylePreset $preset): bool
    {
        return $preset->user_id === $user->id;
    }
}

<?php

namespace Database\Factories;

use App\Models\Project;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Project>
 */
class ProjectFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'title' => fake()->sentence(3),
            'source_filename' => fake()->slug(2).'.mp4',
            'source_duration_seconds' => 60.0,
            'cut_duration_seconds' => 48.5,
            'language' => 'id',
            'transcription_source' => 'none',
            'transcription_mode' => 'auto',
            'local_model' => 'whisper-small',
            'cut_settings' => Project::DEFAULT_CUT_SETTINGS,
            'cut_segments' => null,
            'style_preset' => Project::DEFAULT_STYLE_PRESET,
            'status' => 'draft',
        ];
    }
}

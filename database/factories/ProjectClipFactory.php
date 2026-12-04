<?php

namespace Database\Factories;

use App\Models\Project;
use App\Models\ProjectClip;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ProjectClip>
 */
class ProjectClipFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'project_id' => Project::factory(),
            'sequence' => 1,
            'title' => 'Momen Viral Klip #1',
            'hook_text' => 'Kenapa cara ini bikin retensi naik drastis?',
            'start_seconds' => 0.0,
            'end_seconds' => 30.0,
            'viral_score' => 85,
            'viral_reason' => 'Memiliki hook kuat dan alur cerita padat.',
            'reframe_config' => null,
            'branding_config' => null,
            'status' => 'draft',
        ];
    }
}

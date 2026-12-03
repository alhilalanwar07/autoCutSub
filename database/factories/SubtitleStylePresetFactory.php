<?php

namespace Database\Factories;

use App\Models\Project;
use App\Models\SubtitleStylePreset;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SubtitleStylePreset>
 */
class SubtitleStylePresetFactory extends Factory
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
            'name' => fake()->words(2, true),
            'settings' => Project::DEFAULT_STYLE_PRESET,
            'is_default' => false,
        ];
    }
}

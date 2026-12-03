<?php

namespace Database\Factories;

use App\Models\Project;
use App\Models\SubtitleSegment;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SubtitleSegment>
 */
class SubtitleSegmentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $start = fake()->randomFloat(3, 0, 30);

        return [
            'project_id' => Project::factory(),
            'sequence' => 1,
            'start_seconds' => $start,
            'end_seconds' => round($start + fake()->randomFloat(3, 1.0, 4.0), 3),
            'text' => fake()->sentence(6),
        ];
    }
}

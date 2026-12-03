<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title', 255);
            $table->string('source_filename', 255)->nullable();
            $table->decimal('source_duration_seconds', 10, 3)->nullable();
            $table->decimal('cut_duration_seconds', 10, 3)->nullable();
            $table->string('language', 16)->default('id');
            $table->string('transcription_source', 24)->default('none');
            $table->string('transcription_mode', 24)->default('auto');
            $table->string('local_model', 32)->default('whisper-small');
            $table->json('cut_settings')->nullable();
            $table->json('cut_segments')->nullable();
            $table->json('style_preset')->nullable();
            $table->string('status', 24)->default('draft');
            $table->timestamps();

            $table->index(['user_id', 'updated_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('projects');
    }
};

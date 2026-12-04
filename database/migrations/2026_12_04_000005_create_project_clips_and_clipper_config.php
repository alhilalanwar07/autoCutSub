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
        Schema::create('project_clips', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('sequence')->default(1);
            $table->string('title', 180);
            $table->string('hook_text', 255)->nullable();
            $table->decimal('start_seconds', 10, 3);
            $table->decimal('end_seconds', 10, 3);
            $table->unsignedTinyInteger('viral_score')->nullable();
            $table->text('viral_reason')->nullable();
            $table->json('reframe_config')->nullable();
            $table->json('branding_config')->nullable();
            $table->string('status', 24)->default('draft');
            $table->timestamps();

            $table->index(['project_id', 'sequence']);
        });

        Schema::table('projects', function (Blueprint $table): void {
            $table->json('clipper_config')->nullable()->after('style_preset');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropColumn('clipper_config');
        });

        Schema::dropIfExists('project_clips');
    }
};

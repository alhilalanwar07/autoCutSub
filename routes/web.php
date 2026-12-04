<?php

use App\Http\Controllers\Api\ProjectApiController;
use App\Http\Controllers\Api\StylePresetController;
use App\Http\Controllers\Api\TranscribeController;
use App\Http\Controllers\CoiAssetController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\ProjectController;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

Route::get('/', function () {
    if (Auth::check()) {
        return redirect()->route('dashboard');
    }

    return view('welcome');
});

Route::get('/coi-assets/{path}', [CoiAssetController::class, 'show'])
    ->where('path', '.*')
    ->withoutMiddleware([
        AddQueuedCookiesToResponse::class,
        StartSession::class,
        ShareErrorsFromSession::class,
        PreventRequestForgery::class,
    ])
    ->name('coi.assets');

Route::middleware('auth')->group(function () {
    Route::get('/dashboard', [ProjectController::class, 'index'])->name('dashboard');
    Route::post('/projects', [ProjectController::class, 'store'])->name('projects.store');
    Route::get('/projects/{project}/export/srt', [ProjectController::class, 'exportSrt'])->name('projects.export.srt');
    Route::get('/projects/{project}/export/vtt', [ProjectController::class, 'exportVtt'])->name('projects.export.vtt');
    Route::get('/projects/{project}/export/txt', [ProjectController::class, 'exportTxt'])->name('projects.export.txt');
    Route::delete('/projects/{project}', [ProjectController::class, 'destroy'])->name('projects.destroy');

    // Cross-Origin Isolation strictly scoped to the editor route for FFmpeg.wasm SharedArrayBuffer + Hugging Face CDN credentialless fetch.
    Route::get('/projects/{project}/editor', [ProjectController::class, 'editor'])
        ->middleware('coi')
        ->name('projects.editor');

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    Route::prefix('api')->name('api.')->group(function () {
        Route::post('/transcribe', [TranscribeController::class, 'store'])
            ->middleware('throttle:transcribe')
            ->name('transcribe');

        Route::get('/projects', [ProjectApiController::class, 'index'])->name('projects.index');
        Route::post('/projects', [ProjectApiController::class, 'store'])->name('projects.store');
        Route::get('/projects/{project}', [ProjectApiController::class, 'show'])->name('projects.show');
        Route::patch('/projects/{project}', [ProjectApiController::class, 'update'])->name('projects.update');
        Route::delete('/projects/{project}', [ProjectApiController::class, 'destroy'])->name('projects.destroy');
        Route::put('/projects/{project}/segments', [ProjectApiController::class, 'syncSegments'])->name('projects.segments.sync');

        Route::get('/style-presets', [StylePresetController::class, 'index'])->name('style-presets.index');
        Route::post('/style-presets', [StylePresetController::class, 'store'])->name('style-presets.store');
        Route::delete('/style-presets/{preset}', [StylePresetController::class, 'destroy'])->name('style-presets.destroy');
    });
});

require __DIR__.'/auth.php';

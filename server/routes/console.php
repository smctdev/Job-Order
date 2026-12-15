<?php

use App\Models\ExportJob;
use App\Services\ExportJobService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::call(function (): void {
    $exportJobService = app(ExportJobService::class);

    ExportJob::whereIn('status', ['completed', 'expired'])
        ->whereNotNull('file_path')
        ->where('updated_at', '<', now()->subHours(ExportJobService::EXPIRATION_HOURS))
        ->chunkById(100, function ($jobs) use ($exportJobService): void {
            foreach ($jobs as $job) {
                $exportJobService->markAsExpired($job);
            }
        });

    $exportJobService->purgeOrphanedExportFiles();
})->name('export-reports:cleanup')->everyFifteenMinutes();

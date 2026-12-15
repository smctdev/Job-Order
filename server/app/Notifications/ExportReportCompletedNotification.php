<?php

namespace App\Notifications;

use App\Models\ExportJob;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class ExportReportCompletedNotification extends Notification
{
    use Queueable;

    public function __construct(
        public ExportJob $exportJob
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        $startDate = $this->exportJob->filters['start_date'] ?? '';
        $endDate = $this->exportJob->filters['end_date'] ?? '';
        $isFailed = $this->exportJob->status === 'failed';

        return [
            'export_job_id' => $this->exportJob->id,
            'uuid' => $this->exportJob->uuid,
            'status' => $this->exportJob->status,
            'progress' => $this->exportJob->progress,
            'filters' => $this->exportJob->filters,
            'file_name' => "date-{$startDate}, {$endDate}-reports.xlsx",
            'message' => $isFailed
                ? ($this->exportJob->error_message ?? 'Export report failed.')
                : "Job Order report ({$startDate} to {$endDate}) is ready for download.",
            'error_message' => $this->exportJob->error_message,
        ];
    }
}
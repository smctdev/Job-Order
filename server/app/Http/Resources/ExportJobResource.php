<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

class ExportJobResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $startDate = $this->filters['start_date'] ?? 'report';
        $endDate = $this->filters['end_date'] ?? 'export';
        $fileName = "date-{$startDate}, {$endDate}-reports.xlsx";

        $fileExists = $this->status === 'completed'
            && !empty($this->file_path)
            && Storage::disk('local')->exists($this->file_path);

        $downloadUrl = $fileExists
            ? URL::temporarySignedRoute(
                'api.v1.reports.export.download',
                now()->addMinutes(30),
                ['uuid' => $this->uuid],
                absolute: false,
            )
            : null;

        $fileSizeBytes = $fileExists ? Storage::disk('local')->size($this->file_path) : null;

        $notification = $this->matched_notification ?? null;

        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'status' => $this->status,
            'progress' => (int) $this->progress,
            'filters' => $this->display_filters ?? $this->filters ?? [],
            'file_name' => $fileName,
            'file_exists' => $fileExists,
            'file_size_bytes' => $fileSizeBytes,
            'download_url' => $downloadUrl,
            'error_message' => $this->status === 'failed' ? 'Export processing failed.' : null,
            'user' => [
                'id' => $this->user?->id,
                'name' => $this->user?->name,
                'code' => $this->user?->code,
                'email' => $this->user?->email,
                'branch' => $this->user?->branch ? [
                    'id' => $this->user->branch->id,
                    'branch_name' => $this->user->branch->branch_name,
                    'branch_code' => $this->user->branch->branch_code,
                ] : null,
            ],
            'notification' => $notification ? [
                'id' => $notification->id,
                'type' => $notification->type,
                'data' => $notification->data,
                'read_at' => $notification->read_at?->toISOString(),
                'is_read' => $notification->read_at !== null,
                'created_at' => $notification->created_at?->toISOString(),
            ] : null,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}

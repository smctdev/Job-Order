<?php

namespace App\Services;

use App\Models\AreaManager;
use App\Models\ExportJob;
use App\Models\User;
use App\Notifications\ExportReportCompletedNotification;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;

class ExportJobService
{
    public const EXPIRATION_HOURS = 24;

    public function getExportJobs(User $authUser, array $filters = []): array
    {
        $this->expireOldJobsForUser($authUser->id);

        $perPage = $filters['per_page'] ?? 10;
        $search = $filters['search'] ?? null;
        $status = $filters['status'] ?? null;
        $sortBy = $filters['sort_by'] ?? 'id';
        $sortDirection = $filters['sort_direction'] ?? 'desc';

        $query = ExportJob::query()
            ->with(['user.branch'])
            ->where('export_jobs.user_id', $authUser->id)
            ->when($status, function ($q) use ($status) {
                $q->where('export_jobs.status', $status);
            })
            ->when($search, function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('export_jobs.uuid', 'like', "%{$search}%")
                        ->orWhere('export_jobs.status', 'like', "%{$search}%")
                        ->orWhere('export_jobs.error_message', 'like', "%{$search}%")
                        ->orWhere('export_jobs.filters->start_date', 'like', "%{$search}%")
                        ->orWhere('export_jobs.filters->end_date', 'like', "%{$search}%");
                });
            });

        $allowedSorts = ['id', 'status', 'progress', 'created_at', 'updated_at'];
        $column = in_array($sortBy, $allowedSorts, true) ? $sortBy : 'id';
        $direction = strtolower((string) $sortDirection) === 'asc' ? 'asc' : 'desc';
        $query->orderBy("export_jobs.{$column}", $direction);

        $paginator = $query->paginate($perPage)->withQueryString();

        $uuids = $paginator->getCollection()->pluck('uuid')->filter()->values()->all();

        $notificationsByUuid = collect();
        if (!empty($uuids)) {
            $notifications = DatabaseNotification::query()
                ->where('notifiable_type', User::class)
                ->where('notifiable_id', $authUser->id)
                ->where('type', ExportReportCompletedNotification::class)
                ->whereIn('data->uuid', $uuids)
                ->latest()
                ->get();

            $notificationsByUuid = $notifications->keyBy(fn ($n) => $n->data['uuid'] ?? null);
        }

        $filtersByJobId = $this->withFilterNames(
            $paginator->getCollection()->mapWithKeys(fn (ExportJob $job) => [$job->id => $job->filters ?? []])
        );

        $paginator->getCollection()->transform(function (ExportJob $job) use ($filtersByJobId, $notificationsByUuid) {
            $job->setAttribute('display_filters', $filtersByJobId->get($job->id));
            $job->setAttribute('matched_notification', $notificationsByUuid->get($job->uuid));
            return $job;
        });

        $unreadNotificationsCount = $authUser->unreadNotifications()
            ->where('type', ExportReportCompletedNotification::class)
            ->count();

        return [
            'data' => $paginator,
            'unread_notifications_count' => $unreadNotificationsCount,
        ];
    }

    /**
     * @param  Collection<int, array<string, mixed>>  $filterSets
     * @return Collection<int, array<string, mixed>>
     */
    public function withFilterNames(Collection $filterSets): Collection
    {
        $branchUserIds = $filterSets->whereNull('branch_name')->pluck('user_id')->filter()->unique();
        $areaManagerIds = $filterSets->whereNull('area_manager_name')->pluck('area_manager_id')->filter()->unique();

        $branchNames = $branchUserIds->isEmpty()
            ? collect()
            : User::whereKey($branchUserIds->all())->pluck('name', 'id');
        $areaManagerNames = $areaManagerIds->isEmpty()
            ? collect()
            : AreaManager::whereKey($areaManagerIds->all())->pluck('name', 'id');

        return $filterSets->map(function (array $filters) use ($branchNames, $areaManagerNames): array {
            if (isset($filters['user_id'])) {
                $filters['branch_name'] ??= $branchNames->get($filters['user_id']);
            }

            if (isset($filters['area_manager_id'])) {
                $filters['area_manager_name'] ??= $areaManagerNames->get($filters['area_manager_id']);
            }

            return $filters;
        });
    }

    public function expireOldJobsForUser(int $userId): void
    {
        ExportJob::where('user_id', $userId)
            ->whereIn('status', ['completed', 'expired'])
            ->whereNotNull('file_path')
            ->where('updated_at', '<', now()->subHours(self::EXPIRATION_HOURS))
            ->chunkById(100, function ($jobs) {
                foreach ($jobs as $job) {
                    $this->markAsExpired($job);
                }
            });
    }

    public function expireIfNeeded(ExportJob $exportJob): ExportJob
    {
        if (
            in_array($exportJob->status, ['completed', 'expired'], true) &&
            $exportJob->updated_at &&
            $exportJob->updated_at->lt(now()->subHours(self::EXPIRATION_HOURS))
        ) {
            return $this->markAsExpired($exportJob);
        }

        return $exportJob;
    }

    public function markAsExpired(ExportJob $exportJob): ExportJob
    {
        if (!in_array($exportJob->status, ['completed', 'expired'], true)) {
            return $exportJob;
        }

        $deleted = true;

        if ($exportJob->file_path) {
            $deleted = $this->deletePhysicalExportFile($exportJob->file_path);
        }

        if ($deleted) {
            $exportJob->update([
                'status' => 'expired',
                'file_path' => null,
            ]);
        } elseif ($exportJob->status === 'completed') {
            $exportJob->update([
                'status' => 'expired',
            ]);
        }

        return $exportJob->fresh();
    }

    public function deletePhysicalExportFile(string $relativePath): bool
    {
        $normalized = ltrim(str_replace('\\', '/', $relativePath), '/');
        $withoutPrivate = preg_replace('#^private/#', '', $normalized);

        $candidateDiskPaths = array_unique([$normalized, $withoutPrivate]);

        /** @var FilesystemAdapter $disk */
        $disk = Storage::disk('local');
        foreach ($candidateDiskPaths as $diskPath) {
            if ($disk->exists($diskPath)) {
                $disk->delete($diskPath);
            }
        }

        $candidateFullPaths = array_unique([
            $disk->path($normalized),
            $disk->path($withoutPrivate),
            storage_path('app/' . $normalized),
            storage_path('app/private/' . $withoutPrivate),
        ]);

        foreach ($candidateFullPaths as $fullPath) {
            if (File::exists($fullPath)) {
                @chmod($fullPath, 0666);
                File::delete($fullPath);
            }
        }

        foreach ($candidateFullPaths as $fullPath) {
            if (File::exists($fullPath)) {
                return false;
            }
        }

        return true;
    }

    public function purgeOrphanedExportFiles(): int
    {
        $cutoffTimestamp = now()->subHours(self::EXPIRATION_HOURS)->getTimestamp();
        $deletedCount = 0;

        /** @var FilesystemAdapter $disk */
        $disk = Storage::disk('local');
        $directories = array_unique([
            $disk->path('exports'),
            storage_path('app/exports'),
            storage_path('app/private/exports'),
        ]);

        foreach ($directories as $dir) {
            if (!File::isDirectory($dir)) {
                continue;
            }

            foreach (File::allFiles($dir) as $file) {
                if ($file->getMTime() < $cutoffTimestamp) {
                    @chmod($file->getPathname(), 0666);
                    if (File::delete($file->getPathname())) {
                        $deletedCount++;
                    }
                }
            }
        }

        return $deletedCount;
    }

    public function markNotificationAsRead(User $authUser, string $uuid): void
    {
        ExportJob::where('uuid', $uuid)
            ->where('user_id', $authUser->id)
            ->firstOrFail();

        DatabaseNotification::query()
            ->where('notifiable_type', User::class)
            ->where('notifiable_id', $authUser->id)
            ->where('type', ExportReportCompletedNotification::class)
            ->where('data->uuid', $uuid)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
    }

    public function markAllNotificationsAsRead(User $authUser): void
    {
        $authUser->unreadNotifications()
            ->where('type', ExportReportCompletedNotification::class)
            ->update(['read_at' => now()]);
    }
}

<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\ExportJobIndexRequest;
use App\Http\Resources\ExportJobResource;
use App\Jobs\ProcessExportReportJob;
use App\Models\ExportJob;
use App\Models\User;
use App\Models\UserExportLog;
use App\Services\ExportJobService;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ExportReportController extends Controller
{
    public function __construct(
        private readonly ExportJobService $exportJobService
    ) {}

    public function index(ExportJobIndexRequest $request): JsonResponse
    {
        $result = $this->exportJobService->getExportJobs(
            $request->user(),
            $request->validated()
        );

        $paginator = $result['data'];

        $paginator->setCollection(
            collect(ExportJobResource::collection($paginator->getCollection())->resolve($request))
        );

        return response()->json([
            'message' => 'Export jobs retrieved successfully.',
            'unread_notifications_count' => $result['unread_notifications_count'],
            'data' => $paginator,
        ]);
    }

    public function markAsRead(Request $request, string $uuid): JsonResponse
    {
        $this->exportJobService->markNotificationAsRead($request->user(), $uuid);

        return response()->json([
            'message' => 'Export notification marked as read.',
        ]);
    }

    public function markAllAsRead(Request $request): JsonResponse
    {
        $this->exportJobService->markAllNotificationsAsRead($request->user());

        return response()->json([
            'message' => 'All export notifications marked as read.',
        ]);
    }

    public function start(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'start_date' => ['required', 'date_format:Y-m-d'],
            'end_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'area_manager_id' => ['nullable', 'integer', 'exists:area_managers,id'],
            'job_order_type' => ['nullable', 'string', 'max:255'],
            'search' => ['nullable', 'string', 'max:255'],
        ]);

        $days = Carbon::parse($validated['start_date'])->diffInDays(Carbon::parse($validated['end_date']));
        abort_if($days > 365, 422, 'Export reports can cover up to 366 days.');

        /** @var User $user */
        $user = $request->user();
        $exportJob = DB::transaction(function () use ($user, $validated): ExportJob {
            $user->newQuery()->whereKey($user->id)->lockForUpdate()->firstOrFail();

            $activeJobs = ExportJob::where('user_id', $user->id)
                ->whereIn('status', ['pending', 'processing'])
                ->where('updated_at', '>', now()->subHours(2))
                ->count();
            abort_if($activeJobs >= 5, 429, 'Wait for one of your current exports to finish.');

            $filters = $this->exportJobService->withFilterNames(collect([$validated]))->sole();
            UserExportLog::create(['user_id' => $user->id]);
            $job = ExportJob::create([
                'user_id' => $user->id,
                'uuid' => (string) Str::uuid(),
                'status' => 'pending',
                'progress' => 0,
                'filters' => $filters,
            ]);

            ProcessExportReportJob::dispatch($job->id)->afterCommit();

            return $job;
        });

        return response()->json([
            'uuid' => $exportJob->uuid,
            'status' => $exportJob->status,
            'progress' => $exportJob->progress,
            'filters' => $exportJob->filters,
        ], 202);
    }

    public function status(Request $request, string $uuid): JsonResponse
    {
        $user = $request->user();

        $exportJob = ExportJob::where('uuid', $uuid)
            ->where('user_id', $user->id)
            ->firstOrFail();

        $exportJob = $this->exportJobService->expireIfNeeded($exportJob);

        $downloadUrl = null;
        if ($exportJob->status === 'completed' && $exportJob->file_path) {
            $downloadUrl = URL::temporarySignedRoute(
                'api.v1.reports.export.download',
                now()->addHours(ExportJobService::EXPIRATION_HOURS),
                ['uuid' => $exportJob->uuid],
                absolute: false,
            );
        }

        return response()->json([
            'uuid' => $exportJob->uuid,
            'status' => $exportJob->status,
            'progress' => $exportJob->progress,
            'download_url' => $downloadUrl,
            'error_message' => $exportJob->status === 'failed' ? 'Export processing failed.' : null,
        ]);
    }

    public function download(Request $request, string $uuid): BinaryFileResponse
    {
        abort_unless(URL::hasValidSignature($request, absolute: false), 403, 'Invalid or expired download link.');

        $exportJob = ExportJob::where('uuid', $uuid)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $exportJob = $this->exportJobService->expireIfNeeded($exportJob);

        if ($exportJob->status === 'expired') {
            abort(410, 'This export report has expired.');
        }

        /** @var FilesystemAdapter $disk */
        $disk = Storage::disk('local');
        if ($exportJob->status !== 'completed' || ! $exportJob->file_path || ! $disk->exists($exportJob->file_path)) {
            abort(404, 'Export file not found.');
        }

        $fullPath = $disk->path($exportJob->file_path);
        $startDate = $exportJob->filters['start_date'] ?? 'report';
        $endDate = $exportJob->filters['end_date'] ?? 'export';
        $fileName = "date-{$startDate}, {$endDate}-reports.xlsx";

        return response()->download($fullPath, $fileName, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Length' => filesize($fullPath),
        ]);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\NotificationRequest;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function __construct(
        private readonly NotificationService $notificationService
    ) {}
    

public function index(NotificationRequest $request) : JsonResponse
{
    $user = $request->user();
    $paginator = $this->notificationService->getEmployeeNotifications($user, $request->validated());

    return response()->json([
        'message' => 'Notifications retrieved successfully',
        'data' => $paginator,
    ]);
}

public function markAsRead(Request $request, string $id): JsonResponse
{
    $user = $request->user();
    $notification = $this->notificationService->markAsRead($user, $id);

    return response()->json([
        'message' => 'Notification marked as read successfully.',
        'data' => [
            'id' => $notification->id,
            'type' => $notification->type,
            'data' => $notification->data,
            'read_at' => $notification->read_at?->toISOString(),
            'created_at' => $notification->created_at?->toISOString(),
        ],
    ]);
}

public function markAllAsRead(Request $request): JsonResponse
{
    $user = $request->user();
    $this->notificationService->markAllAsRead($user);

    return response()->json([
        'message' => 'All notifications marked as read successfully.',
        'data' => null,
    ]);
}

public function getUnreadCount(Request $request): JsonResponse
{
    $user = $request->user();
    $count = $this->notificationService->getUnreadCount($user);

    return response()->json([
        'message' => 'Unread notifications count retrieved successfully.',
        'data' => ['unread_count' => $count],
    ]);
}
}
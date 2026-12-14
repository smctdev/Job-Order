<?php

namespace App\Services;

use App\Models\Ticket;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Pagination\Paginator;
use Illuminate\Support\Facades\DB;
class NotificationService
{
    public function getEmployeeNotifications(object $user, array $filter = []): LengthAwarePaginator
    {
        $perPage = (int) ($filter['per_page'] ?? 15);
        $statusFilter = $filter['status'] ?? null;

        $query = $user->notifications();

        if ($statusFilter === 'unread') {
            $query->whereNull('read_at');
        } elseif ($statusFilter === 'read') {
            $query->whereNotNull('read_at');
        }

        $allNotifications = $query->latest()->get();

        $validNotifications = $allNotifications->filter(function ($notification) {
            $data = $notification->data ?? [];

            if (isset($data['ticket_id'])) {
                return Ticket::where('id', $data['ticket_id'])->exists();
            }

            return true;
        })->values();

        $currentPage = Paginator::resolveCurrentPage() ?: 1;

        $paginator = new LengthAwarePaginator(
            $validNotifications->forPage($currentPage, $perPage)->values(),
            $validNotifications->count(),
            $perPage,
            $currentPage,
            ['path' => Paginator::resolveCurrentPath()]
        );

        return $paginator->withQueryString();
    }

   public function markAsRead(object $user, string $notificationId)
    {
        return DB::transaction(function () use ($user, $notificationId) {
            $notification = $user->notifications()
                ->where('id', $notificationId)
                ->firstOrFail();

            if (is_null($notification->read_at)) {
                $notification->update(['read_at' => now()]);
            }

            return $notification->fresh();
        });
    }

    public function markAllAsRead(object $user): void
    {
        DB::transaction(function () use ($user) {
            $user->notifications()
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
        });
    }

    public function getUnreadCount(object $user): int
    {
        $notifications = $user->notifications()->whereNull('read_at')->get();

        return $notifications->filter(function ($notification){
            $data = $notification->data ?? [];
            if(isset($data['ticket_id'])){
                return Ticket::where('id', $data['ticket_id'])->exists();
            }
            return true;
        })->count();
    }
}
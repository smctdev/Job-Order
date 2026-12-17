<?php

namespace App\Services;

use App\Models\JobOrder;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;

class BranchPersonnelService
{
    public function getBranchPersonnel(): array
    {
        $userId = Auth::id();

        if ($userId === null) {
            return [
                'branch_managers' => [],
                'service_advisor' => [],
            ];
        }

        $cacheKey = 'job_order_lookups:' . $userId;

        return Cache::remember($cacheKey, 600, function () use ($userId): array {
            $jobOrders = JobOrder::query()
                ->whereHas('customer', function ($query) use ($userId) {
                    $query->where('user_id', $userId);
                })
                ->get(['branch_manager', 'service_advisor']);

            return [
                'branch_managers' => $jobOrders->pluck('branch_manager')->filter()->unique()->values()->all(),
                'service_advisor' => $jobOrders->pluck('service_advisor')->filter()->unique()->values()->all(),
            ];
        });
    }
}
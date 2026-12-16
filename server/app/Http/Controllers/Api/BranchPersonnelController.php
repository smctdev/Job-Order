<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\BranchPersonnelService;
use Illuminate\Http\JsonResponse;

class BranchPersonnelController extends Controller
{
    public function __construct(
        private readonly BranchPersonnelService $branchPersonnelService
    ) {}

    public function index(): JsonResponse
    {
        $data = $this->branchPersonnelService->getBranchPersonnel();

        return response()->json([
            'message' => 'Branch managers and service advisors retrieved successfully.',
            'data' => $data,
        ]);
    }
}
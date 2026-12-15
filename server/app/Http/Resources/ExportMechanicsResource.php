<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ExportReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $jobOrder = $this->jobOrder;
        $isJobRequest = $this->type === 'job_request';
        $isPartsReplacement = $this->type === 'parts_replacement';

        $couponBrand = $isJobRequest && filled($this->part_brand) && strtolower(trim($this->part_brand)) !== 'n/a'
            ? $this->part_brand
            : '';

        return [
            'Date' => $jobOrder?->date?->format('Y-m-d'),
            'JO Number' => $jobOrder?->job_order_number,
            'Branch Name' => $jobOrder?->mechanics->first()?->user?->name ?? $jobOrder?->customer?->user?->name,
            'Customer Name' => $jobOrder?->customer?->name,
            'Contact Number' => $jobOrder?->customer?->contact_number,
            'Address' => $jobOrder?->customer?->address,
            'Model' => $jobOrder?->model,
            'Engine/Frame No.' => $jobOrder?->engine_number,
            'Dealer Name' => $jobOrder?->dealers_name,
            'Next Service Date' => $jobOrder?->next_schedule_date?->format('Y-m-d'),
            'Mileage' => $jobOrder?->mileage,
            'Job Requests' => $isJobRequest ? $this->category : '',
            'Coupon Brand' => $couponBrand,
            'Job Amount' => $isJobRequest ? $this->amount : '',
            'Part Used' => $isPartsReplacement ? $this->category : '',
            'Quantity' => $isPartsReplacement ? $this->quantity : '',
            'Part Brand' => $isPartsReplacement ? $this->part_brand : '',
            'Part Number' => $isPartsReplacement ? $this->part_number : '',
            'Part Used Amount ' => $isPartsReplacement ? $this->amount : '',
            'General Remarks ' => $jobOrder?->general_remarks,
            'JO Category' => $jobOrder?->category,
            'JO Status' => $jobOrder?->status,
            'Reason for Cancellation' => $jobOrder?->reason_for_cancellation,
        ];
    }
}
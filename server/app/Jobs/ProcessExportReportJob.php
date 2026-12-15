<?php

namespace App\Jobs;

use App\Http\Resources\Admin\ExportReportResource;
use App\Models\ActivityLog;
use App\Models\ExportJob;
use App\Models\JobOrderDetail;
use App\Models\User;
use App\Notifications\ExportReportCompletedNotification;
use Carbon\Carbon;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Storage;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Cell\StringCell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Border;
use OpenSpout\Common\Entity\Style\BorderName;
use OpenSpout\Common\Entity\Style\BorderPart;
use OpenSpout\Common\Entity\Style\BorderStyle;
use OpenSpout\Common\Entity\Style\BorderWidth;
use OpenSpout\Common\Entity\Style\CellAlignment;
use OpenSpout\Common\Entity\Style\CellVerticalAlignment;
use OpenSpout\Common\Entity\Style\Color;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Writer\XLSX\Entity\SheetView;
use OpenSpout\Writer\XLSX\Options;
use OpenSpout\Writer\XLSX\Writer;
use Throwable;

class ProcessExportReportJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 900;

    public int $tries = 1;

    public function __construct(
        public int $exportJobId
    ) {}

    public function handle(): void
    {
        $exportJob = ExportJob::findOrFail($this->exportJobId);
        $user = User::findOrFail($exportJob->user_id);
        $filters = $exportJob->filters ?? [];

        $exportJob->update([
            'status' => 'processing',
            'progress' => 5,
        ]);

        $startDate = Carbon::createFromFormat('Y-m-d', $filters['start_date'])->startOfDay()->toDateTimeString();
        $endDate = Carbon::createFromFormat('Y-m-d', $filters['end_date'])->endOfDay()->toDateTimeString();
        $userId = $filters['user_id'] ?? null;
        $areaManagerId = $filters['area_manager_id'] ?? null;
        $jobOrderType = $filters['job_order_type'] ?? null;
        $search = $filters['search'] ?? null;

        $baseQuery = JobOrderDetail::query()
            ->join('job_orders', 'job_order_details.job_order_id', '=', 'job_orders.id')
            ->join('customers', 'job_orders.customer_id', '=', 'customers.id')
            ->join('users', 'customers.user_id', '=', 'users.id')
            ->whereBetween('job_orders.date', [$startDate, $endDate])
            ->when($search, function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('job_order_details.part_brand', 'like', "%{$search}%")
                        ->orWhere('job_order_details.part_number', 'like', "%{$search}%")
                        ->orWhere('job_order_details.quantity', 'like', "%{$search}%")
                        ->orWhere('job_order_details.type', 'like', "%{$search}%")
                        ->orWhere('job_order_details.category', 'like', "%{$search}%")
                        ->orWhere('customers.name', 'like', "%{$search}%")
                        ->orWhere('users.name', 'like', "%{$search}%")
                        ->orWhere('users.code', 'like', "%{$search}%")
                        ->orWhereHas('jobOrder.mechanics', function ($mechQuery) use ($search) {
                            $mechQuery->where('mechanics.name', 'like', "%{$search}%");
                        });
                });
            })
            ->when($userId, function ($q) use ($userId) {
                $q->where('users.id', $userId);
            })
            ->when($areaManagerId, function ($q) use ($areaManagerId) {
                $q->whereHas('jobOrder.customer.user.areaManagers', function ($amQuery) use ($areaManagerId) {
                    $amQuery->where('area_managers.id', $areaManagerId);
                });
            })
            ->when($jobOrderType, function ($q) use ($jobOrderType) {
                $q->where('job_orders.job_order_type', $jobOrderType);
            });

        $totalRecords = (clone $baseQuery)->count('job_order_details.id');

        $relativePath = "exports/{$user->id}/date-{$filters['start_date']}, {$filters['end_date']}-reports-{$exportJob->uuid}.xlsx";
        /** @var FilesystemAdapter $disk */
        $disk = Storage::disk('local');
        $disk->makeDirectory("exports/{$user->id}");
        $fullPath = $disk->path($relativePath);

        $borderColor = Color::rgb(209, 213, 219);
        $border = new Border(
            new BorderPart(BorderName::TOP, $borderColor, BorderWidth::THIN, BorderStyle::SOLID),
            new BorderPart(BorderName::RIGHT, $borderColor, BorderWidth::THIN, BorderStyle::SOLID),
            new BorderPart(BorderName::BOTTOM, $borderColor, BorderWidth::THIN, BorderStyle::SOLID),
            new BorderPart(BorderName::LEFT, $borderColor, BorderWidth::THIN, BorderStyle::SOLID)
        );

        $headerStyle = (new Style)
            ->withFontBold(true)
            ->withFontColor(Color::WHITE)
            ->withBackgroundColor(Color::rgb(23, 162, 184))
            ->withCellAlignment(CellAlignment::CENTER)
            ->withCellVerticalAlignment(CellVerticalAlignment::CENTER)
            ->withBorder($border);

        $grayBg = Color::rgb(242, 242, 242);
        $whiteBg = Color::WHITE;
        $cancelledBg = Color::rgb(253, 236, 234);
        $yellowBg = Color::rgb(255, 193, 7);

        $buildRowStyles = function (string $bgColor) use ($border): array {
            $leftText = (new Style)
                ->withBackgroundColor($bgColor)
                ->withCellAlignment(CellAlignment::LEFT)
                ->withCellVerticalAlignment(CellVerticalAlignment::CENTER)
                ->withBorder($border);

            $centerText = (new Style)
                ->withBackgroundColor($bgColor)
                ->withCellAlignment(CellAlignment::CENTER)
                ->withCellVerticalAlignment(CellVerticalAlignment::CENTER)
                ->withBorder($border);

            $currency = (new Style)
                ->withBackgroundColor($bgColor)
                ->withCellAlignment(CellAlignment::CENTER)
                ->withCellVerticalAlignment(CellVerticalAlignment::CENTER)
                ->withFormat('"₱"#,##0.00')
                ->withBorder($border);

            return ['left' => $leftText, 'center' => $centerText, 'currency' => $currency];
        };

        $grayStyles = $buildRowStyles($grayBg);
        $whiteStyles = $buildRowStyles($whiteBg);
        $cancelledStyles = $buildRowStyles($cancelledBg);

        $totalLeftStyle = (new Style)
            ->withFontBold(true)
            ->withFontColor(Color::BLACK)
            ->withBackgroundColor($yellowBg)
            ->withCellAlignment(CellAlignment::LEFT)
            ->withCellVerticalAlignment(CellVerticalAlignment::CENTER)
            ->withBorder($border);

        $totalCenterStyle = (new Style)
            ->withFontBold(true)
            ->withFontColor(Color::BLACK)
            ->withBackgroundColor($yellowBg)
            ->withCellAlignment(CellAlignment::CENTER)
            ->withCellVerticalAlignment(CellVerticalAlignment::CENTER)
            ->withBorder($border);

        $totalCurrencyStyle = (new Style)
            ->withFontBold(true)
            ->withFontColor(Color::BLACK)
            ->withBackgroundColor($yellowBg)
            ->withCellAlignment(CellAlignment::CENTER)
            ->withCellVerticalAlignment(CellVerticalAlignment::CENTER)
            ->withFormat('"₱"#,##0.00')
            ->withBorder($border);

        $options = new Options(
            DEFAULT_COLUMN_WIDTH: 18.0,
            DEFAULT_ROW_HEIGHT: 20.0
        );

        $writer = new Writer($options);
        $writer->openToFile($fullPath);

        $sheet = $writer->getCurrentSheet();
        $sheet->setName('Job Order Reports');
        $sheet->setSheetView(
            (new SheetView)
                ->withFreezeRow(2)
                ->withFreezeColumn('C')
        );

        $headers = [
            'Date',
            'JO Number',
            'Branch Name',
            'Customer Name',
            'Contact Number',
            'Address',
            'Model',
            'Engine/Frame No.',
            'Dealer Name',
            'Next Service Date',
            'Mileage',
            'Job Requests',
            'Coupon Brand',
            'Job Amount',
            'Part Used',
            'Quantity',
            'Part Brand',
            'Part Number',
            'Part Used Amount',
            'General Remarks',
            'JO Category',
            'JO Status',
            'Reason for Cancellation',
        ];

        $maxColLengths = array_map(fn (string $h) => mb_strlen($h), $headers);

        $headerCells = array_map(fn ($text) => Cell::fromValue($text, $headerStyle), $headers);
        $writer->addRow(new Row($headerCells, 26.0));

        $totalJobAmount = 0.0;
        $totalPartUsedAmount = 0.0;
        $processedRecords = 0;
        $activeJoNumber = null;
        $useGrayGroup = true;
        $groupBuffer = [];

        $flushGroup = function (array $rows) use (
            $writer,
            &$useGrayGroup,
            $grayStyles,
            $whiteStyles,
            $cancelledStyles,
            &$totalJobAmount,
            &$totalPartUsedAmount,
            &$maxColLengths
        ): void {
            if (empty($rows)) {
                return;
            }

            $isGroupCancelled = false;
            $groupCancellationReason = '';

            foreach ($rows as $r) {
                $statusVal = strtolower(trim((string) ($r['JO Status'] ?? '')));
                if ($statusVal === 'cancelled') {
                    $isGroupCancelled = true;
                }
                $reasonVal = trim((string) ($r['Reason for Cancellation'] ?? ''));
                if ($groupCancellationReason === '' && $reasonVal !== '') {
                    $groupCancellationReason = $reasonVal;
                }
            }

            $rowStyleSet = $isGroupCancelled
                ? $cancelledStyles
                : ($useGrayGroup ? $grayStyles : $whiteStyles);

            foreach ($rows as $r) {
                $nextServiceDate = '';
                if (! empty($r['Next Service Date'])) {
                    try {
                        $nextServiceDate = Carbon::parse($r['Next Service Date'])->format('m-d-Y');
                    } catch (Throwable) {
                        $nextServiceDate = (string) $r['Next Service Date'];
                    }
                }

                $jobAmountRaw = $r['Job Amount'] ?? '';
                $partUsedAmountRaw = $r['Part Used Amount '] ?? ($r['Part Used Amount'] ?? '');
                $quantityRaw = $r['Quantity'] ?? null;

                $jobAmountVal = ($jobAmountRaw !== '' && is_numeric($jobAmountRaw)) ? (float) $jobAmountRaw : '';
                $unitPartAmountVal = ($partUsedAmountRaw !== '' && is_numeric($partUsedAmountRaw)) ? (float) $partUsedAmountRaw : 0.0;
                $quantityVal = ($quantityRaw !== null && $quantityRaw !== '' && is_numeric($quantityRaw)) ? (float) $quantityRaw : 0.0;

                if ($partUsedAmountRaw !== '' && is_numeric($partUsedAmountRaw)) {
                    $partUsedAmountVal = $quantityVal > 0
                        ? round($unitPartAmountVal * $quantityVal, 2)
                        : $unitPartAmountVal;
                } else {
                    $partUsedAmountVal = '';
                }

                if (! $isGroupCancelled) {
                    if ($jobAmountVal !== '') {
                        $totalJobAmount += $jobAmountVal;
                    }
                    if ($partUsedAmountVal !== '') {
                        $totalPartUsedAmount += $partUsedAmountVal;
                    }
                }

                $joStatusDisplay = $isGroupCancelled
                    ? 'Cancelled'
                    : trim((string) ($r['JO Status'] ?? ''));

                $cancellationDisplay = ($isGroupCancelled && $groupCancellationReason !== '')
                    ? $groupCancellationReason
                    : ($r['Reason for Cancellation'] ?? '');

                $values = [
                    $r['Date'] ?? '',
                    trim((string) ($r['JO Number'] ?? '')),
                    $r['Branch Name'] ?? '',
                    $r['Customer Name'] ?? '',
                    $r['Contact Number'] ?? '',
                    $r['Address'] ?? '',
                    $r['Model'] ?? '',
                    $r['Engine/Frame No.'] ?? '',
                    $r['Dealer Name'] ?? '',
                    $nextServiceDate,
                    $r['Mileage'] ?? '',
                    $r['Job Requests'] ?? '',
                    $r['Coupon Brand'] ?? '',
                    $jobAmountVal,
                    $r['Part Used'] ?? '',
                    $r['Quantity'] ?? '',
                    $r['Part Brand'] ?? '',
                    $r['Part Number'] ?? '',
                    $partUsedAmountVal,
                    $r['General Remarks '] ?? '',
                    $r['JO Category'] ?? '',
                    $joStatusDisplay,
                    $cancellationDisplay,
                ];

                $cells = [];
                foreach ($values as $colIdx => $val) {
                    if (($colIdx === 13 || $colIdx === 18) && is_float($val)) {
                        $displayLen = mb_strlen('₱'.number_format($val, 2, '.', ','));
                    } else {
                        $displayLen = mb_strlen(trim((string) $val));
                    }

                    if ($displayLen > $maxColLengths[$colIdx]) {
                        $maxColLengths[$colIdx] = $displayLen;
                    }

                    $style = match (true) {
                        $colIdx === 0 => $rowStyleSet['left'],
                        ($colIdx === 13 || $colIdx === 18) && $val !== '' => $rowStyleSet['currency'],
                        default => $rowStyleSet['center'],
                    };
                    $cells[] = is_string($val) && $val !== ''
                        ? new StringCell($val, $style)
                        : Cell::fromValue($val, $style);
                }

                $writer->addRow(new Row($cells, 20.0));
            }
        };

        $query = (clone $baseQuery)
            ->select([
                'job_order_details.id',
                'job_order_details.job_order_id',
                'job_order_details.type',
                'job_order_details.amount',
                'job_order_details.quantity',
                'job_order_details.category',
                'job_order_details.part_brand',
                'job_order_details.part_number',
            ])
            ->with([
                'jobOrder:id,job_order_number,customer_id,job_order_type,general_remarks,category,status,date,reason_for_cancellation,dealers_name,model,engine_number,next_schedule_date,mileage',
                'jobOrder.customer:id,user_id,name,address,contact_number',
                'jobOrder.customer.user:id,name,code',
                'jobOrder.mechanics:id,name,user_id',
                'jobOrder.mechanics.user:id,name',
            ])
            ->orderBy('job_orders.date', 'desc')
            ->orderBy('job_orders.id', 'desc')
            ->orderBy('job_order_details.type', 'asc')
            ->orderBy('job_order_details.id', 'asc');

        foreach ($query->lazy(1000) as $detail) {
            $row = (new ExportReportResource($detail))->resolve();
            $joNumber = trim((string) ($row['JO Number'] ?? ''));

            if ($joNumber !== '') {
                if ($activeJoNumber === null) {
                    $activeJoNumber = $joNumber;
                    $useGrayGroup = true;
                } elseif ($joNumber !== $activeJoNumber) {
                    $flushGroup($groupBuffer);
                    $groupBuffer = [];
                    $activeJoNumber = $joNumber;
                    $useGrayGroup = ! $useGrayGroup;
                }
            }

            $groupBuffer[] = $row;
            $processedRecords++;

            if ($processedRecords % 1000 === 0 && $totalRecords > 0) {
                $progress = min(95, (int) round(($processedRecords / $totalRecords) * 90) + 5);
                $exportJob->update(['progress' => $progress]);
            }
        }

        if (! empty($groupBuffer)) {
            $flushGroup($groupBuffer);
        }

        if ($processedRecords > 0) {
            $totalValues = [
                'Total:',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                $totalJobAmount,
                '',
                '',
                '',
                '',
                $totalPartUsedAmount,
                '',
                '',
                '',
                '',
            ];

            $totalCells = [];
            foreach ($totalValues as $colIdx => $val) {
                if (($colIdx === 13 || $colIdx === 18) && is_float($val)) {
                    $displayLen = mb_strlen('₱'.number_format($val, 2, '.', ','));
                } else {
                    $displayLen = mb_strlen(trim((string) $val));
                }

                if ($displayLen > $maxColLengths[$colIdx]) {
                    $maxColLengths[$colIdx] = $displayLen;
                }

                if ($colIdx === 0) {
                    $totalCells[] = Cell::fromValue($val, $totalLeftStyle);
                } elseif ($colIdx === 13 || $colIdx === 18) {
                    $totalCells[] = Cell::fromValue($val, $totalCurrencyStyle);
                } else {
                    $totalCells[] = Cell::fromValue($val, $totalCenterStyle);
                }
            }

            $writer->addRow(new Row($totalCells, 22.0));
        }

        foreach ($maxColLengths as $colIdx => $maxLen) {
            $clampedWidth = (float) min(max($maxLen + 2, 10), 25);
            $sheet->setColumnWidth($clampedWidth, $colIdx + 1);
        }

        $writer->close();

        if ($processedRecords > 0) {
            ActivityLog::create([
                'log_name' => 'JobOrder',
                'description' => "Exported {$processedRecords} job order details in reports.",
                'causer_type' => get_class($user),
                'causer_id' => $user->id,
            ]);
        }

        $exportJob->update([
            'status' => 'completed',
            'progress' => 100,
            'file_path' => $relativePath,
        ]);

        $user->notify(new ExportReportCompletedNotification($exportJob->fresh()));
    }

    public function failed(?Throwable $exception): void
    {
        $exportJob = ExportJob::find($this->exportJobId);

        if ($exportJob) {
            $exportJob->update([
                'status' => 'failed',
                'error_message' => 'Export processing failed.',
            ]);

            $user = User::find($exportJob->user_id);
            if ($user) {
                $user->notify(new ExportReportCompletedNotification($exportJob->fresh()));
            }
        }
    }
}

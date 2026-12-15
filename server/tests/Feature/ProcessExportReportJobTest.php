<?php

namespace Tests\Feature;

use App\Jobs\ProcessExportReportJob;
use App\Models\ExportJob;
use App\Models\User;
use App\Notifications\ExportReportCompletedNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use OpenSpout\Reader\XLSX\Reader;
use Tests\TestCase;

class ProcessExportReportJobTest extends TestCase
{
    use RefreshDatabase;

    public function test_retry_exports_report_rows_to_a_readable_workbook(): void
    {
        $disk = Storage::fake('local');
        Notification::fake();

        $branchId = DB::table('branches')->insertGetId([
            'branch_name' => 'Test Branch',
            'branch_code' => 'TB',
        ]);
        $user = User::factory()->create(['branch_id' => $branchId, 'code' => 'TB']);
        $customerId = DB::table('customers')->insertGetId([
            'user_id' => $user->id,
            'name' => 'Test Customer',
            'contact_number' => '09123456789',
        ]);
        $orderId = DB::table('job_orders')->insertGetId([
            'customer_id' => $customerId,
            'job_order_type' => 'motors',
            'job_order_number' => 'JO-001',
            'date' => '2026-12-15 23:59:59',
            'branch_manager' => '',
            'general_remarks' => '',
            'estimated_repair_time' => '',
            'repair_end' => '00:00:00',
            'repair_start' => '00:00:00',
            'service_advisor' => '',
            'fuel_level' => '',
            'model' => '',
            'dealers_name' => '',
            'mileage' => '',
            'engine_number' => '',
        ]);
        DB::table('job_order_details')->insert([
            'job_order_id' => $orderId,
            'category' => 'Oil change',
            'amount' => 250,
            'type' => 'job_request',
            'part_brand' => '',
            'part_number' => '',
        ]);
        $export = ExportJob::create([
            'user_id' => $user->id,
            'uuid' => (string) Str::uuid(),
            'status' => 'failed',
            'error_message' => 'Export processing failed.',
            'filters' => ['start_date' => '2026-11-01', 'end_date' => '2026-12-15'],
        ]);

        ProcessExportReportJob::dispatchSync($export->id);

        $export->refresh();
        $this->assertSame('completed', $export->status);
        $this->assertSame(100, $export->progress);
        $this->assertNull($export->error_message);
        $disk->assertExists($export->file_path);
        Notification::assertSentTo($user, ExportReportCompletedNotification::class);

        $reader = new Reader;
        $reader->open($disk->path($export->file_path));
        $rows = [];
        try {
            foreach ($reader->getSheetIterator() as $sheet) {
                foreach ($sheet->getRowIterator() as $row) {
                    $rows[] = $row->toArray();
                }
            }
        } finally {
            $reader->close();
        }

        $this->assertCount(3, $rows);
        $this->assertSame('JO Number', $rows[0][1]);
        $this->assertSame('JO-001', $rows[1][1]);
        $this->assertSame('Oil change', $rows[1][11]);
        $this->assertSame('Total:', $rows[2][0]);
        $this->assertEquals(250, $rows[2][13]);
    }
}

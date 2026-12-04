<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Facility;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function index(): Response
    {
        Reservation::syncExpiredStatuses();

        $totalUsers = User::where('role', 'user')->count();
        $approvedUsers = User::where('role', 'user')->where('status', 'approved')->count();
        $pendingUsers = User::where('role', 'user')->where('status', 'pending')->count();
        $rejectedUsers = User::where('role', 'user')->where('status', 'rejected')->count();

        $totalFacilities = Facility::count();
        $activeFacilities = Facility::where('active', true)->count();
        
        $totalReservations = Reservation::count();
        $approvedReservations = Reservation::where('status', 'approved')->count();
        $completedReservations = Reservation::where('status', 'completed')->count();
        $pendingReservations = Reservation::where('status', 'pending')->count();
        $rejectedReservations = Reservation::where('status', 'rejected')->count();
        $cancelledReservations = Reservation::where('status', 'cancelled')->count();
        $noShowReservations = Reservation::where('status', 'no_show')->count();

        $reservationsList = Reservation::with(['user', 'facility'])
            ->latest()
            ->get();

        $usersList = User::where('role', 'user')->latest()->get();
        $facilitiesList = Facility::withCount('reservations')->get();
        $schedulesList = Schedule::with('facility')->latest()->get();

        return Inertia::render('Admin/Reports', [
            'stats' => [
                'totalUsers' => $totalUsers,
                'approvedUsers' => $approvedUsers,
                'pendingUsers' => $pendingUsers,
                'rejectedUsers' => $rejectedUsers,
                'totalFacilities' => $totalFacilities,
                'activeFacilities' => $activeFacilities,
                'totalReservations' => $totalReservations,
                'approvedReservations' => $approvedReservations,
                'completedReservations' => $completedReservations,
                'pendingReservations' => $pendingReservations,
                'rejectedReservations' => $rejectedReservations,
                'cancelledReservations' => $cancelledReservations,
                'noShowReservations' => $noShowReservations,
            ],
            'reservationsList' => $reservationsList,
            'usersList' => $usersList,
            'facilitiesList' => $facilitiesList,
            'schedulesList' => $schedulesList,
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        $type = $request->query('type', 'reservations');
        $fileName = "playza_{$type}_report_" . date('Y-m-d_H-i') . ".csv";

        $headers = [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => "attachment; filename=\"$fileName\"",
            'Pragma' => 'no-cache',
            'Cache-Control' => 'must-revalidate, post-check=0, pre-check=0',
            'Expires' => '0',
        ];

        return response()->stream(function () use ($type) {
            $handle = fopen('php://output', 'w');

            if ($type === 'users') {
                fputcsv($handle, ['ID', 'Name', 'Email', 'Role', 'Status', 'Created At']);
                User::chunk(200, function ($users) use ($handle) {
                    foreach ($users as $user) {
                        fputcsv($handle, [
                            $user->id,
                            $user->name,
                            $user->email,
                            $user->role,
                            $user->status,
                            $user->created_at ? $user->created_at->toDateTimeString() : '',
                        ]);
                    }
                });
            } elseif ($type === 'facilities') {
                fputcsv($handle, ['ID', 'Name', 'Type', 'Category', 'Active', 'Total Bookings']);
                Facility::withCount('reservations')->chunk(200, function ($facilities) use ($handle) {
                    foreach ($facilities as $facility) {
                        fputcsv($handle, [
                            $facility->id,
                            $facility->name,
                            $facility->type,
                            $facility->category,
                            $facility->active ? 'Yes' : 'No',
                            $facility->reservations_count,
                        ]);
                    }
                });
            } elseif ($type === 'schedules') {
                fputcsv($handle, ['ID', 'Facility', 'Date', 'Start Time', 'End Time', 'Status']);
                Schedule::with('facility')->chunk(200, function ($schedules) use ($handle) {
                    foreach ($schedules as $schedule) {
                        fputcsv($handle, [
                            $schedule->id,
                            $schedule->facility ? $schedule->facility->name : 'N/A',
                            $schedule->date,
                            $schedule->start_time,
                            $schedule->end_time,
                            $schedule->status,
                        ]);
                    }
                });
            } else {
                fputcsv($handle, ['ID', 'User', 'User Email', 'Facility', 'Date Range', 'Time Slot', 'Duration (Hrs)', 'Event Type', 'Status']);
                Reservation::with(['user', 'facility'])->chunk(200, function ($reservations) use ($handle) {
                    foreach ($reservations as $res) {
                        $dateSpan = $res->end_date && $res->end_date !== $res->reservation_date
                            ? "{$res->reservation_date} to {$res->end_date}"
                            : $res->reservation_date;

                        fputcsv($handle, [
                            $res->id,
                            $res->user ? $res->user->name : 'N/A',
                            $res->user ? $res->user->email : 'N/A',
                            $res->facility ? $res->facility->name : 'N/A',
                            $dateSpan,
                            "{$res->start_time} - {$res->end_time}",
                            $res->duration_hours,
                            $res->event_type ?: ($res->custom_event_name ?: 'N/A'),
                            $res->status,
                        ]);
                    }
                });
            }

            fclose($handle);
        }, 200, $headers);
    }

    public function exportPdf(Request $request)
    {
        $rawType = strtolower($request->query('type', 'reservations'));
        $type = ucfirst($rawType);
        $dateStr = date('M j, Y g:i A');

        $formatDate = static function (?string $value): string {
            if (!$value) {
                return 'N/A';
            }
            $ts = strtotime($value);
            return $ts ? date('M j, Y', $ts) : $value;
        };

        $formatTime = static function (?string $value): string {
            if (!$value) {
                return '';
            }
            $ts = strtotime($value);
            return $ts ? date('g:i A', $ts) : $value;
        };

        $reservations = Reservation::with(['user', 'facility'])->latest()->get();
        $users = User::where('role', 'user')->latest()->get();
        $facilities = Facility::withCount('reservations')->get();
        $schedules = Schedule::with('facility')->latest()->get();

        $html = "
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset='utf-8'>
            <title>PlayZa System Report - {$type}</title>
            <style>
                body { font-family: 'DejaVu Sans', Arial, sans-serif; font-size: 11px; color: #0b1c30; margin: 24px; }
                .header { text-align: center; border-bottom: 2px solid #0b1c30; padding-bottom: 14px; margin-bottom: 18px; }
                .title { font-size: 20px; font-weight: bold; color: #0b1c30; margin: 0; }
                .subtitle { font-size: 12px; color: #0077CC; font-weight: bold; margin-top: 4px; }
                .meta { font-size: 10px; color: #64748b; margin-top: 4px; }
                table { width: 100%; border-collapse: collapse; margin-top: 12px; }
                th { background: #0b1c30; color: #ffffff; text-align: left; padding: 7px 9px; font-size: 10px; text-transform: uppercase; }
                td { padding: 7px 9px; border-bottom: 1px solid #e2e8f0; font-size: 10px; }
                tr:nth-child(even) { background: #f8fafc; }
                .badge { padding: 2px 7px; border-radius: 10px; font-size: 9px; font-weight: bold; display: inline-block; text-transform: capitalize; }
                .badge-approved { background: #dcfce7; color: #166534; }
                .badge-pending { background: #fef3c7; color: #92400e; }
                .badge-cancelled { background: #ffe4e6; color: #9f1239; }
                .footer { margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 10px; text-align: center; font-size: 9px; color: #94a3b8; }
            </style>
        </head>
        <body>
            <div class='header'>
                <div class='title'>PlayZa Sports System Report</div>
                <div class='subtitle'>Official Report: {$type} Activity Metrics</div>
                <div class='meta'>Generated on {$dateStr} &bull; Getafe Municipal Sports Network</div>
            </div>

            <table>
                <thead>";

        if ($rawType === 'users') {
            $html .= "<tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined Date</th></tr></thead><tbody>";
            foreach ($users as $u) {
                $name = e($u->name);
                $email = e($u->email);
                $joined = $u->created_at ? $u->created_at->format('M j, Y') : 'N/A';
                $html .= "<tr><td>{$u->id}</td><td><b>{$name}</b></td><td>{$email}</td><td>{$u->role}</td><td><span class='badge badge-approved'>{$u->status}</span></td><td>{$joined}</td></tr>";
            }
        } elseif ($rawType === 'facilities') {
            $html .= "<tr><th>ID</th><th>Facility Name</th><th>Type</th><th>Category</th><th>Status</th><th>Total Bookings</th></tr></thead><tbody>";
            foreach ($facilities as $f) {
                $name = e($f->name);
                $activeStr = $f->active ? 'Active' : 'Disabled';
                $html .= "<tr><td>{$f->id}</td><td><b>{$name}</b></td><td>{$f->type}</td><td>{$f->category}</td><td><span class='badge badge-approved'>{$activeStr}</span></td><td>{$f->reservations_count}</td></tr>";
            }
        } elseif ($rawType === 'schedules') {
            $html .= "<tr><th>ID</th><th>Facility</th><th>Date</th><th>Time Slot</th><th>Status</th></tr></thead><tbody>";
            foreach ($schedules as $s) {
                $facName = e($s->facility ? $s->facility->name : 'N/A');
                $dateFormatted = $formatDate($s->date);
                $timeFormatted = $formatTime($s->start_time) . ' - ' . $formatTime($s->end_time);
                $html .= "<tr><td>{$s->id}</td><td><b>{$facName}</b></td><td>{$dateFormatted}</td><td>{$timeFormatted}</td><td>{$s->status}</td></tr>";
            }
        } else {
            $html .= "<tr><th>ID</th><th>Facility</th><th>User</th><th>Date &amp; Time</th><th>Event Type</th><th>Status</th></tr></thead><tbody>";
            foreach ($reservations as $r) {
                $facName = e($r->facility ? $r->facility->name : 'N/A');
                $userName = e($r->user ? $r->user->name : 'N/A');
                $eventType = e($r->event_type ?: ($r->custom_event_name ?: 'Casual Play'));
                $dateFormatted = $formatDate($r->reservation_date);
                if ($r->end_date && $r->end_date !== $r->reservation_date) {
                    $dateFormatted .= ' - ' . $formatDate($r->end_date);
                }
                $timeFormatted = $formatTime($r->start_time) . ' - ' . $formatTime($r->end_time);
                $html .= "<tr><td>{$r->id}</td><td><b>{$facName}</b></td><td>{$userName}</td><td>{$dateFormatted} ({$timeFormatted})</td><td>{$eventType}</td><td><span class='badge badge-approved'>{$r->status}</span></td></tr>";
            }
        }

        $html .= "
                </tbody>
            </table>
            <div class='footer'>PlayZa Getafe Sports Facility Management System &bull; Official PDF Export</div>
        </body>
        </html>";

        $options = new \Dompdf\Options();
        $options->set('isRemoteEnabled', true);
        $dompdf = new \Dompdf\Dompdf($options);
        $dompdf->loadHtml($html);
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();

        $fileName = "playza_{$rawType}_report_" . date('Y-m-d_H-i') . '.pdf';

        return response($dompdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"{$fileName}\"",
        ]);
    }
}

<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Facility;
use App\Models\Notification;
use App\Models\Schedule;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ScheduleController extends Controller
{
    public function index(): Response
    {
        $facilities = Facility::where('active', true)->get();
        $schedules = Schedule::with('facility')->latest()->get();
        $reservations = Reservation::with(['user', 'facility'])->get();

        return Inertia::render('Admin/Schedules', [
            'facilities' => $facilities,
            'schedules' => $schedules,
            'reservations' => $reservations,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'facility_id' => 'required|exists:facilities,id',
            'date' => 'required|date',
            'start_time' => 'required|string',
            'end_time' => 'required|string',
            'status' => 'required|string|in:available,blocked,maintenance',
        ]);

        if (in_array($validated['status'], ['blocked', 'maintenance'])) {
            $conflictingReservation = Reservation::where('facility_id', $validated['facility_id'])
                ->whereIn('status', ['pending', 'approved'])
                ->where(function ($q) use ($validated) {
                    $q->whereDate('reservation_date', '<=', $validated['date'])
                      ->whereDate(\Illuminate\Support\Facades\DB::raw('COALESCE(end_date, reservation_date)'), '>=', $validated['date']);
                })
                ->where(function ($q) use ($validated) {
                    $q->where('start_time', '<', $validated['end_time'])
                      ->where('end_time', '>', $validated['start_time']);
                })
                ->exists();

            if ($conflictingReservation) {
                return back()->withErrors(['start_time' => 'Schedule block conflicts with an existing active user reservation for this facility.']);
            }
        }

        $schedule = Schedule::create($validated);
        $this->notifyScheduleAdjustment($schedule, 'scheduled');

        return back()->with('message', 'Schedule slot saved successfully.');
    }

    private function notifyScheduleAdjustment(Schedule $schedule, string $verb): void
    {
        if (!in_array($schedule->status, ['blocked', 'maintenance'], true)) {
            return;
        }

        $facilityName = Facility::where('id', $schedule->facility_id)->value('name') ?? 'Facility';
        $statusLabel = $schedule->status === 'maintenance' ? 'Under Maintenance' : 'Blocked';
        $dateStr = date('M j, Y', strtotime($schedule->date));
        $timeStr = date('g:i A', strtotime($schedule->start_time)) . ' - ' . date('g:i A', strtotime($schedule->end_time));

        $users = User::where('role', 'user')->where('status', 'approved')->get();
        foreach ($users as $user) {
            Notification::create([
                'user_id' => $user->id,
                'type' => 'info',
                'message' => "Schedule notice: {$facilityName} is {$statusLabel} on {$dateStr} ({$timeStr}).",
            ]);
        }
    }

    public function update(Request $request, Schedule $schedule): RedirectResponse
    {
        $validated = $request->validate([
            'facility_id' => 'required|exists:facilities,id',
            'date' => 'required|date',
            'start_time' => 'required|string',
            'end_time' => 'required|string',
            'status' => 'required|string|in:available,blocked,maintenance',
        ]);

        if (in_array($validated['status'], ['blocked', 'maintenance'])) {
            $conflictingReservation = Reservation::where('facility_id', $validated['facility_id'])
                ->whereIn('status', ['pending', 'approved'])
                ->where(function ($q) use ($validated) {
                    $q->whereDate('reservation_date', '<=', $validated['date'])
                      ->whereDate(\Illuminate\Support\Facades\DB::raw('COALESCE(end_date, reservation_date)'), '>=', $validated['date']);
                })
                ->where(function ($q) use ($validated) {
                    $q->where('start_time', '<', $validated['end_time'])
                      ->where('end_time', '>', $validated['start_time']);
                })
                ->exists();

            if ($conflictingReservation) {
                return back()->withErrors(['start_time' => 'Schedule update conflicts with an existing active user reservation.']);
            }
        }

        $schedule->update($validated);
        $this->notifyScheduleAdjustment($schedule, 'updated');

        return back()->with('message', 'Schedule slot updated successfully.');
    }

    public function destroy(Schedule $schedule): RedirectResponse
    {
        $schedule->delete();
        return back()->with('message', 'Schedule slot removed.');
    }
}

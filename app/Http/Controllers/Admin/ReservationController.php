<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Reservation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ReservationController extends Controller
{
    public function index(): Response
    {
        Reservation::syncExpiredStatuses();

        $reservations = Reservation::with(['user', 'facility'])
            ->leftJoin('facilities', 'reservations.facility_id', '=', 'facilities.id')
            ->select('reservations.*')
            ->orderBy('facilities.name', 'asc')
            ->orderBy('reservations.reservation_date', 'desc')
            ->orderBy('reservations.start_time', 'desc')
            ->orderBy('reservations.created_at', 'desc')
            ->get();
        $facilities = \App\Models\Facility::where('active', true)->get();
        $schedules = \App\Models\Schedule::where('status', '!=', 'available')->get();

        return Inertia::render('Admin/Reservations', [
            'reservations' => $reservations,
            'facilities' => $facilities,
            'schedules' => $schedules,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'facility_id' => 'required|exists:facilities,id',
            'reservation_date' => 'required|date',
            'end_date' => 'nullable|date|after_or_equal:reservation_date',
            'start_time' => 'required|string',
            'end_time' => 'required|string',
            'duration_hours' => 'required|integer|min:1',
            'event_type' => 'nullable|string',
            'custom_event_name' => 'nullable|string',
            'organization_or_school' => 'nullable|string|max:255',
            'contact_person' => 'nullable|string|max:255',
            'contact_number' => 'nullable|string|max:50',
        ]);

        $facility = \App\Models\Facility::findOrFail($validated['facility_id']);
        if ($facility->opening_time && $validated['start_time'] < $facility->opening_time) {
            return back()->withErrors(['start_time' => "Start time cannot be earlier than facility opening time ({$facility->opening_time})."]);
        }
        if ($facility->closing_time && $validated['end_time'] > $facility->closing_time && $validated['end_time'] !== '00:00') {
            return back()->withErrors(['end_time' => "End time cannot be later than facility closing time ({$facility->closing_time})."]);
        }

        $reservation = Reservation::create([
            'user_id' => auth()->id(),
            'facility_id' => $validated['facility_id'],
            'reservation_date' => $validated['reservation_date'],
            'end_date' => $validated['end_date'] ?: $validated['reservation_date'],
            'start_time' => $validated['start_time'],
            'end_time' => $validated['end_time'],
            'duration_hours' => $validated['duration_hours'],
            'event_type' => $validated['event_type'] ?? 'Tournament',
            'custom_event_name' => $validated['custom_event_name'] ?? null,
            'organization_or_school' => $validated['organization_or_school'] ?? null,
            'contact_person' => $validated['contact_person'] ?? null,
            'contact_number' => $validated['contact_number'] ?? null,
            'status' => 'approved',
        ]);

        return back()->with('message', 'Tournament / Event reservation created successfully.');
    }

    private function notifyUser(Reservation $reservation, string $type, string $verb): void
    {
        if (!$reservation->user_id) {
            return;
        }

        $reservation->loadMissing('facility');
        $facilityName = $reservation->facility?->name ?? 'Facility';
        $dateStr = date('M j, Y', strtotime($reservation->reservation_date));
        if ($reservation->end_date && $reservation->end_date !== $reservation->reservation_date) {
            $dateStr .= ' - ' . date('M j, Y', strtotime($reservation->end_date));
        }
        $timeStr = date('g:i A', strtotime($reservation->start_time)) . ' - ' . date('g:i A', strtotime($reservation->end_time));

        Notification::create([
            'user_id' => $reservation->user_id,
            'reservation_id' => $reservation->id,
            'type' => $type,
            'message' => "Your reservation for {$facilityName} on {$dateStr} ({$timeStr}) {$verb}",
            'is_read' => false,
        ]);
    }

    public function approve(Reservation $reservation): RedirectResponse
    {
        $reservation->update(['status' => 'approved']);
        $this->notifyUser($reservation, 'approval', 'has been APPROVED.');

        return back()->with('message', 'Reservation approved.');
    }

    public function reject(Reservation $reservation): RedirectResponse
    {
        $reservation->update(['status' => 'rejected']);
        $this->notifyUser($reservation, 'rejection', 'has been REJECTED.');

        return back()->with('message', 'Reservation rejected.');
    }

    public function cancel(Reservation $reservation): RedirectResponse
    {
        $reservation->update(['status' => 'cancelled']);
        $this->notifyUser($reservation, 'cancellation', 'has been CANCELLED by Admin.');

        return back()->with('message', 'Reservation cancelled.');
    }

    public function complete(Reservation $reservation): RedirectResponse
    {
        $reservation->update(['status' => 'completed']);
        $this->notifyUser($reservation, 'completed', 'has been marked as COMPLETED.');

        return back()->with('message', 'Reservation marked as completed.');
    }

    public function markNoShow(Reservation $reservation): RedirectResponse
    {
        $reservation->update(['status' => 'no_show']);
        $this->notifyUser($reservation, 'no_show', 'was flagged as NO SHOW by Admin.');

        $reservation->loadMissing('user');
        $wasBanned = $reservation->user?->evaluateBookingAbuse('no_show') ?? false;

        return back()->with(
            'message',
            $wasBanned
                ? 'Reservation flagged as No Show. User has been auto-banned for accumulating 3 No-Shows.'
                : 'Reservation flagged as No Show.'
        );
    }
}

<?php

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Reservation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class NotificationController extends Controller
{
    public function index(): Response
    {
        Reservation::dispatchUpcomingReminders(Auth::id());

        $notifications = Notification::where('user_id', Auth::id())
            ->latest()
            ->get();

        return Inertia::render('User/Notifications', [
            'notifications' => $notifications,
        ]);
    }

    public function poll(): JsonResponse
    {
        $userId = Auth::id();
        Reservation::syncExpiredStatuses();
        Reservation::dispatchUpcomingReminders($userId);

        $unreadCount = Notification::where('user_id', $userId)
            ->where('is_read', false)
            ->count();

        $activeReminders = Notification::where('user_id', $userId)
            ->whereIn('type', ['reminder_start', 'reminder_end'])
            ->where('is_read', false)
            ->where('created_at', '>=', now()->subMinutes(10))
            ->latest()
            ->get(['id', 'reservation_id', 'type', 'message', 'created_at']);

        return response()->json([
            'unreadCount' => $unreadCount,
            'activeReminders' => $activeReminders,
        ]);
    }

    public function markAsRead(Notification $notification): RedirectResponse
    {
        if ($notification->user_id !== Auth::id()) {
            abort(403);
        }

        $notification->update(['is_read' => true]);

        return back();
    }

    public function markAllAsRead(): RedirectResponse
    {
        Notification::where('user_id', Auth::id())->update(['is_read' => true]);
        return back();
    }
}

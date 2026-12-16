<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AppSetting;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    public function index(): Response
    {
        $users = User::latest()->get();
        return Inertia::render('Admin/Users', [
            'users' => $users,
            'banSettings' => AppSetting::getBanDuration(),
        ]);
    }

    public function approve(User $user): RedirectResponse
    {
        $user->update(['status' => 'approved']);

        Notification::create([
            'user_id' => $user->id,
            'type' => 'approval',
            'message' => 'Your account has been approved by Admin! You can now reserve sports facilities.',
        ]);

        return back()->with('message', "User {$user->name} approved successfully.");
    }

    public function reject(User $user): RedirectResponse
    {
        $user->update(['status' => 'rejected']);
        return back()->with('message', "User {$user->name} registration rejected.");
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255|unique:users,email,' . $user->id,
            'role' => 'required|in:admin,user',
            'status' => 'required|in:pending,approved,rejected',
        ]);

        $user->update($validated);

        return back()->with('message', "User {$user->name} updated successfully.");
    }

    public function destroy(User $user): RedirectResponse
    {
        $user->delete();
        return back()->with('message', "User deleted successfully.");
    }

    public function updateBanSettings(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'value' => 'required|integer|min:1|max:365',
            'unit' => 'required|in:day,week,month,year',
        ]);

        AppSetting::setValue('ban_duration_value', $validated['value']);
        AppSetting::setValue('ban_duration_unit', $validated['unit']);

        $label = AppSetting::formatDurationLabel((int) $validated['value'], $validated['unit']);

        return back()->with('message', "Auto-ban duration updated to {$label}.");
    }

    public function clearBan(User $user): RedirectResponse
    {
        $user->clearBookingBan();
        return back()->with('message', "Booking ban cleared for {$user->name}.");
    }

    public function ban(Request $request, User $user): RedirectResponse
    {
        if ($user->role === 'admin') {
            return back()->withErrors(['ban' => 'Admin accounts cannot be booking-banned.']);
        }

        $validated = $request->validate([
            'value' => 'nullable|integer|min:1|max:365',
            'unit' => 'nullable|in:day,week,month,year',
            'reason' => 'nullable|string|max:255',
        ]);

        $reason = trim((string) ($validated['reason'] ?? '')) ?: 'Restricted by Admin.';
        $user->applyBookingBan(
            $reason,
            isset($validated['value']) ? (int) $validated['value'] : null,
            $validated['unit'] ?? null
        );

        return back()->with('message', "{$user->name} has been restricted from booking.");
    }
}

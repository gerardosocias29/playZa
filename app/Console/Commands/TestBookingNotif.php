<?php

namespace App\Console\Commands;

use App\Models\Facility;
use App\Models\Notification;
use App\Models\Reservation;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Console\Command;

class TestBookingNotif extends Command
{
    protected $signature = 'test:booking-notif {user_id=2 : The user ID to test 5-minute reminders for}';

    protected $description = 'Create test reservations starting/ending within 5 minutes and trigger notifications for a user';

    public function handle(): int
    {
        $userId = (int) $this->argument('user_id');
        $user = User::find($userId);

        if (!$user) {
            $this->error("User #{$userId} not found.");
            return Command::FAILURE;
        }

        $facility = Facility::first();
        if (!$facility) {
            $this->error('No facility found in database.');
            return Command::FAILURE;
        }

        $now = Carbon::now('Asia/Manila');

        Notification::where('user_id', $user->id)
            ->whereIn('type', ['reminder_start', 'reminder_end'])
            ->delete();

        // Ends in 3 minutes ('5 Minutes Remaining')
        Reservation::create([
            'user_id' => $user->id,
            'facility_id' => $facility->id,
            'reservation_date' => $now->toDateString(),
            'end_date' => $now->toDateString(),
            'start_time' => $now->copy()->subHour()->format('H:i'),
            'end_time' => $now->copy()->addMinutes(3)->format('H:i'),
            'duration_hours' => 1,
            'status' => 'approved',
        ]);

        // Starts in 4 minutes ('Starting in 5 Minutes')
        Reservation::create([
            'user_id' => $user->id,
            'facility_id' => $facility->id,
            'reservation_date' => $now->toDateString(),
            'end_date' => $now->toDateString(),
            'start_time' => $now->copy()->addMinutes(4)->format('H:i'),
            'end_time' => $now->copy()->addHours(1)->addMinutes(4)->format('H:i'),
            'duration_hours' => 1,
            'status' => 'approved',
        ]);

        $sent = Reservation::dispatchUpcomingReminders($user->id);

        $this->info("Dispatched " . count($sent) . " reminder(s) for #{$user->id} ({$user->email}) at {$now->format('g:i A')}.");

        return Command::SUCCESS;
    }
}

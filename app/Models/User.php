<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'password', 'role', 'status', 'booking_banned_until', 'booking_ban_reason', 'booking_ban_reset_at'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'booking_banned_until' => 'datetime',
            'booking_ban_reset_at' => 'datetime',
        ];
    }

    public function reservations()
    {
        return $this->hasMany(Reservation::class);
    }

    public function notifications()
    {
        return $this->hasMany(Notification::class);
    }

    public function isBookingBanned(): bool
    {
        return $this->booking_banned_until !== null && $this->booking_banned_until->isFuture();
    }

    public function applyBookingBan(string $reason, ?int $value = null, ?string $unit = null): void
    {
        $duration = AppSetting::getBanDuration();
        $amount = max(1, $value ?? $duration['value']);
        $chosenUnit = in_array($unit, AppSetting::VALID_BAN_UNITS, true) ? $unit : $duration['unit'];
        $until = AppSetting::calculateBanUntil($amount, $chosenUnit);

        $this->update([
            'booking_banned_until' => $until,
            'booking_ban_reason' => $reason,
        ]);

        $untilFormatted = $until->timezone(config('app.timezone', 'Asia/Manila'))->format('M j, Y g:i A');
        $durationLabel = AppSetting::formatDurationLabel($amount, $chosenUnit);

        Notification::create([
            'user_id' => $this->id,
            'type' => 'cancellation',
            'message' => "Your booking privileges have been suspended for {$durationLabel} (until {$untilFormatted}). Reason: {$reason}",
        ]);

        $admins = static::where('role', 'admin')->get();
        foreach ($admins as $admin) {
            Notification::create([
                'user_id' => $admin->id,
                'type' => 'info',
                'message' => "{$this->name} was auto-restricted from booking until {$untilFormatted}. Reason: {$reason}",
            ]);
        }
    }

    public function clearBookingBan(): void
    {
        $this->update([
            'booking_banned_until' => null,
            'booking_ban_reason' => null,
            'booking_ban_reset_at' => now(),
        ]);

        Notification::create([
            'user_id' => $this->id,
            'type' => 'approval',
            'message' => 'Your booking ban has been cleared by Admin. You may now reserve facilities again.',
        ]);
    }

    public function evaluateBookingAbuse(string $trigger): bool
    {
        if ($this->role === 'admin' || $this->isBookingBanned()) {
            return false;
        }

        $resetAt = $this->booking_ban_reset_at;

        if ($trigger === 'booking') {
            $windowStart = now()->subMinutes(10);
            $since = $resetAt && $resetAt->greaterThan($windowStart) ? $resetAt : $windowStart;

            $recentBookings = $this->reservations()
                ->where('created_at', '>=', $since)
                ->count();

            if ($recentBookings >= 3) {
                $this->applyBookingBan('Rapid booking spam (4+ bookings submitted within 10 minutes).');
                return true;
            }
        }

        if ($trigger === 'cancellation') {
            $windowStart = now()->subHours(24);
            $since = $resetAt && $resetAt->greaterThan($windowStart) ? $resetAt : $windowStart;

            $recentCancellations = $this->reservations()
                ->where('status', 'cancelled')
                ->where('updated_at', '>=', $since)
                ->count();

            if ($recentCancellations >= 3) {
                $this->applyBookingBan('Repeated booking & cancellation spam (3+ cancellations within 24 hours).');
                return true;
            }
        }

        if ($trigger === 'no_show') {
            $query = $this->reservations()->where('status', 'no_show');
            if ($resetAt) {
                $query->where('updated_at', '>=', $resetAt);
            }

            if ($query->count() >= 3) {
                $this->applyBookingBan('Accumulated 3 No-Show reservations.');
                return true;
            }
        }

        return false;
    }
}

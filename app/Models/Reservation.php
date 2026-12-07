<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Reservation extends Model
{
    use HasFactory;

    /**
     * Automatically mark past approved bookings as completed and expired pending bookings as cancelled.
     */
    public static function syncExpiredStatuses(): array
    {
        $now = Carbon::now('Asia/Manila');
        $todayStr = $now->toDateString();
        $currentTimeStr = $now->format('H:i');

        $completedCount = static::where('status', 'approved')
            ->where(function ($query) use ($todayStr, $currentTimeStr) {
                $query->whereDate(DB::raw('COALESCE(end_date, reservation_date)'), '<', $todayStr)
                    ->orWhere(function ($q) use ($todayStr, $currentTimeStr) {
                        $q->whereDate(DB::raw('COALESCE(end_date, reservation_date)'), '=', $todayStr)
                            ->where('end_time', '<=', $currentTimeStr);
                    });
            })
            ->update(['status' => 'completed']);

        $expiredCount = static::where('status', 'pending')
            ->whereDate('reservation_date', '<', $todayStr)
            ->update(['status' => 'cancelled']);

        return [
            'completed' => $completedCount,
            'expired' => $expiredCount,
        ];
    }

    /**
     * Dispatch 5-minute start and end session reminders for today's approved bookings.
     * Safe to call repeatedly — deduplicated per reservation, type, and day.
     */
    public static function dispatchUpcomingReminders(?int $userId = null): array
    {
        $now = Carbon::now('Asia/Manila');
        $todayStr = $now->toDateString();

        $query = static::with(['facility'])
            ->where('status', 'approved')
            ->whereDate('reservation_date', '<=', $todayStr)
            ->whereDate(DB::raw('COALESCE(end_date, reservation_date)'), '>=', $todayStr);

        if ($userId !== null) {
            $query->where('user_id', $userId);
        }

        $reservations = $query->get();
        $created = [];

        foreach ($reservations as $res) {
            if (!$res->user_id || !$res->start_time || !$res->end_time) {
                continue;
            }

            $facilityName = $res->facility?->name ?? 'Facility';

            try {
                $startAt = Carbon::parse($todayStr . ' ' . $res->start_time, 'Asia/Manila');
                $endAt = Carbon::parse($todayStr . ' ' . $res->end_time, 'Asia/Manila');
                if ($endAt->lte($startAt)) {
                    $endAt->addDay();
                }
            } catch (\Throwable $e) {
                continue;
            }

            $startLabel = $startAt->format('g:i A');
            $endLabel = $endAt->format('g:i A');

            // 1. 5 minutes BEFORE session STARTS (for upcoming user)
            $secsToStart = $now->diffInSeconds($startAt, false);
            if ($secsToStart > 0 && $secsToStart <= 300) {
                $exists = Notification::where('user_id', $res->user_id)
                    ->where('reservation_id', $res->id)
                    ->where('type', 'reminder_start')
                    ->whereDate('created_at', $todayStr)
                    ->exists();

                if (!$exists) {
                    $minsLeft = max(1, (int) ceil($secsToStart / 60));
                    $created[] = Notification::create([
                        'user_id' => $res->user_id,
                        'reservation_id' => $res->id,
                        'type' => 'reminder_start',
                        'message' => "Heads up! Your session at {$facilityName} starts in {$minsLeft} minute" . ($minsLeft === 1 ? '' : 's') . " (at {$startLabel}). Please get ready!",
                        'is_read' => false,
                    ]);
                }
            }

            // 2. 5 minutes BEFORE session ENDS (for current active user)
            $secsToEnd = $now->diffInSeconds($endAt, false);
            if ($secsToEnd > 0 && $secsToEnd <= 300) {
                $exists = Notification::where('user_id', $res->user_id)
                    ->where('reservation_id', $res->id)
                    ->where('type', 'reminder_end')
                    ->whereDate('created_at', $todayStr)
                    ->exists();

                if (!$exists) {
                    $minsLeft = max(1, (int) ceil($secsToEnd / 60));
                    $created[] = Notification::create([
                        'user_id' => $res->user_id,
                        'reservation_id' => $res->id,
                        'type' => 'reminder_end',
                        'message' => "Time check! Your session at {$facilityName} ends in {$minsLeft} minute" . ($minsLeft === 1 ? '' : 's') . " (at {$endLabel}). Please wrap up so the next players can start on time.",
                        'is_read' => false,
                    ]);
                }
            }
        }

        return $created;
    }

    protected $fillable = [
        'user_id',
        'facility_id',
        'event_type',
        'custom_event_name',
        'reservation_date',
        'end_date',
        'start_time',
        'end_time',
        'duration_hours',
        'status',
        'organization_or_school',
        'contact_person',
        'contact_number',
    ];

    /** Last day of the booking; single-day rows fall back to the start date. */
    public function getLastDateAttribute(): string
    {
        return $this->end_date ?: $this->reservation_date;
    }

    public function isMultiDay(): bool
    {
        return $this->end_date && $this->end_date !== $this->reservation_date;
    }

    /** Human-readable date span for notifications: a single date, or "start to end". */
    public function getDateLabelAttribute(): string
    {
        return $this->isMultiDay()
            ? "{$this->reservation_date} to {$this->end_date}"
            : (string) $this->reservation_date;
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function facility()
    {
        return $this->belongsTo(Facility::class);
    }
}

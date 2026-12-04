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

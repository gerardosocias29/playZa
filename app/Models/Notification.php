<?php

namespace App\Models;

use App\Events\UserNotificationCreated;
use App\Services\WebPushService;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Log;

class Notification extends Model
{
    use HasFactory;

    protected static function booted(): void
    {
        static::created(function (Notification $notification) {
            if (config('broadcasting.default') === 'pusher' && config('broadcasting.connections.pusher.key')) {
                try {
                    broadcast(new UserNotificationCreated($notification));
                } catch (\Throwable $e) {
                    Log::warning('Pusher broadcast failed: ' . $e->getMessage());
                }
            }

            // Also send W3C Web Push (wakes Service Worker even when browser is closed)
            WebPushService::sendForNotification($notification);
        });
    }

    protected $fillable = [
        'user_id',
        'reservation_id',
        'type',
        'message',
        'is_read',
    ];

    protected $casts = [
        'is_read' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class);
    }
}

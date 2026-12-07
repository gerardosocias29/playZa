<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

class WebPushService
{
    public static function sendForNotification(Notification $notification): void
    {
        $publicKey = config('webpush.vapid.public_key');
        $privateKey = config('webpush.vapid.private_key');

        if (!$publicKey || !$privateKey || !class_exists(WebPush::class)) {
            return;
        }

        $subscriptions = PushSubscription::where('user_id', $notification->user_id)->get();
        if ($subscriptions->isEmpty()) {
            return;
        }

        $isAdmin = User::where('id', $notification->user_id)->value('role') === 'admin';
        $url = match ($notification->type) {
            'registration' => '/admin/users',
            'reservation_request' => '/admin/reservations',
            'cancellation' => $isAdmin ? '/admin/reservations' : '/notifications',
            default => $isAdmin ? '/admin/reservations' : '/notifications',
        };

        $title = match ($notification->type) {
            'reminder_start' => 'PlayZa: Starting in 5 Minutes',
            'reminder_end' => 'PlayZa: 5 Minutes Remaining',
            'approval' => 'PlayZa: Approved',
            'rejection' => 'PlayZa: Rejected',
            'cancellation' => 'PlayZa: Cancelled',
            'registration' => 'PlayZa Admin: New Registration',
            'reservation_request' => 'PlayZa Admin: New Booking',
            default => 'PlayZa Notification',
        };

        $payload = json_encode([
            'title' => $title,
            'body' => $notification->message,
            'url' => $url,
            'tag' => "playza-{$notification->type}-{$notification->id}",
            'requireInteraction' => in_array($notification->type, ['reminder_start', 'reminder_end'], true),
        ]);

        try {
            $webPush = new WebPush([
                'VAPID' => [
                    'subject' => config('webpush.vapid.subject', 'mailto:admin@playza.site'),
                    'publicKey' => $publicKey,
                    'privateKey' => $privateKey,
                ],
            ]);

            foreach ($subscriptions as $sub) {
                $webPush->queueNotification(
                    Subscription::create([
                        'endpoint' => $sub->endpoint,
                        'publicKey' => $sub->public_key,
                        'authToken' => $sub->auth_token,
                        'contentEncoding' => $sub->content_encoding ?: 'aes128gcm',
                    ]),
                    $payload,
                    ['TTL' => 300, 'urgency' => 'high']
                );
            }

            foreach ($webPush->flush() as $report) {
                if (!$report->isSuccess() && $report->isSubscriptionExpired()) {
                    $endpoint = $report->getRequest()->getUri()->__toString();
                    PushSubscription::where('endpoint_hash', hash('sha256', $endpoint))->delete();
                }
            }
        } catch (\Throwable $e) {
            Log::warning('WebPush send failed: ' . $e->getMessage());
        }
    }
}

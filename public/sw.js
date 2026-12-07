self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch {
        data = { body: event.data ? event.data.text() : 'You have a new PlayZa notification.' };
    }

    const title = data.title || 'PlayZa Notification';
    const options = {
        body: data.body || data.message || 'Check your PlayZa reservation update.',
        icon: '/images/playza_logo.png',
        badge: '/images/playza_logo.png',
        vibrate: [250, 100, 250, 100, 350],
        tag: data.tag || 'playza-alert',
        renotify: true,
        requireInteraction: Boolean(data.requireInteraction),
        data: { url: data.url || '/notifications' },
    };

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
            const hasVisibleClient = clients.some((c) => c.visibilityState === 'visible');
            if (hasVisibleClient) {
                return null;
            }
            return self.registration.showNotification(title, options);
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = event.notification?.data?.url || '/';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
            for (const client of clients) {
                if ('focus' in client) {
                    client.focus();
                    if ('navigate' in client) {
                        return client.navigate(targetUrl);
                    }
                    return client;
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
            return null;
        })
    );
});

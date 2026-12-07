/**
 * Service Worker registration & OS-level browser notification helper.
 * Uses ServiceWorkerRegistration.showNotification() so it works on both
 * desktop browsers and Android Chrome.
 */

let swRegistration = null;

export async function registerServiceWorker() {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return null;
    }

    try {
        swRegistration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        return swRegistration;
    } catch {
        return null;
    }
}

export async function requestNotificationPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
    }

    if (Notification.permission === 'granted') {
        return 'granted';
    }

    if (Notification.permission === 'denied') {
        return 'denied';
    }

    try {
        return await Notification.requestPermission();
    } catch {
        return 'default';
    }
}

export async function showSystemNotification(title, body, url = '/notifications', options = {}) {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return;
    }

    if (Notification.permission !== 'granted') {
        return;
    }

    const payload = {
        body,
        icon: '/images/playza_logo.png',
        badge: '/images/playza_logo.png',
        vibrate: [250, 100, 250, 100, 350],
        tag: options.tag || `playza-${Date.now()}`,
        renotify: true,
        requireInteraction: Boolean(options.requireInteraction),
        data: { url },
    };

    try {
        const reg = swRegistration || (await registerServiceWorker());
        if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(title, payload);
            return;
        }
        // Desktop fallback if SW isn't active yet
        new Notification(title, payload);
    } catch {
        // Ignore if blocked by browser
    }
}

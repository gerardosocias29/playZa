/**
 * Service Worker registration, W3C Web Push (VAPID) subscription,
 * and OS-level browser notification helper.
 */

let swRegistration = null;

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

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

export async function subscribeToWebPush(vapidPublicKey) {
    if (
        typeof window === 'undefined' ||
        !vapidPublicKey ||
        !('serviceWorker' in navigator) ||
        !('PushManager' in window) ||
        !('Notification' in window) ||
        Notification.permission !== 'granted'
    ) {
        return null;
    }

    try {
        const reg = swRegistration || (await registerServiceWorker());
        if (!reg) return null;

        const readyReg = await navigator.serviceWorker.ready;
        let subscription = await readyReg.pushManager.getSubscription();

        if (!subscription) {
            subscription = await readyReg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
            });
        }

        const json = subscription.toJSON();
        if (json?.endpoint && json?.keys?.p256dh && json?.keys?.auth && window.axios) {
            await window.axios.post('/push-subscriptions', {
                endpoint: json.endpoint,
                keys: json.keys,
                contentEncoding: (PushManager.supportedContentEncodings || ['aes128gcm'])[0],
            });
        }

        return subscription;
    } catch {
        return null;
    }
}

export async function requestNotificationPermission(vapidPublicKey = null) {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
    }

    let permission = Notification.permission;
    if (permission === 'default') {
        try {
            permission = await Notification.requestPermission();
        } catch {
            return 'default';
        }
    }

    if (permission === 'granted' && vapidPublicKey) {
        subscribeToWebPush(vapidPublicKey);
    }

    return permission;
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
        new Notification(title, payload);
    } catch {
        // Ignore if blocked by browser
    }
}

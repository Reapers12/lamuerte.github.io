'use strict';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = {};
    try {
      data = event.data ? event.data.json() : {};
    } catch (error) {
      console.warn('[La Muerte SW] Push payload is not valid JSON:', error);
      data = { body: event.data ? event.data.text() : '' };
    }

    const title = data.title || 'La Muerte';
    const options = {
      body: data.body || '',
      icon: 'https://drumwcypxzwmwmtozrhd.supabase.co/storage/v1/object/public/avatars/a_0c7adb8d6d924a1c553c4dc6f6b243a1.webp',
      badge: 'https://drumwcypxzwmwmtozrhd.supabase.co/storage/v1/object/public/avatars/a_0c7adb8d6d924a1c553c4dc6f6b243a1.webp',
      tag: data.tag || (data.dedupe_key ? `la-muerte-${data.dedupe_key}` : undefined),
      renotify: false,
      data: { url: data.url || '/' }
    };

    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const rawUrl = event.notification.data?.url || '/';
    let target;
    try {
      target = new URL(rawUrl, self.location.origin);
    } catch {
      target = new URL('/', self.location.origin);
    }
    if (target.origin !== self.location.origin) target = new URL('/', self.location.origin);

    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});

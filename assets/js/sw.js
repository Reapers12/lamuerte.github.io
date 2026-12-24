
'use strict';

const DEFAULT_ICON =
  'https://drumwcypxzwmwmtozrhd.supabase.co/storage/v1/object/public/avatars/a_0c7adb8d6d924a1c553c4dc6f6b243a1.webp';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    try {
      // Читаем содержимое Push только один раз.
      const raw = event.data ? event.data.text() : '';

      let data = {};

      if (raw) {
        try {
          data = JSON.parse(raw);
        } catch {
          // Chrome DevTools может отправлять обычный текст.
          data = { body: raw };
        }
      }

      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        data = { body: raw };
      }

      const title = data.title || 'La Muerte';

      const options = {
        body: data.body || 'Новое уведомление La Muerte',
        icon: data.icon || DEFAULT_ICON,
        badge: data.badge || DEFAULT_ICON,
        tag: data.tag ||
          (data.dedupe_key
            ? `la-muerte-${data.dedupe_key}`
            : 'la-muerte-push'),
        renotify: false,
        data: {
          url: data.url || '/'
        }
      };

      await self.registration.showNotification(title, options);

      console.log('[La Muerte SW] Notification displayed:', title);

    } catch (error) {
      console.error('[La Muerte SW] Push error:', error);
      throw error;
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil((async () => {
    let target;
    const appScope = self.registration.scope;

    try {
      const rawUrl = event.notification.data?.url || './';

      // GitHub Pages serves this project from a subdirectory. A leading
      // slash in a push payload must stay inside the app scope, not jump
      // to the domain root.
      if (/^https?:\/\//i.test(rawUrl)) {
        target = new URL(rawUrl);
      } else if (String(rawUrl).startsWith('/')) {
        target = new URL(String(rawUrl).replace(/^\/+/, ''), appScope);
      } else {
        target = new URL(rawUrl, appScope);
      }
    } catch {
      target = new URL('./', appScope);
    }

    // Never let a notification navigate outside this app's own scope.
    if (target.origin !== self.location.origin ||
        !target.pathname.startsWith(new URL(appScope).pathname)) {
      target = new URL('./', appScope);
    }

    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(target.href);
        return client.focus();
      }
    }

    return self.clients.openWindow(target.href);
  })());
});

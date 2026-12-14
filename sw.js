self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || 'Уведомление';
  const options = {
    body: data.body || '',
    icon: 'https://drumwcypxzwmwmtozrhd.supabase.co/storage/v1/object/public/avatars/a_0c7adb8d6d924a1c553c4dc6f6b243a1.webp',
    badge: 'https://drumwcypxzwmwmtozrhd.supabase.co/storage/v1/object/public/avatars/a_0c7adb8d6d924a1c553c4dc6f6b243a1.webp',
    vibrate: [200, 100, 200]
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

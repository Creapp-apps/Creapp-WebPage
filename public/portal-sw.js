// Service worker del PORTAL del cliente: solo avisos push (sin caché ni offline).
// Scope /portal. Independiente de sw.js y firebase-messaging-sw.js de la suite.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  const title = d.title || 'Tu pieza ya salió';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: d.body || 'Tenés novedades en tu portal.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: d.tag || 'portal-aviso',
      data: { url: d.url || '/portal' },
      vibrate: [80, 40, 80],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/portal', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (w.url.startsWith(self.location.origin + '/portal') && 'focus' in w) {
          return w.navigate(url).then((c) => (c || w).focus());
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

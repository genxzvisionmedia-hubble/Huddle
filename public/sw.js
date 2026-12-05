// Huddle service worker: makes the app installable and keeps the app shell
// available offline. Live data (/api/…) always goes to the network.
const CACHE = 'huddle-v26';
const SHELL = ['/', '/app.css', '/i18n.js', '/characters.js', '/vendor/qrcode.js', '/app.js', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // network first, fall back to the cached shell
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && SHELL.includes(url.pathname)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(url.pathname, copy)); }
        return res;
      })
      .catch(() => caches.match(url.pathname).then((hit) => hit || caches.match('/')))
  );
});

// Friend-online alerts sent by the server (Web Push), shown even when Huddle is closed.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (_) { m = {}; }
  const url = typeof m.url === 'string' && /^\/\?r=[A-Z0-9]{1,12}$/.test(m.url) ? m.url : '/';
  e.waitUntil(self.registration.showNotification(String(m.title || 'Huddle').slice(0, 80), {
    body: String(m.body || '').slice(0, 160), icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
    tag: String(m.tag || 'huddle').slice(0, 64), data: { url },
  }));
});

// Friend-online notifications: tapping one opens (or focuses) Huddle at that room.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const path = String((e.notification.data && e.notification.data.url) || '/');
  const url = new URL(path.startsWith('/') ? path : '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).origin === self.location.origin);
    return open ? open.navigate(url).then((c) => c && c.focus()) : self.clients.openWindow(url);
  }));
});

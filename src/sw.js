/// Service worker: makes the app open offline and shows push notifications.
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { formatNotification } from './i18n/notify.js';

self.skipWaiting();
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Serve the app shell for page loads, but never for Firebase's own /__/ pages (sign-in handler).
try {
  registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/__\//] }));
} catch { /* dev mode has no precached index.html */ }

// Fonts for Santali and Manipuri scripts, kept for offline use.
registerRoute(({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({ cacheName: 'fonts' }));

// The language this phone's user picked (saved by the app).
async function phoneLang() {
  try { return (await (await caches.open('fb-settings')).match('/__lang'))?.text() || 'en'; } catch { return 'en'; }
}

async function showPush(d) {
  const local = d.k ? formatNotification(await phoneLang(), d.k, d.p || {}, d.body) : null;
  return self.registration.showNotification((local || d).title || 'Family Basket', {
    body: (local || d).body || '',
    icon: '/icon-192.png',
    badge: '/badge-72.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url || '/' },
  });
}

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data?.json() || {}; } catch { d = { body: event.data?.text() }; }
  const show = showPush(d);
  const badge = typeof d.badge === 'number' && self.navigator.setAppBadge
    ? self.navigator.setAppBadge(d.badge).catch(() => {}) : Promise.resolve();
  event.waitUntil(Promise.all([show, badge]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins.find((w) => w.url.startsWith(self.location.origin));
    if (win) return win.focus();
    return self.clients.openWindow(url);
  })());
});

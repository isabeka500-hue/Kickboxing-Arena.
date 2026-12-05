/* Kickboxing Arena service worker: offline cache + automatic updates.
   __BUILD_ID__ is replaced at build time (vite.config.ts), so every deploy gets a fresh cache. */
const VERSION = '__BUILD_ID__';
const CACHE = 'kickboxing-arena-' + VERSION;
const CORE = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/favicon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('kickboxing-arena-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // never touch WebSocket / third-party traffic
  if (req.mode === 'navigate') {
    // network first so updates show up quickly, cached shell when offline
    event.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); return r; }).catch(() => caches.match('./index.html')));
    return;
  }
  // hashed build assets: cache first, fill the cache on first use
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r && r.status === 200) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })),
  );
});

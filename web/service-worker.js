// A real, minimal PWA service worker: cache-first for the app shell,
// falling back to network (and updating the cache) for anything else.
// Registered from app.js -- browsers only allow this on a secure
// context, which http://127.0.0.1 / http://localhost both qualify as.
const CACHE_NAME = 'udhavi-shell-v1';
const SHELL_ASSETS = [
  '/web/index.html',
  '/web/style.css',
  '/web/app.js',
  '/web/crdt.js',
  '/web/triage.js',
  '/web/signaling.js',
  '/web/webrtc_peer.js',
  '/web/manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

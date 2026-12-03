/*
 * Zekimo service worker: makes the app installable and lets it open offline.
 * - Pages: network first, falling back to the saved copy when offline.
 * - App files (JS/CSS/fonts, built with unique names): cache first.
 * - Deck data and pictures: saved the first time they are used, refreshed in the background.
 * Online services (Supabase, AI) are never cached.
 */
const VERSION = 'osmo-v1';
const SHELL = `${VERSION}-shell`;
const DATA = `${VERSION}-data`;
const scope = self.registration.scope;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll([scope, `${scope}manifest.webmanifest`]).catch(() => undefined)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !req.url.startsWith(scope)) return;

  // Pages: try the network, keep a copy for offline use
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(scope, copy));
          return res;
        })
        .catch(() => caches.match(scope).then((r) => r || caches.match(req))),
    );
    return;
  }

  // Built files have a hash in their name and never change
  if (url.pathname.includes('/assets/') && /-[A-Za-z0-9_-]{8,}\.(js|css|woff2?|ttf|svg|png|webp)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(SHELL).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Decks, word lists, icons and pictures: answer from the cache, refresh quietly
  if (/\/(data|icons|app-icons|assets)\//.test(url.pathname)) {
    event.respondWith(
      caches.open(DATA).then((cache) =>
        cache.match(req).then((hit) => {
          const fresh = fetch(req)
            .then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => hit);
          return hit || fresh;
        }),
      ),
    );
  }
});

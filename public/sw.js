// Keeps a copy of the game so it opens fast, and offline after the first visit (registered in src/ui/install.ts).
// Pages: network first (always the latest version), the copy only offline. Everything else from this site
// (built JS, images, sounds): the copy first, refreshed in the background. Firebase and fonts go to the network as usual.
const CACHE = 'jabali-v1';

// The first visit loads the page and its built JS/CSS before this worker is in charge, so copy them now.
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const page = await fetch('/', { cache: 'no-cache' });
  const html = await page.clone().text();
  await cache.put('/', page);
  await cache.addAll([...new Set([...html.matchAll(/(?:src|href)="(\/(?:assets|icons)\/[^"]+|\/manifest\.webmanifest)"/g)].map((m) => m[1]))]); // addAll rejects repeats
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => save(req, res)).catch(() => caches.match(req, { ignoreVary: true }).then((r) => r || caches.match('/'))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => { // some servers add Vary: Origin, which module scripts send
    const fresh = fetch(req).then((res) => save(req, res));
    if (hit) { e.waitUntil(fresh.catch(() => undefined)); return hit; }
    return fresh;
  }));
});

function save(req, res) {
  if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
}

// Keeps a copy of the game so it opens with no internet. VERSION is stamped in at build time.
const VERSION = 'db2e6a3bef1b';
const CACHE = `ptcg-learn-claude-${VERSION}`;
const FILES = ['./index.html', './manifest.webmanifest', './icon-180.png', './icon-512.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ptcg-learn-claude-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // The entire game is inline. Only replace the offline game with a fresh copy of its own page.
  const path = new URL(e.request.url).pathname;
  if (e.request.mode === 'navigate' && ['./', './index.html'].some(f => new URL(f, self.location.href).pathname === path)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(e.request, { cache: 'no-store' });
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          await cache.put('./index.html', response.clone()).catch(() => {});
          return response;
        }
        return (await cache.match('./index.html')) || response;
      } catch {
        return (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});

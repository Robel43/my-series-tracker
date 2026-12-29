// Build output: only static application assets belong in Cache Storage.
// Private library records remain in IndexedDB and are never sent to a server.
const PREFIX = 'seriestracker-pwa:' + self.registration.scope + ':';
const CACHE = PREFIX + '__REVISION__';
const ASSETS = __PRECACHE_ASSETS__;

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try {
    for (const path of ASSETS) {
      const url = new URL(path, self.registration.scope);
      const response = await fetch(url, { cache: 'reload' });
      const mime = response.headers.get('content-type') || '';
      if (!response.ok ||
          (/\.js$/.test(path) && !/javascript|ecmascript/i.test(mime)) ||
          (/\.css$/.test(path) && !/text\/css/i.test(mime)) ||
          (/\.png$/.test(path) && !/image\/png/i.test(mime))) throw new Error('Missing or invalid essential app asset: ' + path);
      await cache.put(url, response);
    }
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
})()));
self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith(PREFIX) && n !== CACHE).map(n => caches.delete(n)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Serve the verified matching shell until the waiting worker is activated.
    // Asset filenames produced by Vite are content hashed.
    if (event.request.mode === 'navigate') {
      return await cache.match(new URL('./index.html', self.registration.scope)) || fetch(event.request);
    }
    return await cache.match(event.request) || fetch(event.request);
  })());
});

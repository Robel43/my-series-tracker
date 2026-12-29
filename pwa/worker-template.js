// Build output: only static application assets belong in Cache Storage.
// Private library records remain in IndexedDB and are never sent to a server.
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'seriestracker-pwa:' + SCOPE.href + ':';
const CACHE = PREFIX + '__REVISION__';
const ASSETS = __PRECACHE_ASSETS__;
// Cloudflare Pages redirects /index.html to /. Precache the real navigation
// URL, not the HTML filename, so the response has no redirect history.
const SHELL = new URL('./', SCOPE);
const LEGACY_SHELL = new URL('./index.html', SCOPE);
const staticUrls = new Set(ASSETS.filter(path => path !== './index.html').map(path => new URL(path, SCOPE).href));
const validShell = response => response && response.ok && !response.redirected &&
  /text\/html/i.test(response.headers.get('content-type') || '');

async function recoverBrokenLegacyCache() {
  // A redirected cached /index.html can make Chromium reject every launch.
  // The broken app cannot show the normal waiting-worker update control.
  // Only this demonstrably broken prior cache gets automatic recovery.
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const previous = await caches.open(name);
    const oldShell = await previous.match(LEGACY_SHELL);
    if (oldShell?.redirected) return true;
  }
  return false;
}

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try {
    for (const path of ASSETS) {
      const url = path === './index.html' ? SHELL : new URL(path, SCOPE);
      const response = await fetch(url, { cache: 'reload', redirect: 'error' });
      const mime = response.headers.get('content-type') || '';
      if (!response.ok || response.redirected ||
          (path === './index.html' && !validShell(response)) ||
          (/\.js$/.test(path) && !/javascript|ecmascript/i.test(mime)) ||
          (/\.css$/.test(path) && !/text\/css/i.test(mime)) ||
          (/\.png$/.test(path) && !/image\/png/i.test(mime)) ||
          (/\.webmanifest$/.test(path) && !/manifest\+json|application\/json/i.test(mime))) {
        throw new Error('Missing or invalid essential app asset: ' + path);
      }
      await cache.put(url, response);
    }
    // Activate only after the entire new shell is verified and cached.
    // Healthy updates continue to wait for the user's usual confirmation.
    if (await recoverBrokenLegacyCache()) await self.skipWaiting();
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
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  // Hash routing only: don't substitute HTML for metadata/API URLs.
  if (request.mode === 'navigate' && url.pathname === SHELL.pathname) {
    event.respondWith((async () => {
      try {
        const cache = await caches.open(CACHE);
        const response = await cache.match(SHELL);
        if (validShell(response)) return response;
      } catch { /* Cache Storage may have been evicted or unavailable. */ }
      try { return await fetch(request); }
      catch {
        return new Response('SeriesTracker could not load offline. Reconnect to the internet and try again. Your local library has not been deleted; do not clear site data.', {
          status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}
        });
      }
    })());
    return;
  }
  // All other traffic uses the normal browser network path, including API
  // requests. Only verified build assets enter or leave the app cache.
  if (staticUrls.has(request.url)) {
    event.respondWith((async () => {
      try {
        const cache = await caches.open(CACHE);
        const response = await cache.match(request);
        if (response?.ok && !response.redirected) return response;
      } catch { /* Retry the network if cache storage is unavailable. */ }
      return fetch(request);
    })());
  }
});

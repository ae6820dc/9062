'use strict';

function configureNewsWorker(files, legacyCache, revision) {
  const scope = new URL(self.registration.scope);
  const prefix = '9062-news-pwa:' + scope.pathname + ':';
  const cacheName = prefix + revision;
  const index = new URL('index.html', scope).href;
  const assets = new Set(files.map(file => new URL(file, scope).href));

  self.addEventListener('install', event => {
    event.waitUntil((async () => {
      const cache = await caches.open(cacheName);
      const requests = [index, ...assets].map(url => new Request(url, { cache: 'reload' }));
      await cache.addAll(requests);
      const html = await (await cache.match(index)).text();
      if (!html.includes(`<meta name="news-build" content="${revision}"`)) {
        await caches.delete(cacheName);
        throw Error('Incomplete news deployment');
      }
      await self.skipWaiting();
    })());
  });

  self.addEventListener('activate', event => {
    event.waitUntil((async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key === legacyCache ||
        (key.startsWith(prefix) && key !== cacheName)).map(key => caches.delete(key)));
      await self.clients.claim();
    })());
  });

  self.addEventListener('message', event => {
    if (event.data === 'news-build') event.ports[0]?.postMessage(revision);
  });

  self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.searchParams.has('build-check')) return;
    const canonical = url.origin + url.pathname;
    const page = request.mode === 'navigate' && (canonical === scope.href || canonical === index);
    if (!page && !assets.has(canonical)) return;

    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const key = page ? index : canonical;
      // Keep HTML, configuration and scripts on the same installed revision.
      return await cache.match(key) || fetch(request);
    })());
  });
}

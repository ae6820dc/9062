const root = new URL("./", self.location.href);
const home = new URL("index.html", root).href;
const cacheName = "b425ee88ad373c32";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        [
          "index.html",
          "manifest.webmanifest",
          "pwa-icon-192.png",
          "pwa-icon-512.png",
          "apple-touch-icon.png",
        ].map((path) => new Request(new URL(path, root), { cache: "reload" })),
      );
      await self.skipWaiting();
    })(),
  );
});

// Retire only the former directory-wide registration of this script.
self.addEventListener("activate", (event) => {
  if (self.registration.scope === root.href)
    event.waitUntil(self.registration.unregister());
  else event.waitUntil(self.clients.claim());
});

// Leave nested applications and their assets entirely to the browser.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.mode !== "navigate") {
    const asset = new URL(request.url);
    if (
      new URL(".", asset).href === root.href &&
      /\/(manifest\.webmanifest|pwa-icon-(192|512)\.png|apple-touch-icon\.png)$/.test(
        asset.pathname,
      )
    )
      event.respondWith(
        fetch(request).catch(async () =>
          (await caches.open(cacheName)).match(request),
        ),
      );
    return;
  }
  const url = new URL(request.url);
  url.search = "";
  url.hash = "";
  if (url.href !== root.href && url.href !== home) return;

  const response = fetch(request, { cache: "no-cache" });
  event.waitUntil(
    response
      .then(async (result) => {
        if (result.ok && !result.redirected && !new URL(request.url).search) {
          const copy = result.clone();
          const cache = await caches.open(cacheName);
          await cache.put(home, copy);
        }
      })
      .catch(() => {}),
  );
  event.respondWith(
    response.catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(home)) || Response.error();
    }),
  );
});

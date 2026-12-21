const cacheId = "5e4f5d675fbb01e6ff4a4ddadb86fbfc";
const previousCacheId = "9bd69d0ac38b26dbcf087f79d39a1806";
const urls = [
  "index.html",
  "app.js",
  "style.css",
  "worker.js",
  "pairs.json",
  "hu.json",
  "en.json",
  "stats.json",
  "manifest.webmanifest",
  "192.png",
  "512.png",
  "apple.png",
  "readme.html",
].map((p) => new URL(p, self.registration.scope).href);
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheId)
      .then((c) =>
        c.addAll(urls.map((url) => new Request(url, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    Promise.all([self.clients.claim(), caches.delete(previousCacheId)]),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  u.hash = "";
  u.search = "";
  if (u.href === self.registration.scope) u.pathname += "index.html";
  if (e.request.method === "GET" && urls.includes(u.href))
    e.respondWith(
      caches
        .open(cacheId)
        .then((c) => c.match(u.href))
        .then((r) => r || fetch(e.request)),
    );
});

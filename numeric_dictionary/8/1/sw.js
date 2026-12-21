// Refresh the cached app for the aligned concept label.
importScripts("release.js");
const shell = [
  "index.html",
  "install.html",
  "install.js",
  "manifest-v2.webmanifest",
  "style.css",
  "app.js",
  "worker.js",
  "release.js",
  "192.png",
  "512.png",
  "apple.png",
  "readme.html",
  "stats.json",
];
const data = ["pairs.json", "hu.json", "la.json"];
const scope = self.registration.scope;
const url = (path) => new URL(path, scope).href;
const urls = new Set([...shell, ...data].map(url));
const reload = (path) => new Request(url(path), { cache: "reload" });
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(cacheId).then((c) => c.addAll(shell.map(reload))).then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  u.search = u.hash = "";
  if (u.href === scope) u.pathname += "index.html";
  if (e.request.method === "GET" && urls.has(u.href))
    e.respondWith(
      caches
        .open(cacheId)
        .then(async (c) => (await c.match(u.href)) || fetch(e.request)),
    );
});

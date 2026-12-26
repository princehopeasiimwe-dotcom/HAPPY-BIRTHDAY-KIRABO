const CACHE = "kirabo-reading-corner-v2";
const BOOKS = "kirabo-books"; // downloaded books (see App.jsx). Never delete on update.

// Save the whole app on first visit so it opens without data.
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const page = await fetch("/index.html", { cache: "reload" });
  const html = await page.clone().text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]);
  await cache.put("/index.html", page);
  await cache.addAll(["/", "/manifest.webmanifest", "/rose.svg", ...assets]);
  await self.skipWaiting();
})()));

self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key !== CACHE && key !== BOOKS).map(key => caches.delete(key)));
  await self.clients.claim();
})()));

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy));
    }
    return response;
  }).catch(async () => (await caches.match(event.request, { ignoreVary: true })) ||
    (event.request.mode === "navigate" ? caches.match("/index.html") : Response.error())));
});
/* Only static assets and a generic offline page. Never store operational documents or API responses. */
const CACHE = "vafri-static-demo-v2";
const PRECACHE = [
  "/offline.html",
  "/brand/vafri.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith("vafri-static-demo-") && key !== CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/fiscal/") ||
    url.pathname.startsWith("/settlement/") ||
    url.pathname.startsWith("/warehouse/") ||
    url.pathname.startsWith("/attention/") ||
    url.pathname.startsWith("/portal/") ||
    url.pathname.startsWith("/distributor/") ||
    url.pathname.startsWith("/executive/")
  )
    return;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/offline.html")),
    );
    return;
  }
  if (
    !url.pathname.startsWith("/_next/static/") &&
    !PRECACHE.includes(url.pathname)
  )
    return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok && response.type !== "opaque") {
        await cache.put(request, response.clone());
        const keys = await cache.keys();
        const removable = keys.filter(
          (entry) => !PRECACHE.includes(new URL(entry.url).pathname),
        );
        await Promise.all(
          removable
            .slice(0, Math.max(0, removable.length - 80))
            .map((entry) => cache.delete(entry)),
        );
      }
      return response;
    }),
  );
});

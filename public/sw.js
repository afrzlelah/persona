const CACHE = "ruang-rizal-shell-v2";
const SHELL = ["/offline.html", "/manifest.webmanifest", "/icons/icon.svg"];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Private pages, API responses, and app assets stay network-only. Never cache
  // authenticated content or turn a failed asset request into a rejected SW event.
  if (request.method !== "GET" || url.origin !== self.location.origin || request.mode !== "navigate") return;
  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch {
      const offlinePage = await caches.match("/offline.html");
      return offlinePage || new Response("Kamu sedang offline. Sambungkan internet lalu muat ulang halaman ini.", {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  })());
});

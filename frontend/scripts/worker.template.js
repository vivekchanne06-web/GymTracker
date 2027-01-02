const version = __CACHE__;
const shell = __FILES__;
self.addEventListener("install", event => {
    event.waitUntil(caches.open(version).then(cache => cache.addAll(shell)));
});
self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) {
            if (key.startsWith("gymtracker-shell-") && key !== version) await caches.delete(key);
        }
        await self.clients.claim();
    })());
});
self.addEventListener("fetch", event => {
    const {request} = event;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== self.location.origin ||
        url.searchParams.has("code") || url.searchParams.has("state") ||
        /^\/(auth|oauth|account)(\/|$)/.test(url.pathname) || url.pathname === "/api" || url.pathname.startsWith("/api/") || request.headers.has("Authorization")) return;
    // Keep lazy chunks and navigation HTML on the same installed release.
    const path = request.mode === "navigate" && !["/privacy.html", "/registration.html"].includes(url.pathname) ? "/index.html" : url.pathname;
    if (!shell.includes(path)) return;
    event.respondWith(caches.open(version).then(async cache => (await cache.match(path)) || fetch(request)));
});

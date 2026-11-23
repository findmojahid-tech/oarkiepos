/* Versioned static asset cache. IndexedDB business data is not cached or modified. */
const VERSION = "oarkieos-v3-static-9";
const PRECACHE = ["/", "/index.html", "/pos.html", "/Posora-POS.html", "/business-core.mjs", "/business-backup.mjs", "/business-reports.mjs", "/document-downloads.mjs", "/invoice-render.mjs", "/invoice-templates.mjs", "/invoice-export.mjs", "/invoice-print.css", "/oarkie-monochrome.css", "/pos-monochrome.css", "/business-suite.mjs", "/pos-nav.mjs", "/business-suite.css", "/icon.svg", "/manifest.webmanifest"];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("oarkieos-v") && k !== VERSION).map(k => caches.delete(k)))),
    self.clients.claim()
  ]));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const clone = response.clone();
        caches.open(VERSION).then(cache => cache.put(request,clone)).catch(()=>{});
      }
      return response;
    }).catch(() => caches.match(request).then(hit => hit || (request.mode === "navigate" ? caches.match("/index.html") : Response.error())))
  );
});

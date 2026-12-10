/**
 * LinguaFloat DE — Offline Service Worker (PWA)
 * Uses relative paths so it works on any domain or GitHub Pages subpath.
 */
const CACHE_NAME = "linguafloat-pwa-v5";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./web/style.css",
  "./web/demo-lessons.js",
  "./web/parsers.js",
  "./web/storage.js",
  "./web/local-folder.js",
  "./web/pip-float.js",
  "./web/transcriber.js",
  "./web/whisper-worker.js",
  "./web/app.js",
  "./web/icon.svg",
  "./web/icon-192.png",
  "./web/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Do not cache external API calls (e.g., MyMemory translation API)
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

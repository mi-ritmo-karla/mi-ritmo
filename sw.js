/* =========================================================
   Mi Ritmo — service worker
   Guarda la app en el celular para que funcione sin internet.
   IMPORTANTE: cada vez que se publica un cambio, subir VERSION
   para que los celulares descarguen la versión nueva.
   ========================================================= */
const VERSION = "mi-ritmo-v2";

const ASSETS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/styles.css",
  "js/figure.js",
  "js/app.js",
  "fonts/inter.woff2",
  "fonts/space-grotesk.woff2",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "icons/apple-touch-icon.png",
];

// Al instalar: guarda todos los archivos de la app
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(ASSETS)));
});

// Al activar: borra las versiones antiguas
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// La app pide usar la versión nueva cuando la usuaria toca "Actualizar"
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

// Responde primero con lo guardado; si no está, lo busca en internet
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      caches.match("index.html").then((cached) => cached || fetch(req))
    );
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req))
  );
});

/* =========================================================
   Mi Ritmo — service worker
   Guarda la app en el celular para que funcione sin internet.
   IMPORTANTE: cada vez que se publica un cambio, subir VERSION
   para que los celulares descarguen la versión nueva.
   ========================================================= */
const VERSION = "mi-ritmo-v16";

const ASSETS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/styles.css",
  "js/figure.js",
  "js/exercises.js",
  "js/plan.js",
  "js/app.js",
  "js/cloud.js",
  "js/vendor/supabase.js",
  "fonts/inter.woff2",
  "fonts/space-grotesk.woff2",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "icons/apple-touch-icon.png",
];

// Al instalar: descarga todos los archivos de la app y los guarda.
// Se piden "frescos" (sin usar copias guardadas por el navegador ni por GitHub),
// para que una versión nueva nunca quede con archivos antiguos.
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(ASSETS.map(async (url) => {
      const fresh = `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(VERSION)}`;
      const res = await fetch(fresh, { cache: "reload" });
      if (!res.ok) throw new Error(`No se pudo descargar ${url}`);
      await cache.put(url, res);
    }));
  })());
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

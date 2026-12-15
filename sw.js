// Manevra service worker: everything is cached for offline play.
const VERSION = '7126b76cdd';
const CACHE = 'manevra-' + VERSION;
const ASSETS = [
  "./",
  "./css/style.css",
  "./fonts/anton-latin-400-normal.woff2",
  "./fonts/anton-latin-ext-400-normal.woff2",
  "./fonts/inter-latin-400-normal.woff2",
  "./fonts/inter-latin-600-normal.woff2",
  "./fonts/inter-latin-800-normal.woff2",
  "./fonts/inter-latin-ext-400-normal.woff2",
  "./fonts/inter-latin-ext-600-normal.woff2",
  "./fonts/inter-latin-ext-800-normal.woff2",
  "./games/feribot.js",
  "./games/forklift.js",
  "./games/gerigeri.js",
  "./games/pist.js",
  "./games/rota.js",
  "./games/tempo.js",
  "./games/vinc.js",
  "./games/viraj.js",
  "./icons/apple-touch-icon.png",
  "./icons/favicon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./index.html",
  "./js/app.js",
  "./js/audio.js",
  "./js/canvas-kit.js",
  "./js/config.js",
  "./js/controls.js",
  "./js/core.js",
  "./js/lot-kit.js",
  "./js/registry.js",
  "./js/scores.js",
  "./js/three-kit.js",
  "./manifest.webmanifest",
  "./vendor/three.module.min.js"
];

self.addEventListener('install', (e) => {
  // cache: 'reload' bypasses the browser's HTTP cache so a new version never stores stale files
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('manevra-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});

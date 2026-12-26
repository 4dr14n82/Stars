// Offline cache for Stars. Bump VERSION when shipping changes.
const VERSION = 'stars-v51';
const FILES = [
  './', './index.html', './style.css', './lang.js', './logic.js', './core.js', './gl.js', './glass.js', './menu3d.js', './modal3d.js', './board3d.js', './fonts/TitanOne-Regular.ttf', './board.js', './comet.js', './duel.js', './binary.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/apple-touch-icon.png', './icons/icon-512.png', './icons/maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first, cache as offline fallback. 'no-cache' asks the server every time: GitHub Pages lets the browser keep
// files for 10 minutes, which mixed new and old scripts right after an update.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        // an error page (e.g. 503) must not replace the saved game, and the saved game is better than showing it
        if (!res.ok) return caches.match(e.request, { ignoreSearch: true }).then((old) => old || res);
        const copy = res.clone();
        e.waitUntil(caches.open(VERSION).then((c) => c.put(e.request, copy)));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })) // published pages ask for core.js?v=…,
  );
});

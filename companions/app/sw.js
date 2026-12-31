// Offline support. Network first, so updates show straight away;
// falls back to the saved copy when there is no signal.
const CACHE = 'your-story-v24';
const SHELL = ['./', './index.html', './css/shell.css', './js/app.js', './js/router.js', './js/card.js', './js/art.js', './js/mock-data.js', './js/cloud.js', './js/config.js', './js/install.js', './js/guide.js', './js/guide.tours.js', './css/guide.css', './art/obi/wave.webp', './privacy.html', './manifest.webmanifest', './icons/icon.svg', './icons/apple-touch-icon.png', './icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    // no-cache: always ask the server if a file changed, so an update never mixes old and new files.
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});

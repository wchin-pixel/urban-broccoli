// Offline support. Network first (so you always get the newest build when online),
// falling back to the cached copy when there is no connection (plane mode).
// js/art.js is plain data (SPRITES, ART_FILES), so the image and font list lives in one place.
importScripts('js/art.js');
const VERSION = 'gunrunner-v2.5';
const FILES = [
  './', './index.html', './manifest.webmanifest',
  './js/config.js', './js/regions.js', './js/engine.js', './js/art.js', './js/audio.js', './js/render.js', './js/bot.js', './js/ui.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'
].concat(ART_FILES.map(f => './' + f));
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html')))
  );
});

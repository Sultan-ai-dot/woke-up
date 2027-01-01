// Работа без сети. Все файлы версии сохраняются разом, поэтому старые и новые не смешиваются.
// Список и версию обновляет команда npm run stamp; тест напомнит, если о ней забыли.
const VERSION = '11faa4a218ab';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'data/stars.js',
  'fonts/geologica-cyrillic-ext.woff2',
  'fonts/geologica-cyrillic.woff2',
  'fonts/geologica-latin.woff2',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/app.js',
  'js/astro.js',
  'js/check.js',
  'js/clock.js',
  'js/day.js',
  'js/dayview.js',
  'js/dome.js',
  'js/figure.js',
  'js/flat.js',
  'js/forms.js',
  'js/heaven.js',
  'js/hero.js',
  'js/journal.js',
  'js/lab.js',
  'js/mind.js',
  'js/night.js',
  'js/picture.js',
  'js/places.js',
  'js/plan.js',
  'js/rhythm.js',
  'js/scene.js',
  'js/shape.js',
  'js/sky.js',
  'js/skyview.js',
  'js/sound.js',
  'js/store.js',
  'js/terrain.js',
  'js/time.js',
];
const CACHE = 'tan-' + VERSION;

self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('tan-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    caches
      .open(CACHE)
      .then(c => c.match(e.request, { ignoreSearch: true }))
      .then(hit => hit || fetch(e.request)),
  );
});

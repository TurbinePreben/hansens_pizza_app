/*
 * Service worker – gør appen offline-klar.
 * HUSK: bump CACHE_VERSION ved HVER ændring af filer i repoet,
 * ellers får brugerne den gamle version fra cachen.
 */
const CACHE_VERSION = 'v3';
const CACHE = `hansens-pizza-${CACHE_VERSION}`;

const FILER = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/calc.js',
  'js/format.js',
  'js/schedule.js',
  'js/storage.js',
  'js/wakelock.js',
  'js/ui/dom.js',
  'js/ui/home.js',
  'js/ui/recipe.js',
  'js/ui/tekst.js',
  'js/ui/timeline.js',
  'data/recipes.json',
  'fonts/fraunces-latin.woff2',
  'fonts/inter-latin.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(FILER.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hansens-pizza-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // Opskrifterne: netværk først (så rettelser slår igennem), cache som fallback offline.
  if (req.url.endsWith('/data/recipes.json')) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const kopi = res.clone();
          caches.open(CACHE).then((c) => c.put(req, kopi));
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })),
    );
    return;
  }

  // Alt andet: cache først, ellers netværk. Navigation falder tilbage til index.html.
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : Response.error())),
    ),
  );
});

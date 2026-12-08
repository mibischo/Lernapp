// Service Worker: App funktioniert offline. Alle Dateien einer Version liegen gemeinsam im Cache.
// Eine neue Version wird im Hintergrund vollständig geladen und wartet dann, bis in der App
// "Aktualisieren" gedrückt wird (oder die App ganz geschlossen wurde). Bei jeder Änderung CACHE erhöhen!
const CACHE = 'lernwelt-v15';
// Die natürliche Stimme (Engine in vendor/ und das Stimm-Modell) ist groß und ändert sich nicht mit jeder Version.
// Sie liegt in einem eigenen Cache, der bei Updates erhalten bleibt, und wird nur geladen, wenn sie eingeschaltet wird.
const VOICE_CACHE = 'lernwelt-stimme';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/advent.js',
  'js/unlock.js',
  'js/audio.js',
  'js/laut.js',
  'js/stimme.js',
  'js/eleven.js', 'js/cards.js',
  'js/speech.js',
  'voice/index.json',
  'js/tts-worker.js',
  'js/content.js',
  'js/games.js',
  'js/glyphs.js',
  'js/ink.js',
  'js/pads.js',
  'js/rec.js',
  'js/recog.js',
  'js/store.js',
  'js/sync.js',
  'js/update.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' umgeht den Browser-Cache, damit wirklich die neuen Dateien geholt werden
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VOICE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Das mitgelieferte Stimm-Paket wird nach dem Laden in der IndexedDB abgelegt, hier also nicht noch einmal gespeichert
  if (new URL(req.url).pathname.endsWith('.dinostimme')) return;
  if (new URL(req.url).pathname.includes('/vendor/')) {
    e.respondWith(
      caches.open(VOICE_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok && !new URL(req.url).pathname.endsWith('sw.js')) cache.put(req, res.clone());
      return res;
    }),
  );
});

/* KJV Study PWA - Service Worker  v7.38.0
   Network-first for app shell so updates apply on the first reload.
   IndexedDB data is never cached by the SW.
   version.json is never written to Cache Storage.
   Large lexicon files are not in the install shell; they cache on first use.
*/
const CACHE_NAME = "kjv-study-v7.38.0";
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './storage.js',
  './bible.js',
  './analyze.js',
  './kjv-glossary.js',
  './subject-lists.js',
  './search-highlight.js',
  './notes-index.js',
  './narrator.js',
  './pronounce.js',
  './pronounce-names-1.js',
  './pronounce-names-2.js',
  './pronounce-names-3.js',
  './focused-search.js',
  './then-kind-now.js',
  './context-data.js',
  './subject-aliases.js',
  './name-variants.js',
  './topics-search.js',
  './precision.js',
  './literary-structures.js',
  './structure-shape.js',
  './key-words.js',
  './sample-genesis.json',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './leaflet.js',
  './html2canvas.min.js',
  './leaflet.css'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isVersionManifest(req) {
  try {
    const u = new URL(req.url);
    return u.pathname.endsWith('/version.json') || u.pathname.endsWith('version.json');
  } catch (_) {
    return false;
  }
}

function isServiceWorkerScript(req) {
  try {
    return new URL(req.url).pathname.endsWith('/sw.js') || new URL(req.url).pathname.endsWith('sw.js');
  } catch (_) {
    return false;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (!req.url || req.url.indexOf('http') !== 0) return;
  if (isServiceWorkerScript(req)) return;

  if (isVersionManifest(req)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // v7.9.1: ask the server whether each app file changed (cheap when it has not), so a new
  // app.js never runs with an older analyze.js or styles.css from the browser's 10-minute cache.
  const sameOrigin = new URL(req.url).origin === self.location.origin;
  event.respondWith(
    fetch(req, sameOrigin ? { cache: 'no-cache' } : undefined)
      .then((response) => {
        if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, copy).catch(() => {});
          }).catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(req).then((cached) => cached || caches.match('./index.html'))
      )
  );
});

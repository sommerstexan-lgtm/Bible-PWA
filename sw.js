/* KJV Study PWA - Service Worker  v8.90.0
   Network-first for app shell so updates apply on the first reload.
   IndexedDB data is never cached by the SW.
   version.json is never written to Cache Storage.
   Large lexicon files are not in the install shell; they cache on first use.
*/
const CACHE_NAME = "kjv-study-v8.90.0";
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
  './ref-check.js',
  './back-place.js',
  './back-pill.js',
  './daily-listen.js',
  './study-counts.js',
  './interlinear.js',
  './word-strip.js',
  './writing-check.js',
  './whole-note.js',
  './quote-check.js',
  './meaning-check.js',
  './ask-claude.js',
  './section-check.js',
  './verse-meaning.js',
  './verse-note-view.js',
  './study-plan.js',
  './section-view.js',
  './teaching-view.js',
  './key-words-view.js', './word-card.js', './chapter-view.js', './verse-halves.js', './box-guide.js',
  './read-chapter.js',
  './read-chapter-view.js',
  './wrap-dedupe.js',
  './replace-safe.js',
  './find-verses.js',
  './find-verses-view.js', './heard.js', './step-place.js', './all-verses-view.js', './chapter-points.js', './found-repeats.js', './found-repeats-view.js', './chapter-verses.js', './verse-repeats.js', './copy-button.js', './question-lines.js', './kjv-verify.js', './kjv-notes.js', './heard-view.js',
  './topics-torrey.json',
  './check-mark.js',
  './verse-proof.js',
  './corrections.js',
  './corr-why.js',
  './wrap-cite.js',
  './busy-cover.js',
  './welcome.js',
  './guide.js',
  './note-link.js',
  './guide-pages.js',
  './keyverse-check.js',
  './boot-steps.js',
  './english-words.txt',
  './notes-index.js',
  './narrator.js',
  './pronounce.js',
  './pronounce-names-1.js',
  './pronounce-names-2.js',
  './pronounce-names-3.js',
  './name-ipa.js',
  './natural-voice.js',
  './focused-search.js',
  './then-kind-now.js',
  './context-data.js',
  './subject-aliases.js',
  './name-variants.js',
  './topics-search.js',
  './precision.js',
  './literary-structures.js',
  './structure-shape.js',
  './key-word-finder.js',
  './kjv-text-fixes.js',
  './key-words.js',
  './kings-note.js',
  './modern-kjv.js',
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

// v7.39.0: the natural voice runs fastest on several processor cores, which the browser only allows
// when the page is "cross-origin isolated". GitHub Pages cannot send those headers, so this worker adds
// them to the app's own files. "credentialless" still lets map tiles and Bible downloads load as before.
function isolate(response) {
  if (!response || response.type !== 'basic' || response.status === 0) return response;
  const h = new Headers(response.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: h });
}

// The voice model (90–330 MB) is kept by the voice library itself; caching it here too would double it.
function isVoiceModel(req) {
  try { return /(^|\.)(huggingface\.co|hf\.co)$/.test(new URL(req.url).hostname); } catch (_) { return false; }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (!req.url || req.url.indexOf('http') !== 0) return;
  if (isServiceWorkerScript(req)) return;
  if (isVoiceModel(req)) return;

  if (isVersionManifest(req)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // v7.49.1: map tiles (and any other picture from another site) must go straight to the browser.
  // When this worker passed them on, the cross-origin-isolated page refused them as unsafe and every
  // map showed only a grey sheet. They were never cached here anyway (opaque responses are skipped).
  const sameOrigin = new URL(req.url).origin === self.location.origin;
  if (!sameOrigin && req.mode === 'no-cors') return;

  // v7.9.1: ask the server whether each app file changed (cheap when it has not), so a new
  // app.js never runs with an older analyze.js or styles.css from the browser's 10-minute cache.
  event.respondWith(
    fetch(req, sameOrigin ? { cache: 'no-cache' } : undefined)
      .then((response) => {
        if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, copy).catch(() => {});
          }).catch(() => {});
        }
        return sameOrigin ? isolate(response) : response;
      })
      .catch(() =>
        caches.match(req).then((cached) => isolate(cached) || caches.match('./index.html').then(isolate))
      )
  );
});

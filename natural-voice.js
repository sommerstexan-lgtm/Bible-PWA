/* natural-voice.js – Natural-sounding voices that run on this device. KJV Study PWA v7.39.0
   The Kokoro voice model (Apache-2.0, about 90–330 MB, downloaded once from Hugging Face and then
   kept by the browser) runs in a background worker (vendor/kokoro-worker.js), so reading never freezes
   the app. Names are said from the pronunciation list as exact phonetic symbols (name-ipa.js).

   A natural voice is chosen like any other: its saved name is "natural:<voice id>".
*/
import { spellingToIpa } from './name-ipa.js';
import { pronounceMap } from './pronounce.js';

export const NATURAL_PREFIX = 'natural:';
export const NATURAL_VOICES = [
  { id: 'af_heart', label: 'Heart (American woman)' },
  { id: 'af_bella', label: 'Bella (American woman)' },
  { id: 'af_nicole', label: 'Nicole (American woman, soft)' },
  { id: 'am_michael', label: 'Michael (American man)' },
  { id: 'am_fenrir', label: 'Fenrir (American man)' },
  { id: 'am_puck', label: 'Puck (American man)' },
  { id: 'bf_emma', label: 'Emma (British woman)' },
  { id: 'bm_george', label: 'George (British man)' },
  { id: 'bm_fable', label: 'Fable (British man)' }
];

export function isNaturalName(name) { return typeof name === 'string' && name.indexOf(NATURAL_PREFIX) === 0; }
export function naturalId(name) { return isNaturalName(name) ? name.slice(NATURAL_PREFIX.length) : ''; }
export function naturalLabel(name) {
  const v = NATURAL_VOICES.find((x) => x.id === naturalId(name));
  return v ? 'Natural · ' + v.label : name;
}
export function naturalSupported() {
  return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' &&
    typeof (window.AudioContext || window.webkitAudioContext) !== 'undefined';
}

// ---------- status (for the settings panel) ----------
const S = { state: 'idle', loaded: 0, total: 0, message: '', device: '', listeners: new Set(), lastSpeed: 0, lastError: '' };
export const naturalStatus = S;
export function onNaturalStatus(fn) { S.listeners.add(fn); return () => S.listeners.delete(fn); }
function emit() { S.listeners.forEach((fn) => { try { fn(S); } catch (_) {} }); }

// ---------- the worker ----------
let worker = null;
let nextId = 1;
const waiting = new Map();   // id -> { resolve, reject }
let readyPromise = null;
let readyResolve = null;
let watchdog = null;
const DEVICE_KEY = 'kjv-natural-device';   // 'wasm' once the graphics chip has failed to start
function forcedDevice() { try { return localStorage.getItem(DEVICE_KEY) || ''; } catch (_) { return ''; } }

// If the graphics chip has not started two minutes after the download, start again on the processor.
function armWatchdog() {
  if (watchdog || forcedDevice() === 'wasm') return;
  watchdog = setTimeout(() => {
    watchdog = null;
    if (S.state === 'ready') return;
    try { localStorage.setItem(DEVICE_KEY, 'wasm'); } catch (_) {}
    try { worker && worker.terminate(); } catch (_) {}
    worker = null;
    S.state = 'starting'; S.message = 'The graphics chip did not start; using the processor instead.'; emit();
    getWorker().postMessage({ type: 'load', device: 'wasm' });
  }, 120000);
}

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./vendor/kokoro-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const m = e.data || {};
    if (m.type === 'progress') {
      S.state = 'downloading'; S.loaded = m.loaded; S.total = m.total;
      if (m.total && m.loaded >= m.total) { S.state = 'starting'; if (m.device === 'webgpu') armWatchdog(); }
      emit();
    } else if (m.type === 'ready') {
      if (watchdog) { clearTimeout(watchdog); watchdog = null; }
      S.state = 'ready'; S.device = m.device || ''; S.message = ''; emit();
      if (readyResolve) readyResolve();
    } else if (m.type === 'audio') {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (w) w.resolve(m);
    } else if (m.type === 'error') {
      if (m.id == null) {
        S.state = 'error'; S.message = m.message || 'The natural voice could not load.'; emit();
        readyPromise = null;
        waiting.forEach((w) => w.reject(new Error(S.message)));
        waiting.clear();
        return;
      }
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (w) w.reject(new Error(m.message || 'error'));
    }
  };
  worker.onerror = (e) => {
    S.state = 'error'; S.message = (e && e.message) || 'The natural voice could not start.'; emit();
    waiting.forEach((w) => w.reject(new Error(S.message)));
    waiting.clear();
    worker = null; readyPromise = null;
  };
  return worker;
}

/** Download (first time) and start the voice. Resolves when it can speak. */
export function naturalEnsure() {
  if (S.state === 'ready') return Promise.resolve();
  if (!readyPromise) {
    readyPromise = new Promise((res) => { readyResolve = res; });
    if (S.state !== 'downloading') { S.state = 'starting'; S.message = ''; emit(); }
    getWorker().postMessage({ type: 'load', device: forcedDevice() || undefined });
  }
  return readyPromise;
}

// ---------- names: exact pronunciations for the names in this text ----------
function namesFor(text) {
  const map = pronounceMap();
  if (!map) return {};
  const out = {};
  const words = String(text).match(/[A-Za-z]+/g) || [];
  words.forEach((w) => {
    if (out[w] || !map.has(w)) return;
    out[w] = spellingToIpa(map.get(w), w);
  });
  return out;
}

// ---------- making audio (with a small cache so the next verse is ready in time) ----------
const made = new Map();   // key -> Promise<{ audio, rate }>
const MAX_MADE = 24;
function keyOf(text, voice, speed) { return voice + '|' + speed + '|' + text; }

// v7.39.1: when the graphics chip fails, is silent, or takes too long, move to the processor and try again.
let switching = null;
function switchToProcessor(why) {
  if (switching) return switching;
  try { localStorage.setItem(DEVICE_KEY, 'wasm'); } catch (_) {}
  try { worker && worker.terminate(); } catch (_) {}
  worker = null; readyPromise = null; readyResolve = null;
  waiting.forEach((w) => w.reject(new Error('restarting')));
  waiting.clear();
  made.clear();
  S.state = 'starting'; S.device = '';
  S.message = 'The graphics chip could not make speech here (' + why + '), so the voice now uses the processor.';
  emit();
  switching = naturalEnsure().finally(() => { switching = null; });
  return switching;
}

/** Use the graphics chip when it works ('') or always the processor ('wasm'). Restarts the voice. */
export function naturalSetDevice(dev) {
  try { if (dev === 'wasm') localStorage.setItem(DEVICE_KEY, 'wasm'); else localStorage.removeItem(DEVICE_KEY); } catch (_) {}
  try { worker && worker.terminate(); } catch (_) {}
  worker = null; readyPromise = null; readyResolve = null;
  waiting.forEach((w) => w.reject(new Error('restarting')));
  waiting.clear(); made.clear();
  S.state = 'idle'; S.device = ''; S.lastSpeed = 0; S.message = ''; emit();
}
export function naturalDeviceSetting() { return forcedDevice() === 'wasm' ? 'wasm' : ''; }

function makeOnce(text, voice, speed, extraNames) {
  return naturalEnsure().then(() => new Promise((resolve, reject) => {
    const id = nextId++;
    const t0 = performance.now();
    const onGpu = S.device === 'webgpu';
    // The graphics chip should take seconds; a minute means it is stuck.
    const timer = onGpu ? setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); const e = new Error('it took too long'); e.onGpu = true; reject(e); } }, 60000) : null;
    waiting.set(id, {
      resolve: (m) => {
        if (timer) clearTimeout(timer);
        const secs = m.audio.length / m.rate;
        S.lastSpeed = secs / Math.max(0.001, (performance.now() - t0) / 1000);
        S.lastError = '';
        emit();
        resolve({ audio: m.audio, rate: m.rate, onGpu });
      },
      reject: (e) => { if (timer) clearTimeout(timer); e.onGpu = onGpu; reject(e); }
    });
    getWorker().postMessage({ type: 'speak', id, text, voice, speed, names: Object.assign(namesFor(text), extraNames || {}) });
  }));
}

export function naturalMake(text, voice, speed, extraNames) {
  const k = keyOf(text, voice, speed) + (extraNames ? '|' + JSON.stringify(extraNames) : '');
  if (made.has(k)) return made.get(k);
  const p = makeOnce(text, voice, speed, extraNames).catch((e) => {
    const msg = (e && e.message) || 'error';
    if ((e && e.onGpu) || msg === 'restarting') {
      return (msg === 'restarting' ? (switching || naturalEnsure()) : switchToProcessor(msg))
        .then(() => makeOnce(text, voice, speed, extraNames));
    }
    throw e;
  }).catch((e) => {
    S.lastError = (e && e.message) || 'error';
    emit();
    throw e;
  });
  made.set(k, p);
  p.catch(() => made.delete(k));
  while (made.size > MAX_MADE) made.delete(made.keys().next().value);
  return p;
}

/** Start making a later verse now, so it is ready when its turn comes. */
export function naturalPrefetch(text, voice, speed) {
  if (!text) return;
  naturalMake(text, voice, speed).catch(() => {});
}

// ---------- playing ----------
let ctx = null;
let current = null;   // { src, finish }

function audioCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** Speak text with a natural voice. Resolves { ok, err } like the device voices do. */
export function naturalSpeak(text, voice, { speed = 1, volume = 1, extraNames = null } = {}) {
  naturalCancel();
  const c = audioCtx();
  let cancelled = false;
  return new Promise((resolve) => {
    const finish = (ok, err) => { if (current && current.finish === finish) current = null; resolve({ ok, err }); };
    current = { src: null, finish, cancel: () => { cancelled = true; } };
    const mine = current;
    naturalMake(text, voice, speed, extraNames).then(({ audio, rate }) => {
      if (cancelled || current !== mine) return;
      const buf = c.createBuffer(1, audio.length, rate);
      buf.copyToChannel(audio, 0);
      const src = c.createBufferSource();
      src.buffer = buf;
      const gain = c.createGain();
      gain.gain.value = Math.max(0, Math.min(1, volume));
      src.connect(gain).connect(c.destination);
      mine.src = src;
      src.onended = () => { if (current === mine) finish(true); };
      src.start();
    }).catch((e) => { if (current === mine) finish(false, (e && e.message) || 'natural voice error'); });
  });
}

/** Stop at once (pause, stop, skip). */
export function naturalCancel() {
  const cur = current;
  if (!cur) return;
  current = null;
  try { cur.cancel(); } catch (_) {}
  if (cur.src) { try { cur.src.onended = null; cur.src.stop(); } catch (_) {} }
  cur.finish(true, 'canceled');
}

/** Say one name for the pronunciation list's ▶, with a spelling that is not saved yet. */
export function naturalSayName(word, spelling, voice, opts) {
  const extra = {};
  if (word && spelling) extra[word] = spellingToIpa(spelling, word);
  return naturalSpeak(word, voice, Object.assign({}, opts, { extraNames: extra }));
}

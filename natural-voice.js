/* natural-voice.js – Natural-sounding voices that run on this device. KJV Study PWA v7.39.0
   The Kokoro voice model (Apache-2.0, about 90–330 MB, downloaded once from Hugging Face and then
   kept by the browser) runs in a background worker (vendor/kokoro-worker.js), so reading never freezes
   the app. Names are said from the pronunciation list as exact phonetic symbols (name-ipa.js).

   A natural voice is chosen like any other: its saved name is "natural:<voice id>".
*/
import { spellingToIpa } from './name-ipa.js';
import { pronounceMap } from './pronounce.js';

export const NATURAL_PREFIX = 'natural:';
// v7.40.0: Piper voices (p_…) are about 10 times lighter than Kokoro and keep up with reading on everyday
// Chromebooks; each is one ~63 MB download. The Kokoro voices sound richer but need a fast computer.
export const NATURAL_VOICES = [
  { id: 'p_ryan', label: 'Ryan (American man)', fast: true },
  { id: 'p_joe', label: 'Joe (American man)', fast: true },
  { id: 'p_lessac', label: 'Linda (American woman)', fast: true },
  { id: 'p_amy', label: 'Amy (American woman)', fast: true },
  { id: 'p_alan', label: 'Alan (British man)', fast: true },
  { id: 'p_cori', label: 'Cori (British woman)', fast: true },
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

export function isFastNatural(id) { return /^p_/.test(String(id || '')); }
function engineOf(voice) { return isFastNatural(voice) ? voice : 'kokoro'; }
export function isNaturalName(name) { return typeof name === 'string' && name.indexOf(NATURAL_PREFIX) === 0; }
export function naturalId(name) { return isNaturalName(name) ? name.slice(NATURAL_PREFIX.length) : ''; }
export function naturalLabel(name) {
  const v = NATURAL_VOICES.find((x) => x.id === naturalId(name));
  return v ? (v.fast ? 'Natural · ' : 'Natural HD · ') + v.label : name;
}
export function naturalSupported() {
  return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' &&
    typeof (window.AudioContext || window.webkitAudioContext) !== 'undefined';
}

// ---------- status (for the settings panel) ----------
const S = { state: 'idle', loaded: 0, total: 0, message: '', device: '', threads: 1, listeners: new Set(), lastSpeed: 0, speedAvg: 0, secsPerChar: 0, lastError: '' };
export const naturalStatus = S;
export function onNaturalStatus(fn) { S.listeners.add(fn); return () => S.listeners.delete(fn); }
function emit() { S.listeners.forEach((fn) => { try { fn(S); } catch (_) {} }); }

// ---------- the worker ----------
let worker = null;
let nextId = 1;
const waiting = new Map();   // id -> { resolve, reject }
const ready = new Set();       // engines that can speak now: 'kokoro' or a Piper voice id
const readyWait = new Map();   // engine -> { promise, resolve }
let curEngine = '';
const stats = {};              // engine -> speed numbers (each engine has its own speed)
function useEngine(key) {
  if (curEngine === key) return;
  if (curEngine) stats[curEngine] = { lastSpeed: S.lastSpeed, speedAvg: S.speedAvg, secsPerChar: S.secsPerChar, device: S.device };
  const st = stats[key] || {};
  S.lastSpeed = st.lastSpeed || 0; S.speedAvg = st.speedAvg || 0; S.secsPerChar = st.secsPerChar || 0;
  S.device = key === 'kokoro' ? (st.device || '') : 'wasm';
  curEngine = key;
}
function resetEngines() {
  ready.clear();
  readyWait.forEach((w) => w.reject && w.reject(new Error('restarting')));
  readyWait.clear();
}
let watchdog = null;
// v7.39.2: 'wasm' (processor, the default) or 'webgpu' (graphics chip, chosen in settings).
const DEVICE_KEY = 'kjv-natural-device-v2';
function forcedDevice() { try { return localStorage.getItem(DEVICE_KEY) === 'webgpu' ? 'webgpu' : 'wasm'; } catch (_) { return 'wasm'; } }

// If the graphics chip has not started two minutes after the download, start again on the processor.
function armWatchdog() {
  if (watchdog || forcedDevice() !== 'webgpu') return;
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
      const key = m.engine === 'piper' ? m.voice : 'kokoro';
      ready.add(key);
      S.threads = m.threads || 1;
      if (key === curEngine) { S.state = 'ready'; S.device = m.device || ''; S.message = ''; }
      emit();
      const w = readyWait.get(key);
      readyWait.delete(key);
      if (w) w.resolve();
    } else if (m.type === 'audio') {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (w) w.resolve(m);
    } else if (m.type === 'error') {
      if (m.id == null) {
        S.state = 'error'; S.message = m.message || 'The natural voice could not load.'; emit();
        readyWait.forEach((w) => w.reject(new Error(S.message)));
        readyWait.clear();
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
    worker = null; resetEngines();
  };
  return worker;
}

/** Download (first time) and start the voice. Resolves when it can speak. */
export function naturalEnsure(voice) {
  const key = engineOf(voice);
  useEngine(key);
  if (ready.has(key)) {
    if (S.state !== 'ready') { S.state = 'ready'; S.message = ''; emit(); }
    return Promise.resolve();
  }
  let w = readyWait.get(key);
  if (!w) {
    w = {};
    w.promise = new Promise((res, rej) => { w.resolve = res; w.reject = rej; });
    readyWait.set(key, w);
    S.state = 'starting'; S.message = ''; S.loaded = 0; S.total = 0; emit();
    getWorker().postMessage({ type: 'load', device: key === 'kokoro' ? forcedDevice() : key });
  } else if (S.state === 'ready') { S.state = 'starting'; emit(); }
  return w.promise;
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

// ---------- making audio ----------
// v7.39.3: one verse at a time, in reading order (several at once only slowed each other down).
// Made verses are kept (up to about 150 MB of sound) so pausing, going back and resuming are instant.
const made = new Map();   // key -> { promise, done, secs, bytes, job }
let madeBytes = 0;
const MAX_BYTES = 150 * 1048576;
const queue = [];          // jobs waiting their turn
let busy = false;
function keyOf(text, voice, speed) { return voice + '|' + speed + '|' + text; }

// v7.39.1: when the graphics chip fails, is silent, or takes too long, move to the processor and try again.
let switching = null;
function switchToProcessor(why) {
  if (switching) return switching;
  try { localStorage.setItem(DEVICE_KEY, 'wasm'); } catch (_) {}
  try { worker && worker.terminate(); } catch (_) {}
  worker = null; resetEngines();
  waiting.forEach((w) => w.reject(new Error('restarting')));
  waiting.clear();
  S.state = 'starting'; S.device = '';
  S.message = 'The graphics chip could not make speech here (' + why + '), so the voice is back on the processor.';
  emit();
  switching = naturalEnsure('kokoro').finally(() => { switching = null; });
  return switching;
}

/** 'wasm' (processor) or 'webgpu' (graphics chip). Restarts the voice. */
export function naturalSetDevice(dev) {
  try { localStorage.setItem(DEVICE_KEY, dev === 'webgpu' ? 'webgpu' : 'wasm'); } catch (_) {}
  try { worker && worker.terminate(); } catch (_) {}
  worker = null; resetEngines();
  waiting.forEach((w) => w.reject(new Error('restarting')));
  waiting.clear();
  naturalDropQueued(); made.clear(); madeBytes = 0;
  S.state = 'idle'; S.device = ''; S.lastSpeed = 0; S.message = ''; emit();
}
export function naturalDeviceSetting() { return forcedDevice(); }

function makeOnce(text, voice, speed, extraNames) {
  return naturalEnsure(voice).then(() => new Promise((resolve, reject) => {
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
        // Seconds of sound per character, to guess how long verses not made yet will be.
        if (text.length > 20) S.secsPerChar = S.secsPerChar ? S.secsPerChar * 0.7 + (secs / text.length) * 0.3 : secs / text.length;
        S.speedAvg = S.speedAvg ? S.speedAvg * 0.7 + S.lastSpeed * 0.3 : S.lastSpeed;
        S.lastError = '';
        emit();
        resolve({ audio: m.audio, rate: m.rate, onGpu });
      },
      reject: (e) => { if (timer) clearTimeout(timer); e.onGpu = onGpu; reject(e); }
    });
    getWorker().postMessage({ type: 'speak', id, text, voice, speed, names: Object.assign(namesFor(text), extraNames || {}) });
  }));
}

function runJob(job) {
  return makeOnce(job.text, job.voice, job.speed, job.extra).catch((e) => {
    const msg = (e && e.message) || 'error';
    if ((e && e.onGpu) || msg === 'restarting') {
      return (msg === 'restarting' ? (switching || naturalEnsure(job.voice)) : switchToProcessor(msg))
        .then(() => makeOnce(job.text, job.voice, job.speed, job.extra));
    }
    throw e;
  });
}

function pump() {
  if (busy || !queue.length) return;
  const job = queue.shift();
  busy = true;
  job.running = true;
  runJob(job).then(job.resolve, job.reject).finally(() => { busy = false; pump(); });
}

function evict() {
  for (const [k, e] of made) {
    if (madeBytes <= MAX_BYTES) break;
    if (!e.done) continue;
    made.delete(k);
    madeBytes -= e.bytes;
  }
}

/** Make (or reuse) the sound for a text. urgent: needed now, so it goes to the front of the line. */
export function naturalMake(text, voice, speed, extraNames, urgent) {
  const k = keyOf(text, voice, speed) + (extraNames ? '|' + JSON.stringify(extraNames) : '');
  const have = made.get(k);
  if (have) {
    if (urgent && have.job && !have.job.running) {
      const i = queue.indexOf(have.job);
      if (i > 0) { queue.splice(i, 1); queue.unshift(have.job); }
    }
    return have.promise;
  }
  const entry = { promise: null, done: false, secs: 0, bytes: 0, job: null };
  entry.promise = new Promise((resolve, reject) => {
    const job = { text, voice, speed, extra: extraNames, resolve, reject, running: false };
    entry.job = job;
    if (urgent) queue.unshift(job); else queue.push(job);
  }).then((r) => {
    entry.done = true; entry.job = null;
    entry.secs = r.audio.length / r.rate;
    entry.bytes = r.audio.length * 4;
    madeBytes += entry.bytes;
    S.lastError = '';
    evict();
    return r;
  }, (e) => {
    made.delete(k);
    const msg = (e && e.message) || 'error';
    if (msg !== 'dropped' && msg !== 'restarting') { S.lastError = msg; emit(); }
    throw e;
  });
  made.set(k, entry);
  pump();
  return entry.promise;
}

/** Put a later verse in line, so it is ready when its turn comes. */
export function naturalPrefetch(text, voice, speed) {
  if (!text) return;
  naturalMake(text, voice, speed).catch(() => {});
}

/** Forget verses still waiting in line (after a pause, a stop or a jump). The one being made finishes. */
export function naturalDropQueued() {
  while (queue.length) {
    const job = queue.pop();
    job.reject(new Error('dropped'));
  }
}

/** Seconds of sound for a text if it is made already, else 0. */
export function naturalMadeSecs(text, voice, speed) {
  const e = made.get(keyOf(text, voice, speed));
  return e && e.done ? e.secs : 0;
}

/** Seconds of sound made per second of work (average), or 0 before the first verse. */
export function naturalSpeed() { return S.speedAvg || 0; }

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
    naturalMake(text, voice, speed, extraNames, true).then(({ audio, rate }) => {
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

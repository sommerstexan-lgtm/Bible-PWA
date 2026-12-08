/* Source of vendor/kokoro-worker.js (built with esbuild). KJV Study PWA v7.39.0
   Runs the natural voice (Kokoro, Apache-2.0) off the page so reading never freezes the app.
   Messages in:  { type: 'load' }  |  { type: 'speak', id, text, voice, speed, names: { Word: ipa } }
   Messages out: { type: 'progress', loaded, total, file } | { type: 'ready', threads } |
                 { type: 'audio', id, audio: Float32Array, rate } | { type: 'error', id, message } */
import { KokoroTTS } from 'kokoro-js';
import { env } from '@huggingface/transformers';
import { phonemize } from 'phonemizer';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const here = new URL('./', self.location.href).href;
env.backends.onnx.wasm.wasmPaths = here;
const threads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (self.navigator && navigator.hardwareConcurrency) || 2)) : 1;
env.backends.onnx.wasm.numThreads = threads;

let tts = null;
let loading = null;
const files = {};

// A graphics chip (WebGPU) is many times faster than the processor; use it when the device has one.
async function pickDevice() {
  try {
    if (self.navigator && navigator.gpu) {
      const a = await navigator.gpu.requestAdapter();
      if (a) return 'webgpu';
    }
  } catch (_) {}
  return 'wasm';
}
let device = 'wasm';

function fromPretrained(dev) {
  // WebGPU runs the full model (about 330 MB); the processor runs the compact one (about 90 MB).
  return KokoroTTS.from_pretrained(MODEL, {
      dtype: dev === 'webgpu' ? 'fp32' : 'q8',
      device: dev,
      progress_callback: (p) => {
        if (p && p.status === 'progress' && p.file) {
          files[p.file] = { loaded: p.loaded || 0, total: p.total || 0 };
          let loaded = 0, total = 0;
          Object.values(files).forEach((f) => { loaded += f.loaded; total += f.total; });
          self.postMessage({ type: 'progress', loaded, total, file: p.file, device });
        }
      }
    });
}

function load(force) {
  if (tts) return Promise.resolve(tts);
  if (!loading) {
    // v7.39.2: the processor is the default; it gives the same sound on every device. The graphics chip
    // is used only when chosen in settings, because on some chips this model comes out as static.
    loading = (force === 'webgpu' ? pickDevice() : Promise.resolve('wasm'))
      .then((dev) => { device = dev; return fromPretrained(dev); })
      .catch((e) => {
        if (device !== 'webgpu') throw e;
        device = 'wasm';                         // the graphics chip failed: fall back to the processor
        return fromPretrained('wasm');
      })
      .then((t) => { tts = t; self.postMessage({ type: 'ready', threads, device }); return t; })
      .catch((e) => { loading = null; throw e; });
  }
  return loading;
}

// Same punctuation split the Kokoro library uses, so pauses fall in the same places.
const PUNCT = /(\s*[;:,.!?¡¿—…"«»“”(){}\[\]]+\s*)+/g;

/** Text -> phonemes; listed names use their exact pronunciation, everything else espeak-ng's. */
async function toPhonemes(text, names, lang) {
  const pieces = [];
  let last = 0;
  for (const m of text.matchAll(PUNCT)) {
    if (m.index > last) pieces.push([false, text.slice(last, m.index)]);
    pieces.push([true, m[0]]);
    last = m.index + m[0].length;
  }
  if (last < text.length) pieces.push([false, text.slice(last)]);
  const out = [];
  for (const [isPunct, t] of pieces) {
    if (isPunct) { out.push(t); continue; }
    const words = t.trim().split(/\s+/).filter(Boolean);
    const seg = [];
    let buf = [];
    const flush = async () => {
      if (!buf.length) return;
      seg.push((await phonemize(buf.join(' '), lang)).join(' '));
      buf = [];
    };
    for (const w of words) {
      const m = w.match(/^([A-Za-z]+)(['’]s)?$/);
      const ipa = m && names && names[m[1]];
      if (ipa) { await flush(); seg.push(ipa + (m[2] ? 'z' : '')); } else buf.push(w);
    }
    await flush();
    out.push(seg.join(' '));
  }
  return out.join('')
    .replace(/ʲ/g, 'j').replace(/r/g, 'ɹ').replace(/x/g, 'k').replace(/ɬ/g, 'l')
    .replace(/ z(?=[;:,.!?¡¿—…"«»“” ]|$)/g, 'z')
    .trim();
}

/** Long verses are cut at punctuation so no piece passes the model's limit (510 symbols). */
function chunks(ph, max = 380) {
  if (ph.length <= max) return [ph];
  const parts = ph.split(/(?<=[.;:!?,])\s+/);
  const out = [];
  let cur = '';
  for (const p of parts) {
    if (cur && (cur + ' ' + p).length > max) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p;
  }
  if (cur) out.push(cur);
  // A single clause still too long: cut between words.
  return out.flatMap((c) => {
    if (c.length <= max) return [c];
    const w = c.split(' ');
    const r = [];
    let s = '';
    w.forEach((x) => { if (s && (s + ' ' + x).length > max) { r.push(s); s = x; } else s = s ? s + ' ' + x : x; });
    if (s) r.push(s);
    return r;
  });
}

self.onmessage = async (e) => {
  const m = e.data || {};
  if (m.type === 'load') {
    try { await load(m.device); } catch (err) { self.postMessage({ type: 'error', id: null, message: String(err && err.message || err) }); }
    return;
  }
  if (m.type !== 'speak') return;
  try {
    const t = await load();
    const voice = m.voice || 'af_heart';
    const ph = await toPhonemes(String(m.text || ''), m.names || {}, voice[0] === 'b' ? 'en' : 'en-us');
    const pieces = [];
    let rate = 24000;
    for (const c of chunks(ph)) {
      const { input_ids } = t.tokenizer(c, { truncation: true });
      const a = await t.generate_from_ids(input_ids, { voice, speed: m.speed || 1 });
      rate = a.sampling_rate;
      pieces.push(a.audio);
    }
    const len = pieces.reduce((n, p) => n + p.length, 0);
    const audio = new Float32Array(len);
    let o = 0;
    pieces.forEach((p) => { audio.set(p, o); o += p.length; });
    // v7.39.1: some graphics chips give back silence or broken numbers instead of speech. Say so.
    let peak = 0;
    for (let i = 0; i < audio.length; i += 7) {
      const v = audio[i];
      if (!Number.isFinite(v)) { peak = -1; break; }
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
    }
    if (!audio.length || peak < 0.0005) throw new Error(peak < 0 ? 'the voice gave broken sound' : 'the voice gave only silence');
    // v7.39.2: static, not speech. Speech crosses zero about 0.1 times per loud sample; static about 0.5.
    let loud = 0, cross = 0;
    for (let i = 1; i < audio.length; i++) {
      const a = audio[i - 1], b = audio[i];
      if ((a < 0 ? -a : a) > 0.01 || (b < 0 ? -b : b) > 0.01) { loud++; if ((a < 0) !== (b < 0)) cross++; }
    }
    if (loud > 2400 && cross / loud > 0.3) throw new Error('the voice gave static instead of speech');
    self.postMessage({ type: 'audio', id: m.id, audio, rate, phonemes: ph, device }, [audio.buffer]);
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) });
  }
};

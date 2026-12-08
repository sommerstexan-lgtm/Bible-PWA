/* narrator.js – One narrator for the whole app. KJV Study PWA v7.0.52
   Plays a list of segments (verses and short spoken markers) with the device's speech voices.
   Every place that reads aloud (the toolbar Listen button, a verse, a book, a typed list,
   chains, Chapter study) builds a list and hands it here, so pause, skip, voice, speed and
   the keep-the-screen-on lock work the same everywhere.

   A segment: {
     text,             what is spoken
     voice,            'main' (Scripture and markers) or 'note' (your notes and explanations)
     unit,             skip unit: ◀◀ / ▶▶ move between units (a verse, or a chain hop)
     verseKey,         book.chapter.verse when the segment is a verse (for the outline in the text)
     hopVerse,         true when this verse is the chain hop itself (stronger outline)
     label,            short "where you are" text for the player
     meta              anything the caller wants back in onSegment
   }
   The engine never picks a voice by itself: with no reading voice chosen it reports that and waits.
*/

import { applyPronounce } from './pronounce.js';
import { isNaturalName, naturalId, naturalLabel, naturalSupported, naturalSpeak, naturalCancel, naturalPrefetch } from './natural-voice.js';

export const NARR_KEYS = {
  voice: 'kjv-narrator-voice',           // reading voice (same key as the v7.0.39 Chapter study narrator)
  noteVoice: 'kjv-narrator-note-voice',  // voice for your notes and chain explanations
  volume: 'kjv-narrator-volume',
  rate: 'kjv-narrator-rate',
  order: 'kjv-narrator-order',           // 'structure' | 'text'
  chapterNames: 'kjv-narrator-chapter-names',
  sectionMarks: 'kjv-narrator-section-marks',
  splitContext: 'kjv-narrator-split-context', // read the rest of a split verse (13a/13b) for context
  chainTitle: 'kjv-narrator-chain-title',
  chainExpl: 'kjv-narrator-chain-expl',
  hopNotes: 'kjv-narrator-hop-notes',
  hopContext: 'kjv-narrator-hop-context' // 'section' | 'verse'
};

const DEFAULTS = {
  order: 'structure',
  chapterNames: '1',
  sectionMarks: '1',
  splitContext: '1',
  chainTitle: '1',
  chainExpl: '0',
  hopNotes: '1',
  hopContext: 'section',
  rate: '1',
  volume: '1'
};

export function narrGet(name) {
  const key = NARR_KEYS[name] || name;
  let v = '';
  try { v = localStorage.getItem(key) || ''; } catch (_) { v = ''; }
  if (v === '' && name in DEFAULTS) return DEFAULTS[name];
  return v;
}
export function narrSet(name, value) {
  const key = NARR_KEYS[name] || name;
  try { localStorage.setItem(key, String(value)); } catch (_) {}
}
export function narrOn(name) {
  return narrGet(name) === '1';
}

// ---------- Words the voice should say well ----------

/** "1 John" -> "First John". Psalms chapter -> "Psalm 23". */
export function spokenBookName(name, forChapter) {
  let s = String(name || '').trim();
  s = s.replace(/^1 /, 'First ').replace(/^2 /, 'Second ').replace(/^3 /, 'Third ');
  if (forChapter && s === 'Psalms') s = 'Psalm';
  return s;
}

/** "John, chapter 4." / "Psalm 23." */
export function spokenChapter(name, chapter) {
  if (name === 'Psalms') return 'Psalm ' + chapter + '.';
  return spokenBookName(name) + ', chapter ' + chapter + '.';
}

/** "Hebrews, chapter 11, verse 17." */
export function spokenVerseRef(name, chapter, verse) {
  if (name === 'Psalms') return 'Psalm ' + chapter + ', verse ' + verse + '.';
  return spokenBookName(name) + ', chapter ' + chapter + ', verse ' + verse + '.';
}

/** "A′" -> "A prime", "B″" -> "B double prime", "D′/G′" -> "D prime and G prime". */
export function spokenLabel(label) {
  return String(label || '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      // v7.7.0: a subsection label "D′.2" is said "D prime, part 2".
      const sub = p.match(/^(.*?)\.(\d+)$/);
      const base = sub ? sub[1] : p;
      const said = base
        .replace(/(?:″|′′)$/, ' double prime')
        .replace(/′$/, ' prime')
        .replace(/['’]$/, ' prime');
      return sub ? said + ', part ' + sub[2] : said;
    })
    .join(' and ');
}

/** Clean verse text for speech: no ¶, words in capitals (LORD, GOD) read as words, not letters,
    and names said the way your pronunciation list says them. */
export function speechText(text, raw) {
  const clean = String(text || '')
    .replace(/[¶]/g, '')
    .replace(/\b([A-Z])([A-Z]+)\b/g, (m, a, b) => (m === 'I' ? m : a + b.toLowerCase()))
    .replace(/\s+/g, ' ')
    .trim();
  // v7.38.0: names said from your pronunciation list. raw (v7.39.0): the natural voice takes
  // the names as exact phonetic symbols instead, so it gets the plain text.
  return raw ? clean : applyPronounce(clean);
}

// ---------- The engine ----------

export function createNarrator() {
  const synth = (typeof window !== 'undefined' && window.speechSynthesis) || null;
  const E = {
    list: [],
    idx: 0,
    state: 'idle',      // 'idle' | 'playing' | 'paused' | 'done'
    runId: 0,
    opts: null,         // { title, source, onSegment, onEnd, onStop, ... } from the caller
    message: '',        // last message for the player (error, skipped hops, paused because hidden)
    segStartedAt: 0,
    listeners: new Set()
  };
  let wakeLock = null;

  E.hasSpeech = () => !!synth || naturalSupported();
  E.voices = () => (synth ? (synth.getVoices() || []) : []);
  // v7.39.0: a natural voice ("natural:af_heart") runs in the app itself, not the device.
  E.findVoice = (name) => {
    if (!name) return null;
    if (isNaturalName(name)) return naturalSupported() ? { name, natural: naturalId(name), lang: 'en-US', label: naturalLabel(name) } : null;
    return E.voices().find((v) => v.name === name) || null;
  };
  function cancelAll() {
    if (synth) synth.cancel();
    naturalCancel();
  }
  E.current = () => (E.list[E.idx] || null);
  E.onChange = (fn) => { E.listeners.add(fn); return () => E.listeners.delete(fn); };
  function emit() { E.listeners.forEach((fn) => { try { fn(E); } catch (_) {} }); }
  E.emit = emit;

  // ----- keep the screen on while reading -----
  async function lockScreen() {
    if (wakeLock || !('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (_) { wakeLock = null; }
  }
  function unlockScreen() {
    if (!wakeLock) return;
    try { wakeLock.release(); } catch (_) {}
    wakeLock = null;
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      // The lock is dropped by the browser when the page is hidden; take it again on return.
      if (document.visibilityState === 'visible' && E.state === 'playing') lockScreen();
    });
  }

  // ----- voices: the reading voice is required; the notes voice falls back to it -----
  E.readingVoice = () => E.findVoice(narrGet('voice'));
  E.noteVoice = () => E.findVoice(narrGet('noteVoice'));
  E.voiceProblem = () => {
    const name = narrGet('voice');
    if (isNaturalName(name)) return naturalSupported() ? '' : 'This browser cannot run the natural voices. Tap ⚙ and pick another voice.';
    if (!synth) return 'This device has no speech voices, so the narrator cannot read.';
    if (!name) return 'No reading voice chosen yet. Tap ⚙ and pick one. It stays your default until you change it.';
    if (!E.voices().length) return '';  // voices still loading; checked again at play time
    if (!E.readingVoice()) return 'Your reading voice “' + name + '” is not on this device. Tap ⚙ and pick another. The narrator never switches voices on its own.';
    return '';
  };

  function speakOne(seg) {
    return new Promise((resolve) => {
      let finished = false;
      let keep = null;
      const fin = (ok, err) => {
        if (finished) return;
        finished = true;
        if (keep) clearInterval(keep);
        resolve({ ok, err });
      };
      const main = E.readingVoice();
      const voice = seg.voice === 'note' ? (E.noteVoice() || main) : main;
      const rateN = parseFloat(narrGet('rate'));
      const volN = parseFloat(narrGet('volume'));
      if (voice && voice.natural) {
        naturalSpeak(speechText(seg.text, true), voice.natural, {
          speed: isNaN(rateN) ? 1 : Math.max(0.5, Math.min(2, rateN)),
          volume: isNaN(volN) ? 1 : Math.max(0, Math.min(1, volN))
        }).then((r) => fin(r.ok, r.err));
        return;
      }
      if (!synth) { fin(false, 'no device voice'); return; }
      const u = new SpeechSynthesisUtterance(speechText(seg.text));
      if (voice) {
        u.voice = voice;
        if (voice.lang) u.lang = voice.lang;
      }
      const vol = parseFloat(narrGet('volume'));
      u.volume = isNaN(vol) ? 1 : Math.max(0, Math.min(1, vol));
      const rate = parseFloat(narrGet('rate'));
      u.rate = isNaN(rate) ? 1 : Math.max(0.5, Math.min(2, rate));
      u.onend = () => fin(true);
      u.onerror = (e) => {
        const code = e && e.error;
        fin(code === 'interrupted' || code === 'canceled', code || 'error');
      };
      synth.speak(u);
      // Desktop Chrome goes silent on speech longer than about 15 seconds; a pause/resume keeps it going.
      if (!/Android|iPhone|iPad/i.test(navigator.userAgent)) {
        keep = setInterval(() => {
          if (!synth.speaking) return;
          synth.pause();
          synth.resume();
        }, 10000);
      }
    });
  }

  // v7.39.0: while one verse plays, the natural voice prepares the next two.
  function prefetchAfter(i) {
    const main = E.readingVoice();
    const note = E.noteVoice() || main;
    const rateN = parseFloat(narrGet('rate'));
    const speed = isNaN(rateN) ? 1 : Math.max(0.5, Math.min(2, rateN));
    let n = 0;
    for (let j = i + 1; j < E.list.length && n < 2; j++) {
      const seg = E.list[j];
      if (!seg || !seg.text) continue;
      const v = seg.voice === 'note' ? note : main;
      if (v && v.natural) naturalPrefetch(speechText(seg.text, true), v.natural, speed);
      n++;
    }
  }

  async function runFrom(start) {
    const id = ++E.runId;
    naturalCancel();
    if (synth && (synth.speaking || synth.pending)) {
      synth.cancel();
      await new Promise((r) => setTimeout(r, 60));
      if (id !== E.runId) return;
    }
    E.state = 'playing';
    E.message = '';
    lockScreen();
    for (let i = start; i < E.list.length; i++) {
      if (id !== E.runId) return;
      E.idx = i;
      E.segStartedAt = Date.now();
      const seg = E.list[i];
      if (E.opts && typeof E.opts.onSegment === 'function') {
        try { E.opts.onSegment(seg, i); } catch (_) {}
      }
      emit();
      if (!seg.text) continue;
      prefetchAfter(i);
      const res = await speakOne(seg);
      if (id !== E.runId) return;
      if (typeof document !== 'undefined' && document.hidden) {
        // Phones stop speech when the screen locks or another app comes up. Hold the place.
        E.state = 'paused';
        E.message = 'Paused: the screen locked or the app was hidden. Tap ▶ to go on from here.';
        unlockScreen();
        emit();
        return;
      }
      if (!res.ok) {
        E.state = 'paused';
        E.message = 'The voice stopped with an error (' + res.err + '). Tap ▶ to try again from here, or pick another voice in ⚙.';
        unlockScreen();
        if (E.opts && typeof E.opts.onStop === 'function') { try { E.opts.onStop('error', seg); } catch (_) {} }
        emit();
        return;
      }
    }
    if (id !== E.runId) return;
    E.state = 'done';
    unlockScreen();
    if (E.opts && typeof E.opts.onEnd === 'function') { try { E.opts.onEnd(); } catch (_) {} }
    emit();
  }

  /** Start a new list. Returns '' when it started, or the reason it could not. */
  E.play = (list, opts) => {
    const problem = E.voiceProblem();
    if (problem) {
      E.message = problem;
      emit();
      return problem;
    }
    if (E.voices().length && !E.readingVoice()) {
      E.message = E.voiceProblem() || 'Pick a reading voice in ⚙.';
      emit();
      return E.message;
    }
    const prev = E.opts;
    if (prev && prev !== opts && E.state !== 'idle' && typeof prev.onStop === 'function') {
      try { prev.onStop('replaced'); } catch (_) {}
    }
    E.list = Array.isArray(list) ? list : [];
    E.opts = opts || {};
    E.idx = Math.max(0, Math.min(E.list.length - 1, (opts && opts.startIdx) || 0));
    if (!E.list.length) {
      E.state = 'idle';
      E.message = 'Nothing to read.';
      emit();
      return E.message;
    }
    if (opts && opts.startPaused) {
      E.runId++;
      cancelAll();
      E.state = 'paused';
      E.message = '';
      unlockScreen();
      if (typeof E.opts.onSegment === 'function') { try { E.opts.onSegment(E.list[E.idx], E.idx); } catch (_) {} }
      emit();
      return '';
    }
    runFrom(E.idx);
    return '';
  };

  E.pause = () => {
    if (E.state !== 'playing') return;
    E.runId++;
    cancelAll();
    E.state = 'paused';
    E.message = '';
    unlockScreen();
    emit();
  };

  E.resume = () => {
    if (E.state !== 'paused' && E.state !== 'done') return;
    const problem = E.voiceProblem();
    if (problem) { E.message = problem; emit(); return; }
    const from = E.state === 'done' ? 0 : unitStart(E.idx);
    runFrom(from);
  };

  E.toggle = () => {
    if (E.state === 'playing') E.pause();
    else E.resume();
  };

  function unitStart(i) {
    const u = E.list[i] ? E.list[i].unit : 0;
    let j = i;
    while (j > 0 && E.list[j - 1].unit === u) j--;
    return j;
  }
  function jumpTo(i) {
    if (!E.list.length) return;
    i = Math.max(0, Math.min(E.list.length - 1, i));
    if (E.state === 'playing') runFrom(i);
    else {
      E.idx = i;
      E.segStartedAt = Date.now();
      if (E.state === 'done') E.state = 'paused';
      if (E.opts && typeof E.opts.onSegment === 'function') { try { E.opts.onSegment(E.list[i], i); } catch (_) {} }
      emit();
    }
  }

  /** ▶▶ next unit (verse, or chain hop). */
  E.next = () => {
    if (!E.list.length) return;
    const u = E.list[E.idx].unit;
    let j = E.idx;
    while (j < E.list.length && E.list[j].unit === u) j++;
    if (j >= E.list.length) return;
    jumpTo(j);
  };

  /** ◀◀ back to the start of this unit; a second tap within 3 seconds goes to the unit before. */
  E.prev = () => {
    if (!E.list.length) return;
    const s = unitStart(E.idx);
    const recent = Date.now() - E.segStartedAt < 3000;
    if (recent && E.idx === s && s > 0) jumpTo(unitStart(s - 1));
    else jumpTo(s);
  };

  /** Jump to the first segment of a verse (used when the order is switched mid-reading). */
  E.indexOfVerse = (key) => {
    const i = E.list.findIndex((s) => s.verseKey === key);
    return i < 0 ? -1 : unitStart(i);
  };

  E.stop = (why) => {
    const was = E.state;
    E.runId++;
    cancelAll();
    unlockScreen();
    const opts = E.opts;
    E.list = [];
    E.idx = 0;
    E.state = 'idle';
    E.opts = null;
    E.message = '';
    if (was !== 'idle' && opts && typeof opts.onStop === 'function') { try { opts.onStop(why || 'user'); } catch (_) {} }
    emit();
    return was !== 'idle';
  };

  E.unitCount = () => {
    const s = new Set();
    E.list.forEach((x) => s.add(x.unit));
    return s.size;
  };
  E.unitIndex = () => {
    const cur = E.current();
    if (!cur) return 0;
    const seen = [];
    for (let i = 0; i <= E.idx; i++) if (!seen.includes(E.list[i].unit)) seen.push(E.list[i].unit);
    return seen.length;
  };

  if (synth) {
    synth.getVoices();
    const onv = () => emit();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', onv);
    else synth.onvoiceschanged = onv;
  }
  return E;
}

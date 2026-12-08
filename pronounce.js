/* pronounce.js – How the narrator says names. KJV Study PWA v7.38.0
   Speech voices guess at Hebrew and Greek names, and Chrome's voices take no pronunciation hints.
   So just before a verse is spoken, each listed name is swapped for a sound-it-out spelling
   ("Jehoaddan" -> "jee-hoh-ad-un"). Only the voice hears it; the page never changes.

   The built-in list (pronounce-names-1/2/3.js) covers the KJV's harder names. Your own entries (Narrator ⚙ → Pronunciation) win:
   you can change any word, add new ones, or switch one off.
   Stored as { word: sayAs } in localStorage; sayAs '' means "switched off, say it as written".
*/

const STORE = 'kjv-narrator-pronounce';
const ON_KEY = 'kjv-narrator-pronounce-on';

import NAMES_1 from './pronounce-names-1.js';
import NAMES_2 from './pronounce-names-2.js';
import NAMES_3 from './pronounce-names-3.js';

// Words that are not names but voices still stumble on.
const EXTRA = 'cherubims=cher-uh-bimz seraphims=ser-uh-fimz ephod=ee-fod shittim=shit-im ' +
  // Names that slipped past a voice's dictionary even though they look familiar.
  'Lachish=lay-kish Hebron=hee-brun Haman=hay-mun Amos=ay-mus Dinah=dye-nuh Hagar=hay-gar Median=mee-dee-un ' +
  'Olivet=ol-ih-vet Jeremy=jair-uh-mee Tiberius=tye-beer-ee-us Salmon=sal-mun';

function parsePairs(text) {
  const out = {};
  String(text).split(/\s+/).forEach((pair) => {
    const i = pair.indexOf('=');
    if (i > 0) out[pair.slice(0, i)] = pair.slice(i + 1);
  });
  return out;
}

// Every KJV name a voice is likely to get wrong (about 3,000), in lower-case hyphenated syllables:
// capital letters can be spelled out letter by letter. Names voices already say well are left out.
export const STARTER_PRONOUNCE = Object.assign(parsePairs(NAMES_1), parsePairs(NAMES_2), parsePairs(NAMES_3), parsePairs(EXTRA));

let cache = null; // { map, re }

function readUser() {
  try {
    const o = JSON.parse(localStorage.getItem(STORE) || '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch (_) { return {}; }
}
function writeUser(o) {
  try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (_) {}
  cache = null;
}

export function pronounceOn() {
  try { return localStorage.getItem(ON_KEY) !== '0'; } catch (_) { return true; }
}
export function setPronounceOn(on) {
  try { localStorage.setItem(ON_KEY, on ? '1' : '0'); } catch (_) {}
}

/** Every word with what is said, where it came from, and whether it is switched off. */
export function pronounceList() {
  const user = readUser();
  const words = new Set([...Object.keys(STARTER_PRONOUNCE), ...Object.keys(user)]);
  return [...words].map((word) => {
    const mine = Object.prototype.hasOwnProperty.call(user, word);
    const say = mine ? String(user[word] || '') : STARTER_PRONOUNCE[word];
    return { word, say, starter: word in STARTER_PRONOUNCE, mine, off: mine && !user[word] };
  }).sort((a, b) => a.word.localeCompare(b.word));
}

/** Save how a word is said. An empty sayAs switches the word off. */
export function setPronounce(word, sayAs) {
  word = String(word || '').trim();
  if (!word) return;
  const user = readUser();
  user[word] = String(sayAs || '').trim();
  writeUser(user);
}
/** Forget my entry: a starter word goes back to the starter spelling, my own word is removed. */
export function resetPronounce(word) {
  const user = readUser();
  delete user[word];
  writeUser(user);
}
export function resetAllPronounce() { writeUser({}); }

function build() {
  const user = readUser();
  const map = new Map();
  Object.keys(STARTER_PRONOUNCE).forEach((w) => map.set(w, STARTER_PRONOUNCE[w]));
  Object.keys(user).forEach((w) => { if (user[w]) map.set(w, String(user[w])); else map.delete(w); });
  const keys = [...map.keys()].filter(Boolean).sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // Whole words only; "Ephraim's" keeps its 's. Not inside hyphenated words already respelled.
  const re = keys.length ? new RegExp('(^|[^A-Za-z\\-])(' + keys.join('|') + ")(?=$|[^A-Za-z\\-])", 'g') : null;
  cache = { map, re };
  return cache;
}

// v7.38.2: how the syllables are handed to the voice. Hyphens look like a word being spelled out
// ("a-t-h"), so some voices read the letters. Separate words ("ath uh lye uh") is the default.
const JOIN_KEY = 'kjv-narrator-pronounce-join';
export const JOIN_STYLES = { space: 'Separate words (ath uh lye uh)', hyphen: 'Hyphens (ath-uh-lye-uh)', joined: 'Run together (athuhlyeuh)' };
export function pronounceJoin() {
  let v = '';
  try { v = localStorage.getItem(JOIN_KEY) || ''; } catch (_) {}
  return v in JOIN_STYLES ? v : 'space';
}
export function setPronounceJoin(v) {
  try { localStorage.setItem(JOIN_KEY, v in JOIN_STYLES ? v : 'space'); } catch (_) {}
}
/** A spelling as the voice is given it: "ath-uh-lye-uh" -> "ath uh lye uh" (or as chosen). */
export function spokenSpelling(say) {
  const s = String(say || '');
  const j = pronounceJoin();
  if (j === 'hyphen') return s;
  return s.replace(/-/g, j === 'joined' ? '' : ' ');
}

/** Word -> spelling for every name in use (null when the list is switched off). For the natural voice. */
export function pronounceMap() {
  if (!pronounceOn()) return null;
  return (cache || build()).map;
}

/** Swap listed names for their sound-it-out spelling. */
export function applyPronounce(text) {
  const s = String(text || '');
  if (!pronounceOn()) return s;
  const c = cache || build();
  if (!c.re) return s;
  return s.replace(c.re, (m, pre, word) => pre + spokenSpelling(c.map.get(word)));
}

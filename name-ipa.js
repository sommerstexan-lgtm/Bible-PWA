/* name-ipa.js – Turns a sound-it-out spelling into exact phonetic symbols for the natural voice. KJV Study PWA v7.39.0
   "am-uh-zye-uh" -> "æmətsˈaɪə"-style IPA, the symbols the Kokoro voice reads.
   Syllables are split on hyphens. The stressed syllable is the one written in CAPITALS (am-uh-ZYE-uh);
   with none in capitals, the stress follows the traditional rule for Bible names:
   two syllables → the first; longer → the next-to-last if it is "heavy" (ends in a consonant or has a long vowel),
   otherwise the one before it. A long vowel straight before another vowel counts as light (EE-free-um, GIL-ee-ud),
   but the "eye" of -iah keeps the stress (am-uh-ZYE-uh). */

// Vowel spellings, longest first. [spelling, stressed IPA, unstressed IPA]
const VOWELS = [
  ['yoo', 'juː', 'ju'], ['eye', 'aɪ', 'aɪ'], ['air', 'ɛɹ', 'ɛɹ'], ['eer', 'ɪɹ', 'ɪɹ'],
  ['ay', 'eɪ', 'eɪ'], ['ee', 'iː', 'i'], ['oh', 'oʊ', 'oʊ'], ['oo', 'uː', 'u'], ['aw', 'ɔː', 'ɔ'],
  ['oy', 'ɔɪ', 'ɔɪ'], ['ow', 'aʊ', 'aʊ'], ['uh', 'ʌ', 'ə'], ['ih', 'ɪ', 'ɪ'], ['ah', 'ɑː', 'ɑ'],
  ['ar', 'ɑːɹ', 'ɑɹ'], ['or', 'ɔːɹ', 'ɔɹ'], ['er', 'ɜːɹ', 'ɚ'], ['ur', 'ɜːɹ', 'ɚ'], ['ir', 'ɜːɹ', 'ɚ'],
  // The list writes the weak "uh" sound as uh or u, so only those reduce; a, e, i, o keep their sound.
  ['a', 'æ', 'æ'], ['e', 'ɛ', 'ɛ'], ['i', 'ɪ', 'ɪ'], ['o', 'ɑː', 'ɑ'], ['u', 'ʌ', 'ə']
];
const LONG = new Set(['yoo', 'eye', 'ay', 'ee', 'oh', 'oo', 'aw', 'oy', 'ow', 'ar', 'or', 'er', 'ur', 'ir', 'air', 'eer', 'ah', 'ye', 'ite']);
const CONS = [
  ['tch', 'tʃ'], ['sh', 'ʃ'], ['ch', 'tʃ'], ['th', 'θ'], ['dh', 'ð'], ['zh', 'ʒ'], ['ng', 'ŋ'], ['kw', 'kw'], ['ks', 'ks'],
  ['j', 'dʒ'], ['g', 'ɡ'], ['y', 'j'], ['r', 'ɹ'], ['x', 'ks'], ['c', 'k'], ['q', 'k']
];

function consIpa(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const hit = CONS.find(([sp]) => s.startsWith(sp, i));
    if (hit) { out += hit[1]; i += hit[0].length; } else { out += s[i]; i++; }
  }
  return out;
}

/** Split one syllable into onset, vowel spelling and coda. */
function parseSyllable(syl) {
  // "zye", "lye": a consonant onset plus "ye" is the "eye" sound.
  let m = syl.match(/^([^aeiou]+?)ye$/);
  if (m && m[1] && m[1] !== 'y') return { onset: m[1], v: 'eye', coda: '' };
  // "ite", "ites", "mites", "kite": the long i of -ite.
  m = syl.match(/^([^aeiou]*)ite(s?)$/);
  if (m) return { onset: m[1], v: 'eye', coda: 't' + m[2], long: true };
  // "eez", "seez" are ee + z; "taynz", "kayn" are fine already.
  for (let start = 0; start < syl.length; start++) {
    for (const [sp] of VOWELS) {
      if (syl.startsWith(sp, start)) {
        // "ar/or/er/ur/ir" count as r-vowels only before a consonant or the end.
        if (sp.length === 2 && sp[1] === 'r' && /[aeiou]/.test(syl[start + 2] || '')) continue;
        return { onset: syl.slice(0, start), v: sp, coda: syl.slice(start + sp.length) };
      }
    }
  }
  return { onset: syl, v: '', coda: '' };
}

/** Which syllable carries the stress (index), from capitals or the traditional rule. */
function stressIndex(parts, raw, name) {
  const caps = raw.findIndex((s) => /[A-Z]/.test(s) && s === s.toUpperCase());
  if (caps >= 0) return caps;
  const n = parts.length;
  if (n <= 2) return 0;
  if (/(aeus|aea|aeas)$/i.test(name || '')) return n - 2; // Zacchaeus, Bartimaeus, Judaea: Latin long ae
  const heavy = (k) => {
    const p = parts[k];
    if (p.v === 'eye') return true;                       // -iah, -ite: always keeps weight
    if (p.coda || /r$/.test(p.v)) return true;            // closed syllable, or an r-vowel (zih-POR-uh)
    const next = parts[k + 1];
    if (next && !next.onset) return false;                // long vowel before a vowel is light
    return LONG.has(p.v);
  };
  return heavy(n - 2) ? n - 2 : n - 3;
}

/** "am-uh-zye-uh" -> IPA with the stress mark before the stressed vowel.
    name (optional) is the written name, used only for the -aeus rule. */
export function spellingToIpa(spelling, name) {
  const raw = String(spelling || '').trim().split(/[-\s]+/).filter(Boolean);
  if (!raw.length) return '';
  const parts = raw.map((s) => parseSyllable(s.toLowerCase()));
  const st = stressIndex(parts, raw, name);
  return parts.map((p, k) => {
    const row = VOWELS.find(([sp]) => sp === p.v);
    const v = p.v === 'eye' ? 'aɪ' : row ? row[k === st ? 1 : 2] : '';
    // A long name gets a lighter beat on its first syllable (NEB-yoo-kud-NEZ-er).
    const mark = k === st ? 'ˈ' : (k === 0 && st >= 2 && p.v !== 'uh' && p.v !== 'u' ? 'ˌ' : '');
    return consIpa(p.onset) + mark + v + consIpa(p.coda);
  }).join('');
}

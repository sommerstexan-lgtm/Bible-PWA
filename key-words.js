/* key-words.js – Key words: repeated words and phrases you mark in a chapter. v7.8.0
   A key word is saved once per chapter as its words (not as verse offsets), so every place
   it occurs in the chapter is found and marked. Each key word gets its own marker: a colored
   underline plus a small numbered badge, drawn on top of any subject color. Pure logic only.
*/

// Eight markers. Bright enough to read on the dark page and over the subject fills;
// the number badge tells them apart without relying on color.
export const KW_MARKERS = [
  { id: 0, hex: '#ff6e6e', name: 'Coral' },
  { id: 1, hex: '#4dd0e1', name: 'Cyan' },
  { id: 2, hex: '#ffd54f', name: 'Gold' },
  { id: 3, hex: '#b388ff', name: 'Lavender' },
  { id: 4, hex: '#69f0ae', name: 'Mint' },
  { id: 5, hex: '#ffab40', name: 'Amber' },
  { id: 6, hex: '#f48fb1', name: 'Rose' },
  { id: 7, hex: '#90caf9', name: 'Sky' }
];

export function markerHex(slot) {
  const m = KW_MARKERS[((Number(slot) || 0) % KW_MARKERS.length + KW_MARKERS.length) % KW_MARKERS.length];
  return m.hex;
}

/** The marker the next key word in this chapter should get: the first one not in use. */
export function nextMarker(items) {
  const used = new Set((items || []).map((k) => Number(k.slot)));
  for (const m of KW_MARKERS) if (!used.has(m.id)) return m.id;
  return (items || []).length % KW_MARKERS.length;
}

/** Tidy what was typed or selected: straight quotes, single spaces, no outer punctuation. */
export function cleanPhrase(text) {
  return String(text || '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”"]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '')
    .trim();
}

function escRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// KJV endings: curse → curses, cursed, curseth, cursest, cursing.
const ENDINGS = ['eth', 'est', 'ing', 'ed', 'es', 's', 'e'];
function rootOf(word) {
  const w = word.toLowerCase();
  if (w.length < 4) return w;
  for (const e of ENDINGS) {
    if (w.endsWith(e) && w.length - e.length >= 3) return w.slice(0, -e.length);
  }
  return w;
}

function wordPattern(word, forms) {
  if (!forms || word.length < 2) return escRe(word);
  // Short words take only endings that cannot make another common word
  // (go → goes, goeth, going; but the never becomes thee, nor her here).
  if (word.length < 4) return escRe(word) + '(?:es|eth|est|ing)?';
  return escRe(rootOf(word)) + '(?:e|s|es|ed|eth|est|ing|edst|ings)?';
}

/** One regular expression for a key word. "a | b" matches either spelling. */
export function phraseRegex(text, forms) {
  const alts = String(text || '').split('|').map(cleanPhrase).filter(Boolean);
  if (!alts.length) return null;
  const parts = alts.map((alt) => {
    const words = alt.match(/[A-Za-z][A-Za-z']*/g) || [];
    if (!words.length) return null;
    // Words may be separated by spaces or punctuation (“me, I pray thee”).
    return words.map((w) => wordPattern(w, forms)).join("[^A-Za-z']+");
  }).filter(Boolean);
  if (!parts.length) return null;
  return new RegExp("(?<![A-Za-z'])(?:" + parts.join('|') + ")(?![A-Za-z'])", 'gi');
}

/** Where one key word occurs in one verse: [{start, end}]. */
export function findInVerse(verseText, kw) {
  const re = phraseRegex(kw.text, kw.forms);
  if (!re) return [];
  const out = [];
  const text = String(verseText || '');
  let m;
  while ((m = re.exec(text)) !== null) {
    if (!m[0].length) { re.lastIndex++; continue; }
    out.push({ start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/**
 * Every key word in a chapter, found in every verse.
 * verses: [{number, text}]. Returns { byVerse: Map(n → [{start,end,kw,first}]), hits: Map(kw.id → [{v,start,end}]) }.
 * When two key words share words, the one listed first keeps them; the other still counts the place.
 */
export function chapterHits(verses, items) {
  const byVerse = new Map();
  const hits = new Map();
  for (const kw of (items || [])) hits.set(kw.id, []);
  for (const v of (verses || [])) {
    const marks = [];
    for (const kw of (items || [])) {
      for (const r of findInVerse(v.text, kw)) {
        hits.get(kw.id).push({ v: v.number, start: r.start, end: r.end });
        if (kw.hidden) continue;
        if (marks.some((x) => r.start < x.end && r.end > x.start)) continue;
        marks.push({ start: r.start, end: r.end, kw });
      }
    }
    if (marks.length) byVerse.set(v.number, marks.sort((a, b) => a.start - b.start));
  }
  return { byVerse, hits };
}

/** "6, 17, 20" (each verse once, in order). */
export function verseList(hitList) {
  return [...new Set((hitList || []).map((h) => h.v))].sort((a, b) => a - b);
}

/** Quoted words in a study note: “curse this people for me” or "Lodge here this night". */
export function quotedPhrases(note) {
  const out = [];
  const re = /[“"]([^“”"]{3,80})[”"]/g;
  let m;
  while ((m = re.exec(String(note || ''))) !== null) {
    // An ellipsis means words were left out; offer each side that is long enough.
    m[1].split(/…|\.\.\./).forEach((piece) => {
      const p = cleanPhrase(piece);
      if (p && p.replace(/[^A-Za-z]/g, '').length >= 4 && p.split(' ').length <= 10) out.push(p);
    });
  }
  return [...new Set(out)];
}

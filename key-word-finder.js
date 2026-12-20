/* key-word-finder.js – v8.23.0: help finding a chapter's key words.
   The app never decides a word is key. It finds the words the text itself points to, and says why:
   - in both sister sections (A and A′), or one Hebrew word put two ways in English there
   - a phrase both sister sections repeat
   - a word that opens and closes a verse, a section or the whole chapter (a frame)
   - a word of the center that is also in the outer frame (the first pair)
   - and, as support only, how often the chapter repeats it.
   Each word gets every reason it has; the more reasons, the higher it stands. */
import { echoWords, sharedPhrases, isCommonWord, stem } from './structure-shape.js';

const WEIGHT = { heb: 3, pair: 3, phrase: 4, chapter: 3, section: 2, verse: 1, center: 2, count: 1 };
const EDGE = 5; // how many words of weight count as a unit's opening (and its close)

const contentWords = (text) => (String(text || '').match(/[A-Za-z][A-Za-z']*/g) || [])
  .map((w) => w.replace(/'s$/i, ''))
  .filter((w) => !isCommonWord(w));

// The opening and closing words of a run of text: a Map of stem -> the word as written.
function edges(text) {
  const ws = contentWords(text);
  const pick = (list) => new Map(list.map((w) => [stem(w.toLowerCase()), w]));
  if (ws.length < 2 * EDGE) {
    const half = Math.floor(ws.length / 2);
    return { open: pick(ws.slice(0, half)), close: pick(ws.slice(ws.length - half)) };
  }
  return { open: pick(ws.slice(0, EDGE)), close: pick(ws.slice(ws.length - EDGE)) };
}
// A word in a unit's opening and its close: its frame words.
function frameWords(textOpen, textClose) {
  const a = edges(textOpen).open;
  const b = edges(textClose).close;
  return [...a.keys()].filter((k) => b.has(k)).map((k) => a.get(k));
}

/**
 * verses: [{ number, text }] of the chapter.
 * sections: [{ label, verses: [{ number, text }] }] in order.
 * pairs: [[labelA, labelB]] sister sections.
 * center: the center section's label, or ''.
 * heb: [{ pair: 'A / A′', a: 'builded', b: 'builders', id: 'H1129', x: 'banah', va: [2], vb: [10] }]
 * Returns [{ key, word, stem?, phrase?, strong?, reasons: [{ k, text, pair? }], score, count, verses }].
 */
export function findKeyWords({ verses = [], sections = [], pairs = [], center = '', heb = [] }) {
  const out = new Map();
  const add = (key, base, reason) => {
    let c = out.get(key);
    if (!c) { c = Object.assign({ key, reasons: [], score: 0 }, base); out.set(key, c); }
    if (c.reasons.some((r) => r.k === reason.k && r.text === reason.text)) return;
    c.reasons.push(reason);
    c.score += WEIGHT[reason.k] || 1;
  };
  const wordKey = (w) => 's:' + stem(w.toLowerCase());
  const addWord = (w, reason) => add(wordKey(w), { word: w.toLowerCase(), stem: stem(w.toLowerCase()) }, reason);
  const secByLabel = new Map(sections.map((s) => [s.label, s]));
  const textOf = (s) => (s ? s.verses.map((v) => v.text).join(' ') : '');

  // Sister sections: the words both use, the phrases both repeat.
  pairs.forEach(([la, lb]) => {
    const A = secByLabel.get(la), B = secByLabel.get(lb);
    if (!A || !B) return;
    const name = la + ' and ' + lb;
    echoWords(textOf(A), textOf(B), 60).forEach((w) => addWord(w, { k: 'pair', text: 'In both ' + name, pair: la + ' / ' + lb }));
    sharedPhrases(A.verses.map((v) => v.text), B.verses.map((v) => v.text), 20).forEach((p) =>
      add('p:' + p.key, { word: p.text.toLowerCase(), phrase: p.key }, { k: 'phrase', text: 'A phrase both ' + name + ' repeat', pair: la + ' / ' + lb }));
  });
  heb.forEach((h) => add('h:' + h.id, { word: h.a + ' / ' + h.b, strong: h.id, xlit: h.x || '', va: h.va || [], vb: h.vb || [] },
    { k: 'heb', text: 'One Hebrew word (' + h.id + (h.x ? ' ' + h.x : '') + ') in both ' + h.pair.replace(' / ', ' and ') + ', put two ways in English', pair: h.pair }));

  // Frames: a word that opens and closes the chapter, a section, a verse.
  if (verses.length >= 2) frameWords(verses[0].text, verses[verses.length - 1].text)
    .forEach((w) => addWord(w, { k: 'chapter', text: 'Opens and closes the chapter (v. ' + verses[0].number + ' and v. ' + verses[verses.length - 1].number + ')' }));
  sections.forEach((s) => {
    if (s.verses.length < 2) return;
    frameWords(s.verses[0].text, s.verses[s.verses.length - 1].text)
      .forEach((w) => addWord(w, { k: 'section', text: 'Opens and closes ' + s.label }));
  });
  verses.forEach((v) => {
    if (contentWords(v.text).length < 8) return; // a short verse is all opening and close
    frameWords(v.text, v.text).forEach((w) => addWord(w, { k: 'verse', text: 'Opens and closes v. ' + v.number }));
  });

  // The center and the frame (the first pair) share it.
  if (center && pairs.length) {
    const C = secByLabel.get(center);
    const outer = pairs[0].map((l) => secByLabel.get(l)).filter(Boolean);
    if (C && outer.length) {
      const outerText = outer.map(textOf).join(' ');
      echoWords(textOf(C), outerText, 60).forEach((w) => addWord(w, { k: 'center', text: 'At the center (' + center + ') and in the frame (' + pairs[0].join(' / ') + ')' }));
    }
  }

  // How often, and where: for every word found above.
  const all = verses.map((v) => ({ n: v.number, stems: contentWords(v.text).map((w) => stem(w.toLowerCase())), low: ' ' + String(v.text).toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ') + ' ' }));
  out.forEach((c) => {
    if (c.stem) {
      const vs = all.filter((v) => v.stems.includes(c.stem));
      c.count = all.reduce((a, v) => a + v.stems.filter((x) => x === c.stem).length, 0);
      c.verses = vs.map((v) => v.n);
    } else if (c.phrase) {
      const ph = ' ' + c.word + ' ';
      c.verses = all.filter((v) => v.low.includes(ph)).map((v) => v.n);
      c.count = c.verses.length;
    } else {
      c.verses = [...new Set([...(c.va || []), ...(c.vb || [])])].sort((a, b) => a - b);
      c.count = c.verses.length;
    }
    if (c.count >= 3) { c.reasons.push({ k: 'count', text: 'The chapter has it ' + c.count + '×' }); c.score += WEIGHT.count + (c.count >= 6 ? 1 : 0); }
  });
  // A word inside a phrase that is listed is still its own word; a phrase is listed once.
  return [...out.values()].sort((a, b) => b.score - a.score || b.reasons.length - a.reasons.length || (b.count || 0) - (a.count || 0) || a.word.localeCompare(b.word));
}

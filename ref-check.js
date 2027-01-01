import { findRendersSentences, differentWords } from './interlinear.js';
// ---------- Check your writing: the verses you name (v8.12.0, reworked in v8.13.2) ----------
// What you write in a study names verses: "Ezra 2:3", "1:5a", "Ezra 1:4, 6", "v3", "vv. 7–11".
// Each is read against the KJV, and only what is surely wrong is reported:
//   · a verse that is not there (Ezra 1:12: Ezra 1 has 11 verses);
//   · words in "quotes" that are not in the verse they are given with — and where they are.
//     A quote is read against the verse written right beside it ("…" (Ezra 1:5), Ezra 1:5 — "…"),
//     else against every verse named in its sentence. A one-word quote ("willingly") is often
//     your own emphasis, so it is read only when a verse is written right beside it; and a quote
//     found nowhere in the KJV is your own wording unless a verse is written right beside it;
//   · a number written right beside a verse (5,400 (Ezra 1:11)) that is not in it, in words;
//   · a chapter with no verse where a verse is wanted ("Ezra 1:" or "…" (Ezra 1));
//   · "v3" (a small thing: a reader of the note has only the note, so write which chapter).
// A verse is suggested only when the quote or number puts it there: it never guesses. Nothing
// here changes what you wrote: a fix is offered, and made only when you tap it.
import { writingCheck } from './writing-check.js';
// checks/writing-check.mjs runs all of this on a whole study (checks/fixtures) before a release.

/** Lower case, letters and digits only, one space between words. */
export function normWords(s) {
  return String(s || '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/'s\b/g, '').replace(/[^a-z0-9']+/g, ' ').replace(/'/g, '').trim();
}

// v8.43.9: a book's name as people and dictionaries shorten it: "Gen. 1:14", "1 Chr. 3:19", "Ps 23:1".
// Without these, "Gen. 1:14" was read as a bare "1:14" of the book being studied (Ezra 1:14).
const BOOK_SHORT = {
  gen: 'Gen Ge', exo: 'Exod Exo Ex', lev: 'Lev', num: 'Num', deu: 'Deut Deu', jos: 'Josh Jos', jdg: 'Judg Jdg', rut: 'Rut',
  '1sa': 'Sam Sa', '2sa': 'Sam Sa', '1ki': 'Kgs Kin Ki', '2ki': 'Kgs Kin Ki', '1ch': 'Chron Chr Ch', '2ch': 'Chron Chr Ch',
  ezr: 'Ezr', neh: 'Neh', est: 'Esth Est', psa: 'Psalm Psa Pss Ps', pro: 'Prov Pro', ecc: 'Eccles Eccl Ecc',
  sng: 'Song_of_Songs Canticles Cant Song', isa: 'Isa', jer: 'Jer', lam: 'Lam', eze: 'Ezek Eze', dan: 'Dan', hos: 'Hos',
  joe: 'Joe', amo: 'Amo', oba: 'Obad Oba', jon: 'Jon', mic: 'Mic', nah: 'Nah', hab: 'Hab', zep: 'Zeph Zep', hag: 'Hag',
  zec: 'Zech Zec', mal: 'Mal', mat: 'Matt Mat Mt', mrk: 'Mrk Mk', luk: 'Luk Lk', jhn: 'Jhn Jn', act: 'Act', rom: 'Rom',
  '1co': 'Cor Co', '2co': 'Cor Co', gal: 'Gal', eph: 'Eph', php: 'Phil Php', col: 'Col', '1th': 'Thess Thes Th', '2th': 'Thess Thes Th',
  '1ti': 'Tim Ti', '2ti': 'Tim Ti', tit: 'Tit', phm: 'Philem Phlm Phm', heb: 'Heb', jas: 'Jas Jam', '1pe': 'Pet Pe', '2pe': 'Pet Pe',
  '1jn': 'Jn', '2jn': 'Jn', '3jn': 'Jn', jud: 'Jud', rev: 'Rev',
};
const nameKey = (n) => n.replace(/\./g, '').replace(/\s+/g, ' ').trim().toLowerCase();
let NAMES_CACHE = null;
/** Every way a book is written: { map: name → book, alt: those names as part of a pattern, longest first }. */
function bookNames(books) {
  if (NAMES_CACHE && NAMES_CACHE.books === books) return NAMES_CACHE;
  const map = new Map(), shown = [];
  for (const b of books) {
    const n = /^[123]/.test(b.id) ? b.id[0] + ' ' : '';
    const shorts = (BOOK_SHORT[b.id] || '').split(' ').filter(Boolean).map((x) => n + x.replace(/_/g, ' '));
    [b.name, ...shorts].forEach((x, i) => { if (!map.has(nameKey(x))) { map.set(nameKey(x), b); shown.push([x, i > 0]); } });
  }
  const alt = shown.sort((a, b) => b[0].length - a[0].length)
    .map(([x, short]) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + (short ? '\\.?' : '')).join('|');
  NAMES_CACHE = { books, map, alt };
  return NAMES_CACHE;
}
function bookRe(books) {
  return new RegExp('(?<![A-Za-z])(' + bookNames(books).alt + ')\\s+(\\d{1,3}):(\\d{1,3})([a-d]?)(?:\\s*[–—-]\\s*(?:(\\d{1,3}):)?(\\d{1,3})([a-d]?))?(?![\\d:])', 'g');
}
const SHORT_RE = /(?<![\w:.–—-])(\d{1,3}):(\d{1,3})([a-d]?)(?:\s*[–—-]\s*(?:(\d{1,3}):)?(\d{1,3})([a-d]?))?(?![\w:]|\s*(?:am|pm|a\.m|p\.m)\b)/gi;
// v8.84.2: every usual way of writing "verse": v62, vs. 62, ver. 62, verses 62, verse number 62, and a slip of the keys (verese 62, `verseSlip`).
const VERSE_WORD = '(vv?\\.?\\s*|vss?\\.?\\s*|ver\\.\\s*|v[a-z]{3,7}\\s+(?:numbers?\\s+|no\\.\\s*)?)';
const VERSE_NUMS = '(\\d{1,3})([a-d]?)(?:\\s*[–—-]\\s*(\\d{1,3})([a-d]?))?(?![\\d:])';
const V_RE = new RegExp('(?<![A-Za-z])' + VERSE_WORD + VERSE_NUMS, 'gi');
/** '' for verse or verses, the word for a slip of one (verese, vereses, vrese), null for another word (versus, very). */
export function verseSlip(word) {
  const w = String(word).toLowerCase();
  if (/^(verses?|vv?|vss?|ver)$/.test(w)) return '';
  if (/^(versus|verge|verve|verso|versa|versed)$/.test(w)) return null;
  const near = (a, b) => editDistance(a, b, 1) <= 1 || (a.length === b.length && [...a].some((c, i) => a.slice(0, i) + (a[i + 1] || '') + c + a.slice(i + 2) === b));
  return near(w, 'verse') || near(w, 'verses') ? w : null;
}
// More verses after the first: ", 6" or ", 7–11" (same chapter), "; 2:3" or ", 2:3" (same book).
const MORE_V = /^\s*,\s*(\d{1,3})[a-d]?(?:\s*[–—-]\s*(\d{1,3})[a-d]?)?(?![\d:]|,\d{3}|\s*(?:Sam|Kings|Kgs|Kin|Chr|Cor|Thes|Tim|Pet|John|Jn|Macc|Esd)[a-z]*\.?\s+\d)/;
// v8.84.1: "Nehemiah 7:71 and 72 to compare …": 72 is a verse too, unless a thing counted follows it ("Ezra 2:3 and 12 priests").
export const AND_WORDS = '(?=\\s*(?:$|[^\\sA-Za-z\\d]|(?:to|is|are|was|were|both|as|we|the|he|she|they|it|in|with|that|which|where|when|shows?|tells?|says?|speaks?|gives?|names?|compares?|repeats?|describes?|uses?|also|then|because|for|from|by|but|and|or|together|you|I|has|have|how)\\b))';
const AND_V = new RegExp('^\\s*,?\\s*(?:and|or|&)\\s*(\\d{1,3})[a-d]?(?:\\s*[–—-]\\s*(\\d{1,3})[a-d]?)?(?![\\d:]|,\\d{3})' + AND_WORDS);
// "verses 62 to 64", "7:62 through 64": all of them.
const TO_V = new RegExp('^\\s+(?:to|through|thru)\\s+(\\d{1,3})[a-d]?(?![\\d:]|,\\d{3})' + AND_WORDS);
const MORE_CV = /^\s*[,;]\s*(\d{1,3}):(\d{1,3})[a-d]?(?:\s*[–—-]\s*(\d{1,3})[a-d]?)?(?![\d:])/;
// Books that are not in the KJV's 66: "1 Macc. 2:4", "Enoch 1:9" is not 1:9 of the book you are studying.
const OTHER_BOOK = /(?:^|[^A-Za-z])(?:Macc(?:abees)?|Esd(?:ras|r)?|Enoch|Jubilees|Jub|Tobit|Tob|Judith|Sirach|Sir|Ecclus|Wisd(?:om)?|Baruch|Ant(?:iq)?|Wars)\.?\s+$/;
// v8.43.9: an entry added from Easton's ("Year (Easton’s Bible Dictionary): …") is one line. Those are the
// dictionary's words, not yours: a bare "5:3" there is not of the book you are studying, its shorthand and
// misprints are not your mistakes, and nothing in it is reported. Your own words, on other lines, are.
const EASTON = /\(Easton[’']s Bible Dictionary\):/;
/** Is the character at `at` part of an entry added from Easton's? */
function inEaston(t, at) {
  const ls = at > 0 ? t.lastIndexOf('\n', at - 1) + 1 : 0;
  const le = t.indexOf('\n', at);
  const line = t.slice(ls, le < 0 ? t.length : le);
  const m = EASTON.exec(line);
  // from the entry's own word ("Year (Easton’s …"), which starts the line
  return !!m && (at - ls >= m.index || !/[.!?:;]\s/.test(line.slice(0, m.index)));
}
let BOOK_RE_CACHE = null;
let CH_RE_CACHE = null;

export function refLabel(bookName, parts) {
  let s = bookName + ' ';
  let lastC = null;
  parts.forEach((p, i) => {
    let one = (p.c1 !== lastC ? p.c1 + ':' : '') + p.v1;
    if (p.c2 !== p.c1) one += '–' + p.c2 + ':' + p.v2;
    else if (p.v2 !== p.v1) one += '–' + p.v2;
    s += (i ? (p.c1 !== lastC ? '; ' : ', ') : '') + one;
    lastC = p.c2;
  });
  return s;
}

/**
 * Every verse named in text. ctx: { books: [{ id, name }], bookId, bookName, chapter }.
 * Returns [{ start, end, raw, bookId, bookName, parts: [{ c1, v1, c2, v2 }], form: 'full' | 'short' | 'v', label }]
 */
export function findRefs(text, ctx) {
  const t = String(text || '');
  const books = ctx.books || [];
  if (!BOOK_RE_CACHE || BOOK_RE_CACHE.books !== books) BOOK_RE_CACHE = { books, re: bookRe(books), words: new RegExp('(?<![A-Za-z])(?:(' + bookNames(books).alt + '),?\\s+(?:chapter\\s+|ch\\.?\\s*)?|(?:chapter|ch\\.?)\\s*)(\\d{1,3})\\s*,?\\s*' + VERSE_WORD + VERSE_NUMS, 'gi') };
  const byName = (n) => bookNames(books).map.get(nameKey(n));
  const out = [];
  const taken = (s, e) => out.some((r) => s < r.end && e > r.start);
  const push = (r) => {
    // the verses listed after it belong to it: "Ezra 1:4, 6", "Ezra 1:7, 11", "Ezra 1:2–3; 2:1"
    let end = r.end;
    for (;;) {
      const rest = t.slice(end);
      let m;
      const last = r.parts[r.parts.length - 1], lastC = last.c2;
      if (last.c1 === last.c2 && last.v1 === last.v2 && (m = rest.match(TO_V)) && +m[1] > last.v2) { last.v2 = +m[1]; end += m[0].length; continue; }
      if ((m = rest.match(MORE_CV))) { r.parts.push({ c1: +m[1], v1: +m[2], c2: +m[1], v2: m[3] ? +m[3] : +m[2] }); end += m[0].length; continue; }
      if ((m = rest.match(MORE_V))) { r.parts.push({ c1: lastC, v1: +m[1], c2: lastC, v2: m[2] ? +m[2] : +m[1] }); end += m[0].length; continue; }
      if ((m = rest.match(AND_V)) && +m[1] > r.parts[r.parts.length - 1].v2) { r.parts.push({ c1: lastC, v1: +m[1], c2: lastC, v2: m[2] ? +m[2] : +m[1], and: true }); end += m[0].length; continue; }
      break;
    }
    r.end = end;
    r.raw = t.slice(r.start, end);
    if (!taken(r.start, r.end)) out.push(r);
  };
  const notHere = (at) => OTHER_BOOK.test(t.slice(Math.max(0, at - 14), at)) || inEaston(t, at);
  let m;
  const re = BOOK_RE_CACHE.re;
  re.lastIndex = 0;
  while ((m = re.exec(t))) {
    const b = byName(m[1]);
    if (!b) continue;
    const c1 = +m[2], v1 = +m[3];
    push({ start: m.index, end: m.index + m[0].length, bookId: b.id, bookName: b.name, parts: [{ c1, v1, c2: m[5] ? +m[5] : c1, v2: m[6] ? +m[6] : v1 }], form: 'full' });
  }
  // v8.84.2: "Ezra 2 verse 5", "Nehemiah chapter 7, verses 62 and 63", "chapter 6 verse 2" are of the chapter they name, not of the one you are studying.
  const words = BOOK_RE_CACHE.words;
  words.lastIndex = 0;
  while ((m = words.exec(t))) {
    const b = m[1] ? byName(m[1]) : ctx.bookId && !notHere(m.index) ? { id: ctx.bookId, name: ctx.bookName } : null;
    const slip = verseSlip(m[3].match(/^[a-z]*/i)[0]);
    if (!b || slip == null || taken(m.index, m.index + m[0].length)) continue;
    push({ start: m.index, end: m.index + m[0].length, bookId: b.id, bookName: b.name, parts: [{ c1: +m[2], v1: +m[4], c2: +m[2], v2: m[6] ? +m[6] : +m[4] }], form: 'words', slip });
  }
  // A bare "1:5" or "v3" is of the chapter you are studying, unless another book or Easton's says otherwise.
  if (ctx.bookId) {
    SHORT_RE.lastIndex = 0;
    while ((m = SHORT_RE.exec(t))) {
      if (taken(m.index, m.index + m[0].length)) continue;
      if (notHere(m.index)) continue;
      const c1 = +m[1], v1 = +m[2];
      push({ start: m.index, end: m.index + m[0].length, bookId: ctx.bookId, bookName: ctx.bookName, parts: [{ c1, v1, c2: m[4] ? +m[4] : c1, v2: m[5] ? +m[5] : v1 }], form: 'short' });
    }
    if (ctx.chapter) {
      V_RE.lastIndex = 0;
      while ((m = V_RE.exec(t))) {
        if (taken(m.index, m.index + m[0].length)) continue;
        if (notHere(m.index)) continue;
        const v1 = +m[2], slip = verseSlip(m[1].match(/^[a-z]*/i)[0]);
        if (slip == null) continue;
        // "48 vs 62", "Ezra vs 62 men": against, not verse
        if (/^vs/i.test(m[1]) && (/\d\s*$/.test(t.slice(0, m.index)) || !new RegExp('^' + AND_WORDS).test(t.slice(m.index + m[0].length)))) continue;
        push({ start: m.index, end: m.index + m[0].length, bookId: ctx.bookId, bookName: ctx.bookName, parts: [{ c1: +ctx.chapter, v1, c2: +ctx.chapter, v2: m[4] ? +m[4] : v1 }], form: 'v', slip });
      }
    }
  }
  out.sort((a, b) => a.start - b.start);
  out.forEach((r) => { r.label = refLabel(r.bookName, r.parts); });
  return out;
}

/** The sentences of text, with where each starts and ends. "v. 3" and "Ezra 1:3." do not end one early. */
export function sentences(text) {
  const t = String(text || '');
  const out = [];
  let s = 0;
  const re = /\n+|[.!?]["”’)]*\s+(?=["“(]?[A-Z0-9])/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 4), m.index + 1);
    if (m[0][0] === '.' && /(?:^|[^A-Za-z])(?:vv?|cf|ch|e\.g|i\.e|ver)\.$/i.test(before)) continue;
    // v8.53.3: "… river of Ahava." (Ezra 8:31): the verse belongs to the quotation it closes, not to a new sentence.
    if (/["”]/.test(m[0]) && /^\((?:[1-3] )?[A-Z]?[A-Za-z ]*\.? ?\d+:\d+/.test(t.slice(m.index + m[0].length))) continue;
    out.push({ start: s, end: m.index + 1 });
    s = m.index + m[0].length;
  }
  if (s < t.length) out.push({ start: s, end: t.length });
  return out;
}

/** Is the verse (ezr.1.4) one of those a reference names? */
function inRef(r, key) {
  const [b, c, v] = key.split('.');
  const at = +c * 1000 + +v;
  return b === r.bookId && r.parts.some((p) => at >= p.c1 * 1000 + p.v1 && at <= p.c2 * 1000 + p.v2);
}

/** "Quoted words" in a stretch of text: [{ start, end, text, parts, words }] — parts split at … or ... */
export function quotesIn(text, from, to) {
  const t = String(text || '').slice(from, to);
  const out = [];
  // v8.21.3: every pair of quote marks is taken in order, short ones too ("A", "B v2"), and only
  // then are the ones too short to be a quote left out; a skipped "A" no longer makes its closing
  // mark open the next quote (" tells us when … ").
  const re = /["“]([^"“”\n]*)["”]/g;
  let m;
  while ((m = re.exec(t))) {
    if (m[1].length < 2 || m[1].length > 400) continue;
    // v8.47.0: a verse named inside the quotation ("… companions (Ezra 4:9), And the rest …") divides it, as … does.
    const parts = m[1].split(/\.\.\.|…|\((?:[1-3] )?[A-Z][A-Za-z ]*\.? \d+:[\d, –-]+[a-d]?\)/).map(normWords).filter((p) => p.length >= 2);
    if (parts.length) out.push({ start: from + m.index, end: from + m.index + m[0].length, text: m[1], parts, words: parts.join(' ').split(' ').length });
  }
  return out;
}

/** v8.53.4: a quotation that is the verse but for a word: "Thenn we departed" → { was: 'Thenn', is: 'Then', text: the KJV's words }, or null. */
export function wordOff(quote, texts) {
  const tk = (s) => [...String(s).matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)].map((m) => ({ w: m[0].toLowerCase().replace(/’/g, "'"), raw: m[0], a: m.index, b: m.index + m[0].length }));
  const q = tk(quote);
  if (q.length < 4) return null;
  const most = q.length >= 9 ? 2 : 1;
  let best = null;
  for (const tx of texts) {
    const v = tk(tx);
    for (let k = 0; k + q.length <= v.length; k++) {
      const off = [];
      for (let i = 0; i < q.length && off.length <= most; i++) if (q[i].w !== v[k + i].w) off.push(i);
      if (off.length && off.length <= most && (!best || off.length < best.n)) best = { n: off.length, was: q[off[0]].raw, is: v[k + off[0]].raw, text: tx.slice(v[k].a, v[k + q.length - 1].b) + String(quote).slice(q[q.length - 1].b) };
    }
  }
  return best;
}

/** How many words of a sentence are your own: not in a quotation, not a verse's name. The same verse quoted in two boxes is no copy (v8.53.3),
 *  nor is the line the app writes for a word's meaning, which belongs in every section's note (v8.59.1: Ezra 10 had 19 boxes "to look at", all of them that line). */
export function ownWords(s) {
  return (String(s || '').replace(/[“"][^“”"\n]*[”"] \((?:Hebrew|Greek) [^)\n]*[HG]\d+\) means here(?: \(in my words\))?:[^.\n]*\.?/g, ' ').replace(/["“][^"“”\n]*["”]?/g, ' ').replace(/(?:[1-3] )?(?:[A-Z][a-z]+\.? )?\(?\d+:\d+[\d:, –-]*[a-d]?\)?/g, ' ').match(/[A-Za-z][A-Za-z'’]*/g) || []).length;
}

const NORM_CACHE = new WeakMap(); // the whole KJV, read once for finding words
const keyOf = (bookId, c, v) => bookId + '.' + c + '.' + v;
const orderOf = (books) => new Map(books.map((b, i) => [b.id, i]));
// A verse written right beside a quote or number: `"…" (Ezra 1:5)`, `"…", Ezra 1:5`, `Ezra 1:5 — "…"`.
const besideAfter = (gap) => /^[\s,;:(]{0,4}$/.test(gap);
const besideBefore = (gap) => /^[\s)\]]*[—–:-]?[\s(]*$/.test(gap) && gap.length <= 5;

/**
 * ctx: { books, bookId, bookName, chapter, getText(key) async → text | null,
 *        allVerses() async → [[key, text], ...] (the whole KJV, for finding where words are),
 *        numberHits(unit) → (text) → ranges }
 * Returns { refs: [...findRefs + { keys, texts, missing }], issues: [{ kind, severity, refIdx, at, msg, fixes }] }
 * A fix: { label, start, end, raw, with } — put `with` in place of `raw` at start..end.
 */
export async function checkText(text, ctx) {
  const t = String(text || '');
  let refs = findRefs(t, ctx);
  const issues = [];
  const nameOf = (id) => ((ctx.books || []).find((b) => b.id === id) || {}).name || id;
  const pos = orderOf(ctx.books || []);
  const vref = (k) => { const [b, c, v] = k.split('.'); return nameOf(b) + ' ' + c + ':' + v; };
  const listRefs = (keys) => keys.slice(0, 4).map(vref).join(', ') + (keys.length > 4 ? ' and ' + (keys.length - 4) + ' more' : '');
  // The verses of each reference, and whether they are there.
  for (const r of refs) {
    r.keys = [];
    r.texts = [];
    r.missing = '';
    for (const p of r.parts) {
      if (r.missing) break;
      if (p.and && await ctx.getText(keyOf(r.bookId, p.c1, p.v2)) == null) continue; // "and 90": a number, not a verse of this chapter
      if (await ctx.getText(keyOf(r.bookId, p.c1, 1)) == null) {
        let n = p.c1 - 1;
        while (n > 0 && await ctx.getText(keyOf(r.bookId, n, 1)) == null) n--;
        r.missing = 'There is no ' + r.bookName + ' ' + p.c1 + ': ' + r.bookName + ' has ' + n + ' chapter' + (n === 1 ? '' : 's') + '.';
        break;
      }
      for (let c = p.c1; c <= p.c2 && !r.missing; c++) {
        const to = c === p.c2 ? p.v2 : 999;
        for (let v = c === p.c1 ? p.v1 : 1; v <= to; v++) {
          const tx = await ctx.getText(keyOf(r.bookId, c, v));
          if (tx == null) {
            if (to === 999 && v > 1) break;
            if (await ctx.getText(keyOf(r.bookId, c, 1)) == null) { r.missing = 'There is no ' + r.bookName + ' ' + c + '.'; break; }
            let n = v - 1;
            while (n > 0 && await ctx.getText(keyOf(r.bookId, c, n)) == null) n--;
            r.missing = 'There is no ' + r.bookName + ' ' + c + ':' + v + ': ' + r.bookName + ' ' + c + ' has ' + n + ' verses.';
            break;
          }
          r.keys.push(keyOf(r.bookId, c, v));
          r.texts.push(tx);
          if (r.keys.length > 200) break;
        }
      }
    }
  }
  refs = refs.filter((r) => !(r.missing && inEaston(t, r.start)));
  refs.forEach((r, i) => { if (r.missing) issues.push({ kind: 'missing', severity: 'error', refIdx: i, at: r.start, msg: r.missing, fixes: [] }); });
  // Where words are in the whole KJV, Bible order, the study's own book first.
  let all = null;
  const verses = async () => {
    if (all) return all;
    const src = await ctx.allVerses();
    all = NORM_CACHE.get(src);
    if (!all) { all = src.map(([k, tx]) => ({ k, tx, n: ' ' + normWords(tx) + ' ' })); NORM_CACHE.set(src, all); }
    return all;
  };
  const sortHere = (keys) => keys.sort((a, b) => {
    const pa = a.split('.'), pb = b.split('.');
    const ha = pa[0] === ctx.bookId ? 0 : 1, hb = pb[0] === ctx.bookId ? 0 : 1;
    return ha - hb || (pos.get(pa[0]) || 0) - (pos.get(pb[0]) || 0) || +pa[1] - +pb[1] || +pa[2] - +pb[2];
  });
  const fixesFor = (r, keys) => keys.slice(0, 4).map((k) => {
    const [b, c, v] = k.split('.');
    const w = r.form === 'short' && b === r.bookId ? c + ':' + v : vref(k);
    return { label: 'Use ' + vref(k), start: r.start, end: r.end, raw: r.raw, with: w, key: k };
  });
  // v8.53.3: a verse on both sides, "A" (Ezra 8:35) "B" (Ezra 8:36): the one after B is B's. It took the first of the two, and every
  // right quotation after the first was called wrong. A sentence that begins with the verse, Ezra 8:35 "A" Ezra 8:36 "B", goes the
  // other way: the one before. { by: the verse, or: the other, when it may be meant }
  const beside = (from, to, list, first) => {
    const after = list.find((r) => r.start >= to && besideAfter(t.slice(to, r.start)));
    const before = [...list].reverse().find((r) => r.end <= from && besideBefore(t.slice(r.end, from)));
    if (!after || !before) return { by: after || before };
    if (first) return { by: before, or: after };
    const closes = /["”][\s,;:(]{0,4}$/.test(t.slice(Math.max(0, before.start - 6), before.start));
    return { by: after, or: closes ? null : before };
  };
  const verseFirst = (qs, list) => !!qs.length && list.some((r) => r.end <= qs[0].start && besideBefore(t.slice(r.end, qs[0].start)));
  const has = (rs, p) => rs.some((r) => r.texts.some((tx) => (' ' + normWords(tx) + ' ').includes(' ' + p + ' '))) ||
    (' ' + normWords(rs.map((r) => r.texts.join(' ')).join(' ')) + ' ').includes(' ' + p + ' ');
  for (const sn of sentences(t)) {
    const here = refs.filter((r) => r.start >= sn.start && r.start < sn.end && !r.missing);
    if (!here.length) continue;
    // "Quoted words"
    const qs = quotesIn(t, sn.start, sn.end), first = verseFirst(qs, here);
    // v8.84.1: another quotation that is right because of this verse: changing it would make that one wrong, and its own fix would change it back, for ever.
    const rests = (r, q) => qs.some((x) => { if (x.start === q.start || x.words < 2) return false; const { by } = beside(x.start, x.end, here, first); return (!by || by === r) && x.parts.every((p) => has([r], p)) && !x.parts.every((p) => has(by ? [] : here.filter((y) => y !== r), p)); });
    for (const q of qs) {
      if (inEaston(t, q.start) || /^\s.*\s$/.test(q.text)) continue; // words between two quotations, when a mark is missing before them
      // v8.43.2: a meaning written after a Strong's number (Strong's H1124), “to build”) is a meaning,
      // not words quoted from the verse.
      if (/\b[HG]\d{1,4}[a-z]?\),?\s*$/.test(t.slice(Math.max(0, q.start - 40), q.start))) continue;
      if (/\([^()]*\b[HG]\d{1,4}[a-z]?\b[^()]*$/.test(t.slice(Math.max(0, q.start - 60), q.start))) continue; // (H104 'iggerah, “an epistle”)
      // The app's own label for a Hebrew word kept in Word study: “light / day (yowm)”.
      if (/^[^"“”/]+(?: \/ [^"“”/]+)+ \([^()\s]+\)$/.test(q.text) || (/^[a-z' -]+ \([^()\s]+\)$/i.test(q.text) && /(^|\n)•\s*$/.test(t.slice(0, q.start)))) continue;
      const { by, or } = beside(q.start, q.end, here, first);
      if (or && q.parts.every((p) => has([or], p))) continue;
      if (!by && q.words < 2) continue; // "willingly": your emphasis, unless a verse is written right beside it
      const inside = refs.filter((r) => r.start > q.start && r.end < q.end && !r.missing);
      const against = (by ? [by] : here).concat(by ? inside.filter((r) => r !== by) : []);
      if (q.parts.every((p) => has(against, p))) continue;
      // "cities and city": a few single words of these verses, set side by side.
      if (q.words <= 5 && / (?:and|or) /.test(' ' + q.parts[0] + ' ') && q.parts.join(' ').split(' ').every((w) => /^(and|or|the|a)$/.test(w) || has(against, w))) continue;
      // v8.53.3: "2 Unto an hundred talents" (Ezra 7:22): a verse's number came along with its words.
      const bare = q.text.replace(/(^|\s)\d{1,3}\s+(?=[A-Za-z])/g, '$1');
      if (bare !== q.text && quotesIn('"' + bare + '"', 0).some((x) => x.parts.every((p) => has(against, p)))) {
        const raw = t.slice(q.start, q.end), r = by || here[0];
        issues.push({ kind: 'quote', severity: 'error', refIdx: refs.indexOf(r), at: q.start, keys: [], find: [], named: [...new Set(against.flatMap((x) => x.keys))], span: [q.start, q.end],
          msg: 'A verse number came along inside this quotation: “' + (q.text.match(/\d{1,3}\s+\S+(?:\s+\S+)?/) || [''])[0] + '…”. The words themselves are right.',
          fixes: [{ label: 'Take the number out', start: q.start, end: q.end, raw, with: raw[0] + bare + raw.slice(-1) }] });
        continue;
      }
      const vs = await verses();
      // v8.43.11: "“the temple of the Lord” is not in 1 Samuel 1:9. It is in … 1 Samuel 1:9". The verse named is
      // also read from the same text that says where the words are, so the two can never disagree.
      const kjv = [{ texts: vs.filter((x) => against.some((r) => inRef(r, x.k))).map((x) => x.tx) }];
      if (q.parts.every((p) => has(kjv, p))) continue;
      const keys = sortHere(vs.filter((x) => q.parts.every((p) => x.n.includes(' ' + p + ' '))).map((x) => x.k));
      if (!keys.length && !by) continue; // found nowhere: your own wording in quotes
      const r = by || here[0];
      const short = q.text.length > 40 ? q.text.slice(0, 38).replace(/\s+\S*$/, '') + '…' : q.text;
      // v8.45.2: two quotes, one verse: “A” (Ezra 6:9), “B”. The verse written after “A” is A's: to use it for B
      // too undid A's own fix. B gets its own verse, added after it.
      const own = besideAfter(t.slice(q.end, r.start)) && r.start >= q.end;
      const taken = !own && quotesIn(t, sn.start, sn.end).some((x) => x.start !== q.start && r.start >= x.end && besideAfter(t.slice(x.end, r.start)));
      const add = taken || against.length > 1 || (!own && keys.length > 0 && rests(r, q));
      // `of`: what "It is right" was said of before v8.53.4: a warning settled then stays settled, however it is worded now.
      const was = '“' + short + '” is not in ' + against.map((x) => x.label).join(', ') + '.' + (keys.length ? ' It is in ' + listRefs(keys) + '.' : ' These words are not in the KJV as written: check the quote.');
      const off = keys.length ? null : wordOff(q.text, vs.filter((x) => against.some((y) => inRef(y, x.k))).map((x) => x.tx));
      if (off) {
        const raw = t.slice(q.start, q.end);
        issues.push({ kind: 'quote', severity: 'error', of: was, refIdx: refs.indexOf(r), at: q.start, keys: [], find: [], named: [...new Set(against.flatMap((x) => x.keys))], span: [q.start, q.end],
          msg: 'One word of this quotation is not as the KJV has it: “' + off.was + '” is “' + off.is + '” in ' + r.label + '.', fixes: [{ label: 'Use the KJV’s words', start: q.start, end: q.end, raw, with: raw[0] + off.text + raw.slice(-1) }] });
        continue;
      }
      issues.push({ kind: 'quote', severity: 'error', of: was, refIdx: refs.indexOf(r), at: q.start, keys, find: q.parts, named: [...new Set(against.flatMap((x) => x.keys))], span: add ? [q.start, q.end] : null,
        msg: '“' + short + '” is not in ' + against.map((x) => x.label).join(', ') + '.' + (keys.length ? ' It is in ' + listRefs(keys) + '.' : ' These words are not in the KJV as written: check the quote. If they are your own words, take the quotation marks off.'),
        fixes: !keys.length ? [{ label: 'My own words: take the marks off', start: q.start, end: q.end, raw: t.slice(q.start, q.end), with: t.slice(q.start + 1, q.end - 1) }] : !add ? fixesFor(r, keys) : keys.slice(0, 4).map((k) => ({ label: 'Add ' + vref(k) + ' after it', start: q.end, end: q.end, raw: '', with: ' (' + vref(k) + ')', key: k })) });
    }
    // A number written right beside a verse (5,400 (Ezra 1:11)), as the KJV writes it in words
    if (typeof ctx.numberHits === 'function') {
      const sText = t.slice(sn.start, sn.end);
      for (const m of sText.matchAll(/(?<![\d:.,])(\d{1,3}(?:,\d{3})+|\d{2,7})(?![\d:]|,\d)/g)) {
        const at = sn.start + m.index, end = at + m[0].length;
        if (inEaston(t, at) || refs.some((r) => at < r.end && end > r.start)) continue;
        const { by } = beside(at, end, here);
        if (!by || !(Number(m[1].replace(/,/g, '')) >= 10)) continue;
        const hit = ctx.numberHits(m[1]);
        if (!hit || by.texts.some((tx) => hit(tx).length || tx.includes(m[1]))) continue;
        const vs = await verses();
        if (vs.some((x) => inRef(by, x.k) && hit(x.tx).length)) continue;
        const keys = sortHere(vs.filter((x) => hit(x.tx).length).map((x) => x.k));
        if (!keys.length || keys.length > 8) continue;
        issues.push({ kind: 'number', severity: 'error', refIdx: refs.indexOf(by), at, keys, number: m[1], named: by.keys,
          msg: m[1] + ' is not in ' + by.label + '. It is in ' + listRefs(keys) + '.', fixes: fixesFor(by, keys) });
      }
    }
  }
  // A chapter with no verse where a verse is wanted: "Ezra 1:" (the verse left out), or a
  // chapter written right beside words in "quotes" — and which verse of it has them.
  if (!CH_RE_CACHE || CH_RE_CACHE.books !== ctx.books) {
    const names = (ctx.books || []).map((b) => b.name).concat(['Psalm']).sort((a, b) => b.length - a.length)
      .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
    CH_RE_CACHE = { books: ctx.books, re: new RegExp('(?<![A-Za-z])(' + names.join('|') + ')\\s+(\\d{1,3})(:?)(?![\\d])', 'g') };
  }
  const chRe = CH_RE_CACHE.re;
  chRe.lastIndex = 0;
  let cm;
  const sns = sentences(t);
  while ((cm = chRe.exec(t))) {
    const start = cm.index, end = cm.index + cm[0].length;
    if (inEaston(t, start) || refs.some((r) => start < r.end && end > r.start)) continue;
    const after = t.slice(end, end + 12);
    if (/^\s*[–—-]\s*\d/.test(after)) continue; // Ezra 1–2: chapters
    const colon = cm[3] === ':';
    if (colon && !/^\s*([)\].,;]|$)/.test(after)) continue; // "The shape of Ezra 1: A B C" — a colon in a sentence
    const b = (ctx.books || []).find((x) => x.name.toLowerCase() === cm[1].replace(/\s+/g, ' ').toLowerCase()) || (ctx.books || []).find((x) => x.name === 'Psalms');
    if (!b) continue;
    const ch = +cm[2];
    const sn = sns.find((x) => start >= x.start && start < x.end) || { start: 0, end: t.length };
    const qs = quotesIn(t, sn.start, sn.end).filter((q) => (start >= q.end && besideAfter(t.slice(q.end, start))) || (end <= q.start && besideBefore(t.slice(end, q.start))));
    if (!colon && !qs.length) continue; // "In Ezra 1 the writer…" names the chapter, rightly
    let keys = [];
    if (qs.length) {
      const vs = await verses();
      const pre = b.id + '.' + ch + '.';
      keys = sortHere(vs.filter((x) => x.k.startsWith(pre) && qs.some((q) => q.parts.every((p) => x.n.includes(' ' + p + ' ')))).map((x) => x.k));
    }
    const raw = t.slice(start, end);
    issues.push({ kind: 'chapter', severity: 'error', refIdx: -1, at: start, keys, find: qs.flatMap((q) => q.parts),
      msg: '“' + raw.trim() + '” has no verse number.' + (keys.length ? ' The words in quotes are in ' + listRefs(keys) + '.' : ' Which verse of ' + b.name + ' ' + ch + ' do you mean?'),
      fixes: keys.slice(0, 4).map((k) => ({ label: 'Use ' + vref(k), start, end, raw, with: vref(k), key: k })) });
  }
  // "v3": a reader of the note has only the note.
  refs.forEach((r, i) => {
    if (r.slip) {
      issues.push({ kind: 'short', severity: 'error', refIdx: i, at: r.start, msg: '“' + r.slip + '” is a slip for “verse”. “' + r.raw.trim() + '” means ' + r.label + '.', fixes: r.missing ? [] : [{ label: 'Write ' + r.label, start: r.start, end: r.end, raw: r.raw, with: r.label }] });
      return;
    }
    if (r.form !== 'v' || r.missing || issues.some((x) => x.refIdx === i)) return;
    issues.push({ kind: 'short', severity: 'tip', refIdx: i, at: r.start, msg: '“' + r.raw.trim() + '” here means ' + r.label + ': write it out, so a reader of your note knows which chapter.',
      fixes: [{ label: 'Write ' + r.label, start: r.start, end: r.end, raw: r.raw, with: r.label }] });
  });
  issues.sort((a, b) => a.at - b.at);
  return { refs, issues };
}

/** Put a fix in place: at its own place if the text there is still the same, else at the first such words. */
export function applyFix(text, fix) {
  const t = String(text || '');
  if (t.slice(fix.start, fix.end) === fix.raw) return t.slice(0, fix.start) + fix.with + t.slice(fix.end);
  const i = t.indexOf(fix.raw);
  return i < 0 ? t : t.slice(0, i) + fix.with + t.slice(i + fix.raw.length);
}

// ---------- v8.13.0: Check your writing — what a reader would trip on besides verses ----------
const HEADING_SKIP = (line) => {
  const ws = line.match(/[A-Za-z][A-Za-z'’]*/g) || [];
  const long = ws.filter((w) => w.length >= 4);
  return /^\s*(#|\||[-–—=]{3,})/.test(line) || (long.length >= 2 && long.filter((w) => /^[A-Z]/.test(w)).length / long.length >= 0.6);
};
/**
 * A sentence that stops without ending: "…originally taken by Nebu". Read line by line: a line
 * that ends on a letter, and either ends on a broken-off word (not English, not KJV: Nebu), or is
 * the last line of what you wrote and a sentence of 8 words or more. A heading ("How Ezra 1 was
 * studied", "C′ · Ezra 1:6 — …") is not a sentence. known(word): an English or KJV word.
 * Returns [{ start, end, msg }].
 */
export function unfinishedSentences(text, known) {
  const t = String(text || '');
  const out = [];
  const lines = t.split('\n');
  let lastIdx = -1;
  lines.forEach((l, i) => { if (l.trim()) lastIdx = i; });
  let at = 0;
  lines.forEach((line, i) => {
    const start = at;
    at += line.length + 1;
    const s = line.replace(/\s+$/, '');
    if (!s.trim() || HEADING_SKIP(s) || / · /.test(s) || !/[A-Za-z]$/.test(s)) return;
    const words = s.trim().split(/\s+/);
    const lastTok = words[words.length - 1];
    if (/^\d+[a-d]$/.test(lastTok) || /\d:\d+[a-d]$/.test(lastTok)) return; // "1:5b", "5a"
    const w = (lastTok.match(/[A-Za-z]+$/) || [''])[0].toLowerCase();
    const brokenOff = words.length >= 3 && w.length >= 2 && typeof known === 'function' && !known(w);
    if (!brokenOff && !(i === lastIdx && words.length >= 8)) return;
    out.push({ start: start + s.length - lastTok.length, end: start + s.length,
      msg: 'This sentence does not end: “…' + words.slice(-6).join(' ') + '”. Finish it, or end it with a full stop.' });
  });
  return out;
}
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < low) low = cur[j];
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
const INDEX_CACHE = new WeakMap();
/**
 * From the whole KJV ([[key, text], ...]): every word it uses (lower case), and its names — words
 * it writes with a capital in the middle of a sentence and never in lower case (Parosh, Nebuchadnezzar).
 */
export function kjvWordIndex(verses) {
  let ix = INDEX_CACHE.get(verses);
  if (ix) return ix;
  const words = new Set();
  const midCap = new Map();
  const lowerSeen = new Set();
  for (const [, tx] of verses) {
    const toks = String(tx || '').match(/[A-Za-z][A-Za-z']*[A-Za-z]|[A-Za-z]|[.!?:;]/g) || [];
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i];
      if (!/[A-Za-z]/.test(w)) continue;
      const k = w.toLowerCase().replace(/'s$/, '');
      words.add(k);
      if (w[0] === w[0].toLowerCase()) { lowerSeen.add(k); continue; }
      const prev = toks[i - 1];
      if (prev && /[A-Za-z]/.test(prev)) midCap.set(k, (midCap.get(k) || 0) + 1);
    }
  }
  const names = [];
  midCap.forEach((f, k) => { if (!lowerSeen.has(k) && k.length >= 3) names.push({ l: k, w: k.charAt(0).toUpperCase() + k.slice(1), f }); });
  names.sort((a, b) => b.f - a.f);
  ix = { words, names };
  INDEX_CACHE.set(verses, ix);
  return ix;
}
const SUFFIX_FORM = /(ian|ians|ite|ites|ish|ic|an|ans|ese|ism)$/;
/**
 * A name cut off or misspelled: a capitalised word, not at the start of a sentence, that the KJV
 * does not have, and that is the start of a KJV name (Nebu → Nebuchadnezzar, Athalia → Athaliah)
 * or a letter or two from one (Nebuchadnezer → Nebuchadnezzar).
 * index: kjvWordIndex(...). ok: words you said are fine. Returns [{ start, end, from, to: [names], msg }].
 */
// v8.53.4: names every Bible dictionary uses that the KJV itself does not (Babylonia): right as they are.
const KNOWN = new Set(('babylonia phoenicia septuagint syriac mishna mishnah talmud targum masoretic thebes susa shephelah chaldee anakim asherah harran colossae ' +
  'simeonite simeonites kohathite nazirite nazirites arimathea stoics philo josephus hallel hillel shechinah shekinah cushites clopas kinnereth akabah aqaba amarna anatolia ' +
  'canaanites tigris damascene elephantine persepolis achaemenid seleucid ptolemy hellenistic maccabees maccabean sadducee transjordan levant tiglath').split(' '));
export function nameSlips(text, index, ok, bookNames, english) {
  const t = String(text || '');
  if (!index || !index.words || !index.words.size) return [];
  const books = (bookNames || []).map((b) => b.toLowerCase().replace(/\s+/g, ''));
  const quoted = [];
  for (const m of t.matchAll(/"[^"\n]*"|“[^”\n]*”/g)) quoted.push([m.index, m.index + m[0].length]);
  const out = [];
  const seen = new Set();
  for (const m of t.matchAll(/(?<![A-Za-z'’])([A-Z][a-z]{3,})(?:['’]s)?(?![A-Za-z])/g)) {
    const w = m[1], k = w.toLowerCase();
    if (seen.has(k) || KNOWN.has(k) || index.words.has(k) || (ok && ok.has(k)) || (english && english.has(k))) continue;
    if (quoted.some(([s, e]) => m.index >= s && m.index < e)) continue;
    // the first word of a sentence, a line, or after "—", "•" or ":" has a capital anyway
    // (a long name is still checked there: Nebuchadnezer is no English word)
    const starts = /(^|[.!?]["”’)]*\s+|\n[\s•*\-–—]*|[—–]\s*|[•*]\s*|:\s*|\(\s*)$/.test(t.slice(Math.max(0, m.index - 6), m.index));
    if (starts && k.length < 9) continue;
    if (books.some((b) => b.startsWith(k))) continue; // Chron, Deut: a book, shortened
    seen.add(k);
    // cut off: the start of a name (not only a plural: Babylonian / Babylonians)
    let to = starts ? [] : index.names.filter((n) => n.l.startsWith(k) && n.l !== k + 's' && n.l !== k + 'es').slice(0, 3).map((n) => n.w);
    let why = 'cut off';
    if (!to.length && k.length >= 6) {
      const max = k.length >= 9 ? 2 : 1;
      let best = max + 1;
      const close = [];
      for (const n of index.names) {
        if (k.startsWith(n.l)) continue;
        let pre = 0;
        while (pre < k.length && k[pre] === n.l[pre]) pre++;
        if (pre >= Math.min(k.length, n.l.length) - 3 && (SUFFIX_FORM.test(k) || SUFFIX_FORM.test(n.l))) continue; // a different ending: Babylonian / Babylonish
        const d = editDistance(k, n.l, max);
        if (d < best) { best = d; close.length = 0; }
        if (d === best && d <= max) close.push(n.w);
      }
      to = close.slice(0, 3);
      why = 'spelled';
    }
    // v8.57.0: a letter doubled in a short name: Ezzra → Ezra.
    if (!to.length && k.length === 5) {
      const one = [...k].map((c, i) => (c === k[i + 1] ? k.slice(0, i) + k.slice(i + 1) : '')).filter(Boolean);
      to = index.names.filter((n) => one.includes(n.l)).slice(0, 3).map((n) => n.w);
      why = 'spelled';
    }
    if (!to.length) continue;
    out.push({ start: m.index, end: m.index + w.length, from: w, to,
      msg: why === 'cut off' ? '“' + w + '” is not a name in the KJV. Did you mean ' + to.join(' or ') + '?' : '“' + w + '” is not how the KJV spells it: ' + to.join(' or ') + '?' });
  }
  return out;
}

// ---------- Check your writing: everything, as the app and checks/writing-check.mjs run it ----------
// ctx: checkText's, and { vocab: { lower, freq } (KJV words, for typing slips), ok: Set (words you said are fine) }.
const WC_ERRORS = /^(Spelling\?|Word twice)$/;
/** A typing slip of writing-check.js as it is shown, everywhere: { kind, severity, at, msg, fixes } (v8.83.0). */
export function slipIssue(t, x) {
  const shown = (w) => (w.trim() ? '“' + w.trim() + '”' : w ? 'a space' : 'take it out');
  if (x.to == null) { return { kind: 'writing', severity: 'error', refIdx: -1, at: x.start, msg: x.why + ' “' + x.from.trim() + ' …”', fixes: [], span: [x.start, x.end] }; }
  // v8.15.4: spaces are named by the word before them ("two spaces after “items”"), not "a space → a space".
  const prevW = (t.slice(0, x.start).match(/(\S+)\s*$/) || [])[1] || '';
  const spaces = !String(x.from).trim() && !String(x.to).trim();
  const msg = spaces
    ? (x.from.length > 1 && x.to.length === 1 ? x.from.length + ' spaces in a row' : x.why.replace(/\?$/, '')) + (prevW ? ' after “' + prevW.replace(/[.,;:!?"”’)]+$/, '') + '”' : '') + ': make it one space'
    : x.why.replace(/\?$/, '') + ': ' + shown(x.from) + ' → ' + shown(x.to);
  return { kind: 'writing', severity: WC_ERRORS.test(x.why) ? 'error' : 'tip', refIdx: -1, at: x.start, word: x.word || '',
    msg,
    fixes: [{ label: 'Fix', start: x.start, end: x.end, raw: x.from, with: x.to }].concat(x.word ? [{ label: 'It is right', ok: x.word }] : []) };
}
export async function checkAll(text, ctx) {
  const t = String(text || '');
  const res = await checkText(t, ctx);
  const add = [];
  const english = ctx.english || new Set();
  const kjvIx = kjvWordIndex(await ctx.allVerses());
  const known = (w) => english.has(w) || kjvIx.words.has(w) || (ctx.ok && ctx.ok.has(w));
  // v8.43.2: the Hebrew written out by the app, "(בְּנָא, ben-aw', Strong's H1124)", is not English to spell-check.
  const lex = [...t.matchAll(/\([^()\n]*Strong['’]s [HG]\d+[^()\n]*\)/g)].map((m) => [m.index, m.index + m[0].length]);
  const inLex = (a) => lex.some(([s0, e0]) => a >= s0 && a < e0);
  // v8.66.0: a verse's key point is a note, written with no full stop
  if (!ctx.point) unfinishedSentences(t, known).forEach((x) => add.push({ kind: 'unfinished', severity: 'error', refIdx: -1, at: x.start, msg: x.msg, fixes: [] }));
  const ok = ctx.ok || new Set();
  const names = nameSlips(t, kjvIx, ok, (ctx.books || []).map((b) => b.name), english);
  names.filter((x) => !inLex(x.start)).forEach((x) => add.push({ kind: 'name', severity: 'error', refIdx: -1, at: x.start, msg: x.msg, word: x.from.toLowerCase(),
    fixes: x.to.map((n) => ({ label: 'Use ' + n, start: x.start, end: x.end, raw: x.from, with: n })).concat([{ label: 'It is right', ok: x.from.toLowerCase() }]) }));
  // v8.54.0: an English word where a name you use was meant: "Era tells the Hebrews" in a note about Ezra.
  const used = [ctx.bookName, ...(t.match(/(?<=[a-z,;] )[A-Z][a-z]{2,}\b/g) || []).filter((w, i, l) => kjvIx.names.some((n) => n.w === w) && l.indexOf(w) !== i)].filter((w) => w && /^[A-Z][a-z]{3,}$/.test(w));
  for (const m of t.matchAll(/(?<![A-Za-z'’"“])([A-Z][a-z]{2,})(?![A-Za-z'’])/g)) {
    const k = m[1].toLowerCase();
    if (kjvIx.words.has(k) || ok.has(k) || !english.has(k) || names.some((n) => n.start === m.index)) continue;
    const to = used.find((u) => { const l = u.toLowerCase(); return l.length === k.length + 1 && [...l].some((c, i) => l.slice(0, i) + l.slice(i + 1) === k); });
    if (to && !inLex(m.index)) add.push({ kind: 'name', severity: 'error', refIdx: -1, at: m.index, msg: '“' + m[1] + '”: did you mean ' + to + '?', word: k,
      fixes: [{ label: 'Use ' + to, start: m.index, end: m.index + m[1].length, raw: m[1], with: to }, { label: 'It is right', ok: k }] });
  }
  writingCheck(t, { vocab: ctx.vocab, ok, english }).forEach((x) => {
    if (names.some((n) => x.start < n.end && x.end > n.start)) return;
    if (inLex(x.start)) return;
    if (/^Spelling/.test(x.why) && res.refs.some((r) => x.start >= r.start && x.end <= r.end)) return; // "ver. 62", "verese 62": read as a verse
    add.push(slipIssue(t, x));
  });
  // v8.43.2: "In Ezra 5 the KJV renders it … (v2, v3 …)" in a box about one section (B′) names
  // verses outside it: a reader takes it as what B′ says. Keep only the box's verses, written out.
  if (ctx.scope && ctx.scope.nums && ctx.scope.nums.size) {
    for (const s of findRendersSentences(t)) {
      const outside = s.groups.some((g) => g.nums.some((n) => !ctx.scope.nums.has(n)));
      if (!outside) continue;
      const kept = s.groups.map((g) => ({ words: g.words, nums: g.nums.filter((n) => ctx.scope.nums.has(n)) })).filter((g) => g.nums.length);
      const words = kept.flatMap((g) => g.words.map((w) => ({ word: w })));
      const pre = (ctx.bookName ? ctx.bookName + ' ' : '') + (ctx.chapter || '') + ':';
      const say = kept.map((g) => g.words.map((w) => '“' + w + '”').join(', ') + ' (' + pre + g.nums.join(', ') + ')').join('; ');
      const keep = words.length > 1 && differentWords(words); // build / builded / building: one word
      let end = s.end;
      while (t[end] === ' ') end++;
      let start = s.start;
      if (!keep) while (start > 0 && t[start - 1] === ' ') start--;
      const raw = t.slice(start, end);
      const withText = keep ? 'In ' + ctx.scope.label + ' the KJV renders it ' + say + '.' + (end > s.end ? ' ' : '') : (end > s.end && start > 0 ? ' ' : '');
      res.issues = res.issues.filter((x) => !(x.kind === 'short' && x.at >= s.start && x.at < s.end));
      add.push({ kind: 'scope', severity: 'error', refIdx: -1, at: s.start,
        msg: 'This lists where the KJV renders the word in all of ' + s.where + ', but this box is about ' + ctx.scope.label + '. ' +
          (keep ? 'In ' + ctx.scope.label + ' only: ' + say + '.' : kept.length ? 'In ' + ctx.scope.label + ' it is ' + say + (words.length > 1 ? ': one English word' : '') + ', so the sentence can go.' : 'The word is not in ' + ctx.scope.label + ' at all, so the sentence can go.'),
        fixes: [{ label: keep ? 'Keep only ' + (ctx.scope.short || ctx.scope.label) + '’s verses' : 'Remove this sentence', start, end, raw, with: withText }] });
    }
  }
  res.issues = res.issues.concat(add.filter((x) => !inEaston(t, x.at))).sort((a, b) => a.at - b.at);
  return res;
}

/**
 * v8.13.2: what the line under a box shows while you write. The sentence you are still typing is
 * not "unfinished", and the word you are still typing is not "cut off" (Nebu… on the way to
 * Nebuchadnezzar): those wait until you go on. Guided's Check your writing reads them all.
 */
export function liveIssues(res, text, settled) {
  const t = String(text || '');
  const end = t.replace(/\s+$/, '').length;
  const lastLine = t.slice(0, end).lastIndexOf('\n') + 1;
  const typing = /\S$/.test(t) && !/[.!?;:)\]"”’]$/.test(t);
  const lastWord = typing ? end - (t.slice(0, end).match(/\S+$/) || [''])[0].length : end + 1;
  return Object.assign({}, res, { issues: res.issues.filter((x) => {
    if (x.kind === 'unfinished' && x.at >= lastLine) return false;
    if (x.kind === 'section' && !settled) return false; // its own verse may still be coming
    // v8.54.0: the small things too, once the sentence they are in is finished: later on, or when you have stopped after it.
    if (x.severity !== 'error' && x.at >= lastLine && !settled) return false;
    if (typing && x.at >= lastWord && x.kind !== 'missing') return false;
    return true;
  }) });
}

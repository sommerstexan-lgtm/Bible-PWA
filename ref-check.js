// ---------- v8.12.0: Check the verses you named ----------
// What you write in a study names verses: "Ezra 2:3", "1:5a", "v3", "vv. 7–11". This reads each
// one, and checks it against the KJV:
//   · the verse is there (no Ezra 1:12: Ezra 1 has 11 verses);
//   · words in "quotes" beside it are in it (and, if not, where they are);
//   · a name beside it (Parosh) is in it, when the name is in only a few verses (and where it is);
//   · a number beside it (2,172) is in it, written in words as the KJV does (and where it is);
//   · "v3" says which chapter it means (a reader of the note has only the note).
// It suggests a verse only when the words, name or number put it there: it never guesses.
// Nothing here changes what you wrote: a fix is offered, and made only when you tap it.

const NAME_SKIP = new Set(('I God Lord LORD Jesus Christ Holy Ghost Spirit Bible KJV Scripture Scriptures Hebrew Hebrews Greek ' +
  'Old New Testament Connects Still What Main Words Shows Read Key Point Overview Before After Then Now The A An And But ' +
  'He She It They We You His Her Their Our This That These Those There Here When Where Who Why How If So Yet For Or Nor ' +
  'In On At To Of By As With From Into Unto Upon Not No All Every Each One Both Some Many Most Clearer Toward Together ' +
  'Teaching Study Chapter Section Sections Part Parts Pair Pairs Verse Verses Note Notes General Guided Lean Full ' +
  'Father Son Almighty Most High Creator Saviour Savior Messiah King Kings Prince Priest Prophet Amen ' +
  'Sabbath Passover Pentecost Monday Tuesday Wednesday Thursday Friday Saturday Sunday ' +
  'January February March April May June July August September October November December').split(/\s+/));

/** Lower case, letters and digits only, one space between words. */
export function normWords(s) {
  return String(s || '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/'s\b/g, '').replace(/[^a-z0-9']+/g, ' ').replace(/'/g, '').trim();
}

function bookRe(books) {
  const names = books.map((b) => b.name).concat(['Psalm']).sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
  return new RegExp('(?<![A-Za-z])(' + names.join('|') + ')\\s+(\\d{1,3}):(\\d{1,3})([a-d]?)(?:\\s*[–—-]\\s*(?:(\\d{1,3}):)?(\\d{1,3})([a-d]?))?(?![\\d:])', 'g');
}
const SHORT_RE = /(?<![\w:.–—-])(\d{1,3}):(\d{1,3})([a-d]?)(?:\s*[–—-]\s*(?:(\d{1,3}):)?(\d{1,3})([a-d]?))?(?![\w:]|\s*(?:am|pm|a\.m|p\.m)\b)/gi;
const V_RE = /(?<![A-Za-z])(?:vv?\.?\s*|verses?\s+)(\d{1,3})([a-d]?)(?:\s*[–—-]\s*(\d{1,3})([a-d]?))?(?![\d:])/gi;
let BOOK_RE_CACHE = null;
let CH_RE_CACHE = null;

/**
 * Every verse named in text. ctx: { books: [{ id, name }], bookId, bookName, chapter }.
 * Returns [{ start, end, raw, bookId, bookName, c1, v1, c2, v2, form: 'full' | 'short' | 'v', label }]
 */
export function findRefs(text, ctx) {
  const t = String(text || '');
  const books = ctx.books || [];
  if (!BOOK_RE_CACHE || BOOK_RE_CACHE.books !== books) BOOK_RE_CACHE = { books, re: bookRe(books) };
  const byName = (n) => {
    const k = n.replace(/\s+/g, ' ').toLowerCase();
    return books.find((b) => b.name.toLowerCase() === k) || (k === 'psalm' ? books.find((b) => b.name === 'Psalms') : null);
  };
  const out = [];
  const taken = (s, e) => out.some((r) => s < r.end && e > r.start);
  const push = (r) => { if (!taken(r.start, r.end)) out.push(r); };
  let m;
  const re = BOOK_RE_CACHE.re;
  re.lastIndex = 0;
  while ((m = re.exec(t))) {
    const b = byName(m[1]);
    if (!b) continue;
    const c1 = +m[2], v1 = +m[3];
    const c2 = m[5] ? +m[5] : c1, v2 = m[6] ? +m[6] : v1;
    push({ start: m.index, end: m.index + m[0].length, raw: m[0], bookId: b.id, bookName: b.name, c1, v1, c2, v2, form: 'full' });
  }
  if (ctx.bookId) {
    SHORT_RE.lastIndex = 0;
    while ((m = SHORT_RE.exec(t))) {
      const c1 = +m[1], v1 = +m[2];
      const c2 = m[4] ? +m[4] : c1, v2 = m[5] ? +m[5] : v1;
      push({ start: m.index, end: m.index + m[0].length, raw: m[0], bookId: ctx.bookId, bookName: ctx.bookName, c1, v1, c2, v2, form: 'short' });
    }
    if (ctx.chapter) {
      V_RE.lastIndex = 0;
      while ((m = V_RE.exec(t))) {
        const v1 = +m[1], v2 = m[3] ? +m[3] : v1;
        push({ start: m.index, end: m.index + m[0].length, raw: m[0], bookId: ctx.bookId, bookName: ctx.bookName, c1: +ctx.chapter, v1, c2: +ctx.chapter, v2, form: 'v' });
      }
    }
  }
  out.sort((a, b) => a.start - b.start);
  out.forEach((r) => { r.label = refLabel(r.bookName, r.c1, r.v1, r.c2, r.v2); });
  return out;
}

export function refLabel(bookName, c1, v1, c2, v2) {
  let s = bookName + ' ' + c1 + ':' + v1;
  if (c2 !== c1) s += '–' + c2 + ':' + v2;
  else if (v2 !== v1) s += '–' + v2;
  return s;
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
    out.push({ start: s, end: m.index + 1 });
    s = m.index + m[0].length;
  }
  if (s < t.length) out.push({ start: s, end: t.length });
  return out;
}

/** "Quoted words" in a stretch of text: [{ start, end, text, parts }] — parts split at … or ... */
export function quotesIn(text, from, to) {
  const t = String(text || '').slice(from, to);
  const out = [];
  const re = /["“]([^"“”\n]{2,400})["”]/g;
  let m;
  while ((m = re.exec(t))) {
    const parts = m[1].split(/\.\.\.|…/).map(normWords).filter((p) => p.length >= 2);
    if (parts.length) out.push({ start: from + m.index, end: from + m.index + m[0].length, text: m[1], parts });
  }
  return out;
}

const NORM_CACHE = new WeakMap(); // the whole KJV, read once for finding words
const keyOf = (bookId, c, v) => bookId + '.' + c + '.' + v;
const orderOf = (books) => new Map(books.map((b, i) => [b.id, i]));

/**
 * ctx: { books, bookId, bookName, chapter, getText(key) async → text | null,
 *        allVerses() async → [[key, text], ...] (the whole KJV, for finding where words are),
 *        numberHits(unit) → (text) → ranges }
 * Returns { refs: [...findRefs + { keys, missing }], issues: [{ kind, severity, refIdx, msg, fixes }] }
 * A fix: { label, start, end, raw, with } — put `with` in place of `raw` at start..end.
 */
export async function checkText(text, ctx) {
  const t = String(text || '');
  const refs = findRefs(t, ctx);
  const issues = [];
  const nameOf = (id) => ((ctx.books || []).find((b) => b.id === id) || {}).name || id;
  const pos = orderOf(ctx.books || []);
  // The verses of each reference, and whether they are there.
  for (const r of refs) {
    r.keys = [];
    r.texts = [];
    r.missing = '';
    if (await ctx.getText(keyOf(r.bookId, r.c1, 1)) == null) {
      let n = r.c1 - 1;
      while (n > 0 && await ctx.getText(keyOf(r.bookId, n, 1)) == null) n--;
      r.missing = r.bookName + ' has ' + n + ' chapter' + (n === 1 ? '' : 's') + '.';
    } else {
      for (let c = r.c1; c <= r.c2 && !r.missing; c++) {
        const to = c === r.c2 ? r.v2 : 999;
        for (let v = c === r.c1 ? r.v1 : 1; v <= to; v++) {
          const tx = await ctx.getText(keyOf(r.bookId, c, v));
          if (tx == null) {
            if (to === 999 && v > 1) break;
            let n = v - 1;
            while (n > 0 && await ctx.getText(keyOf(r.bookId, c, n)) == null) n--;
            if (await ctx.getText(keyOf(r.bookId, c, 1)) == null) r.missing = r.bookName + ' has no chapter ' + c + '.';
            else r.missing = r.bookName + ' ' + c + ' has ' + n + ' verses.';
            break;
          }
          r.keys.push(keyOf(r.bookId, c, v));
          r.texts.push(tx);
          if (r.keys.length > 200) break;
        }
      }
    }
  }
  refs.forEach((r, i) => {
    if (r.missing) issues.push({ kind: 'missing', severity: 'error', refIdx: i, msg: 'There is no ' + r.label + '. ' + r.missing, fixes: [] });
  });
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
    const full = nameOf(b) + ' ' + c + ':' + v;
    const w = r.form === 'short' && b === r.bookId ? c + ':' + v : full;
    return { label: 'Use ' + full, start: r.start, end: r.end, raw: r.raw, with: w, key: k };
  });
  // One mistake, one line: a name or number that points where a quote already points is not said twice.
  const add = (iss, keys) => {
    const prev = issues.filter((x) => x.refIdx === iss.refIdx && x.keys);
    if (iss.kind !== 'quote' && keys.length && prev.some((x) => x.keys.some((k) => keys.includes(k)))) return;
    iss.keys = keys;
    issues.push(iss);
  };
  const nearest = (list, at) => list.reduce((best, r) => (!best || Math.abs(r.start - at) < Math.abs(best.start - at) ? r : best), null);
  // Sentence by sentence: what the words beside each reference say.
  for (const sn of sentences(t)) {
    // a verse that is not there is still checked: the words beside it say where it should be
    const here = refs.filter((r) => r.start >= sn.start && r.start < sn.end);
    if (!here.length) continue;
    const named = ' ' + normWords(here.map((r) => r.texts.join(' ')).join(' ')) + ' ';
    const namedRaw = here.map((r) => r.texts.join(' ')).join(' ');
    const where = here.map((r) => r.label).join(', ');
    // "Quoted words"
    const qs = quotesIn(t, sn.start, sn.end);
    for (const q of qs) {
      if (q.parts.every((p) => named.includes(' ' + p + ' '))) continue;
      const r = nearest(here, q.start);
      const vs = await verses();
      const keys = sortHere(vs.filter((x) => q.parts.every((p) => x.n.includes(' ' + p + ' '))).map((x) => x.k));
      const short = q.text.length > 40 ? q.text.slice(0, 38).replace(/\s+\S*$/, '') + '…' : q.text;
      add({ kind: 'quote', severity: 'error', refIdx: refs.indexOf(r),
        msg: '“' + short + '” is not in ' + where + '.' + (keys.length ? ' It is in ' + keys.slice(0, 4).map((k) => { const [b, c, v] = k.split('.'); return nameOf(b) + ' ' + c + ':' + v; }).join(', ') + (keys.length > 4 ? ' and ' + (keys.length - 4) + ' more' : '') + '.' : ' These words are not found together in the KJV as written: check the quote.'),
        fixes: fixesFor(r, keys) }, keys);
    }
    const outsideQuotes = (i) => !qs.some((q) => i >= q.start && i < q.end);
    const outsideRefs = (i, e) => !refs.some((r) => i < r.end && e > r.start);
    // A name (Parosh) that is in only a few verses
    const sText = t.slice(sn.start, sn.end);
    const nameRe = /(?<![A-Za-z'’])([A-Z][a-z]{2,})(?:['’]s)?(?![A-Za-z])/g;
    let m;
    const seenNames = new Set();
    while ((m = nameRe.exec(sText))) {
      const at = sn.start + m.index;
      const w = m[1];
      if (seenNames.has(w) || NAME_SKIP.has(w) || !outsideQuotes(at) || !outsideRefs(at, at + w.length)) continue;
      seenNames.add(w);
      const first = /^\W*$/.test(t.slice(sn.start, at));
      if (first) continue;
      if (new RegExp('(?<![A-Za-z])' + w + '(?![A-Za-z])').test(namedRaw)) continue;
      const vs = await verses();
      const reCase = new RegExp('(?<![A-Za-z])' + w + '(?![a-z])');
      const lw = ' ' + w.toLowerCase() + ' ';
      const hits = vs.filter((x) => x.n.includes(lw));
      if (!hits.length || hits.length > 8 || !hits.every((x) => reCase.test(x.tx))) continue;
      const r = nearest(here, at);
      const keys = sortHere(hits.map((x) => x.k));
      add({ kind: 'name', severity: 'error', refIdx: refs.indexOf(r),
        msg: w + ' is not in ' + where + '. ' + w + ' is in ' + keys.slice(0, 4).map((k) => { const [b, c, v] = k.split('.'); return nameOf(b) + ' ' + c + ':' + v; }).join(', ') + (keys.length > 4 ? ' and ' + (keys.length - 4) + ' more' : '') + '.',
        fixes: fixesFor(r, keys) }, keys);
    }
    // A number (2,172), as the KJV writes it in words
    if (typeof ctx.numberHits === 'function') {
      const numRe = /(?<![\d:.,])(\d{1,3}(?:,\d{3})+|\d{2,7})(?![\d:]|,\d)/g;
      while ((m = numRe.exec(sText))) {
        const at = sn.start + m.index;
        if (!outsideQuotes(at) || !outsideRefs(at, at + m[0].length)) continue;
        const n = Number(m[1].replace(/,/g, ''));
        if (!(n >= 10)) continue;
        const hit = ctx.numberHits(m[1]);
        if (!hit) continue;
        if (here.some((r) => r.texts.some((tx) => hit(tx).length || tx.includes(m[1])))) continue;
        const vs = await verses();
        const keys = sortHere(vs.filter((x) => hit(x.tx).length).map((x) => x.k));
        if (!keys.length || keys.length > 8) continue;
        const r = nearest(here, at);
        add({ kind: 'number', severity: 'error', refIdx: refs.indexOf(r),
          msg: m[1] + ' is not in ' + where + '. It is in ' + keys.slice(0, 4).map((k) => { const [b, c, v] = k.split('.'); return nameOf(b) + ' ' + c + ':' + v; }).join(', ') + (keys.length > 4 ? ' and ' + (keys.length - 4) + ' more' : '') + '.',
          fixes: fixesFor(r, keys) }, keys);
      }
    }
  }
  // v8.13.1: a chapter with no verse where a verse is wanted: "Ezra 1:" (the verse left out),
  // "(Ezra 1)" as a citation, or "Ezra 1" beside words in "quotes" (and which verse has them).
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
    if (refs.some((r) => start < r.end && end > r.start)) continue;
    const after = t.slice(end, end + 12);
    if (/^\s*[–—-]\s*\d/.test(after)) continue; // Ezra 1–2: chapters
    const colon = cm[3] === ':';
    if (colon && /^\s*[A-Za-z"“(]/.test(after)) continue; // "The shape of Ezra 1: A B C" — a colon in a sentence
    const b = (ctx.books || []).find((x) => x.name.toLowerCase() === cm[1].replace(/\s+/g, ' ').toLowerCase()) || (ctx.books || []).find((x) => x.name === 'Psalms');
    if (!b) continue;
    const ch = +cm[2];
    const sn = sns.find((x) => start >= x.start && start < x.end) || { start: 0, end: t.length };
    const qs = quotesIn(t, sn.start, sn.end);
    const cited = /\(\s*$/.test(t.slice(Math.max(0, start - 3), start)) && /^\s*\)/.test(t.slice(end - (colon ? 1 : 0), end + 3));
    const nearQuote = qs.some((q) => Math.abs(q.end - start) <= 4 || Math.abs(end - q.start) <= 4);
    if (!colon && !cited && !nearQuote) continue; // "In Ezra 1 the writer…" names the chapter, rightly
    const label = b.name + ' ' + ch;
    let keys = [];
    if (qs.length) {
      const vs = await verses();
      const pre = b.id + '.' + ch + '.';
      keys = sortHere(vs.filter((x) => x.k.startsWith(pre) && qs.some((q) => q.parts.every((p) => x.n.includes(' ' + p + ' ')))).map((x) => x.k));
    }
    const raw = t.slice(start, end);
    const fixes = keys.slice(0, 4).map((k) => { const [, c, v] = k.split('.'); return { label: 'Use ' + b.name + ' ' + c + ':' + v, start, end, raw, with: b.name + ' ' + c + ':' + v, key: k }; });
    issues.push({ kind: 'chapter', severity: 'error', refIdx: -1, at: start, keys,
      msg: '“' + raw.trim() + '” has no verse number.' + (keys.length ? ' The words in quotes are in ' + keys.slice(0, 4).map((k) => { const [, c, v] = k.split('.'); return b.name + ' ' + c + ':' + v; }).join(', ') + '.' : ' Which verse of ' + label + ' do you mean?'),
      fixes });
  }
  // "v3": a reader of the note has only the note.
  refs.forEach((r, i) => {
    if (r.form !== 'v' || r.missing || issues.some((x) => x.refIdx === i)) return;
    issues.push({ kind: 'short', severity: 'tip', refIdx: i, msg: '“' + r.raw.trim() + '” here means ' + r.label + '. Written out, a reader of your note knows which chapter.',
      fixes: [{ label: 'Write ' + r.label, start: r.start, end: r.end, raw: r.raw, with: r.label }] });
  });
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
 * A paragraph that stops without ending: "…originally taken by Nebu". Only a paragraph of 5 words
 * or more that ends on a letter (not . ? ! : ; ) ” or a verse, number or heading).
 * Returns [{ start, end, msg }].
 */
export function unfinishedSentences(text) {
  const t = String(text || '');
  const out = [];
  let at = 0;
  for (const line of t.split('\n')) {
    const start = at;
    at += line.length + 1;
    const s = line.replace(/\s+$/, '');
    if (!s.trim()) continue;
    const words = s.trim().split(/\s+/);
    if (words.length < 5 || HEADING_SKIP(s)) continue;
    if (!/[A-Za-z]$/.test(s)) continue;
    const lastTok = words[words.length - 1];
    if (/^\d+[a-d]$/.test(lastTok) || /\d:\d+[a-d]$/.test(lastTok)) continue; // "1:5b", "5a"
    const tail = words.slice(-6).join(' ');
    out.push({ start: start + s.length - lastTok.length, end: start + s.length,
      msg: 'This sentence does not end: “…' + tail + '”. Finish it, or end it with a full stop.' });
  }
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
export function nameSlips(text, index, ok, bookNames) {
  const t = String(text || '');
  if (!index || !index.words || !index.words.size) return [];
  const books = (bookNames || []).map((b) => b.toLowerCase().replace(/\s+/g, ''));
  const quoted = [];
  for (const m of t.matchAll(/"[^"\n]*"|“[^”\n]*”/g)) quoted.push([m.index, m.index + m[0].length]);
  const out = [];
  const seen = new Set();
  for (const m of t.matchAll(/(?<![A-Za-z'’])([A-Z][a-z]{3,})(?:['’]s)?(?![A-Za-z])/g)) {
    const w = m[1], k = w.toLowerCase();
    if (seen.has(k) || index.words.has(k) || (ok && ok.has(k))) continue;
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
    if (!to.length) continue;
    out.push({ start: m.index, end: m.index + w.length, from: w, to,
      msg: why === 'cut off' ? '“' + w + '” is not a name in the KJV. Did you mean ' + to.join(' or ') + '?' : '“' + w + '” is not how the KJV spells it: ' + to.join(' or ') + '?' });
  }
  return out;
}

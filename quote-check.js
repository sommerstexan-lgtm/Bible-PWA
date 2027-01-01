// ---------- Quotation marks and references (v8.44.0) ----------
// Part of ✓ Check writing and Check your writing: what a reader needs to tell the KJV's words from yours.
//  1. A quotation mark opened and never closed, or closed and never opened.
//  2. The KJV's own words (6 or more in a row, from this chapter) with no quotation marks.
//  3. Quoted words of the KJV with no verse named for them: each quotation of a line needs its own (v8.49.6), also when it runs
//     over two verses, leaves words out with …, is from another book, or is a word off.
//     Words that stand in several verses ("Ezra the priest, the scribe": 7:11 and 7:21, v8.49.3): the verse of the box's
//     own section; when several are left, each is offered in x.or: [{ label, to }], and x.to is the first.
// Returns findings as writing-check.js does: { start, end, from, to, why, word: '', guess: true }; to is null
// when only you can say where the mark goes. Tested in checks/writing-check.mjs (part 4).
import { AND_WORDS } from './ref-check.js';
const tokens = (t) => [...String(t).matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)?/g)].map((m) => ({ w: m[0].toLowerCase().replace(/’/g, "'"), raw: m[0], a: m.index, b: m.index + m[0].length }));
// A verse named: Ezra 7:7, 7:1–5, 7:71 and 72, v. 7, or (7) by itself.
const REFS = new RegExp(/(?:\d+\s*:\s*|\bvv?\.?\s?|\bvss?\.?\s?|\bver\.\s?|\bverses?\s+(?:numbers?\s+)?|\((?=\d+[a-d]?(?:\s?[–,-]\s?\d+[a-d]?)*\)))/.source + '(\\d+[a-d]?(?:\\s?[–,-]\\s?\\d+[a-d]?(?!\\s*:)|,?\\s*(?:and|or|&|to|through|thru)\\s*\\d{1,3}[a-d]?(?![\\d:]|,\\d{3})' + AND_WORDS + ')*)', 'gi');
const names = (list, n) => list.replace(/\s*(?:to|through|thru)\s*/gi, '–').replace(/,?\s*(?:and|or|&)\s*/gi, ',').split(',').some((x) => { const [a, b] = x.split(/[–-]/).map((y) => parseInt(y, 10)); return b ? n >= a && n <= b : a === n; });

/** Is a verse named for this quotation (pairs[i], whose words stand in the verses ns)? v8.49.6: each quotation needs its own.
 *  Yes: one right after it (three words at most between, "in Ezra 7:7"), or its own verse further on before the next quotation;
 *  the verse after the next quotation only when nothing but "and", "or" or a comma joins the two ("…" and "…" (Ezra 7:7));
 *  or its own verse ahead of it in the same sentence (Ezra 7:7 says "…"). The (Ezra 7:7) that closes an earlier quotation belongs to that
 *  one, and a verse in brackets further back, "(v2) forth (H5186 …). Make room "…"", to the words it stands with (v8.51.1). */
const JOINED = /^[\s,;:.&—–-]*(?:(?:and|or|nor|but|then|also|with)[\s,]*){0,2}$/i;
function named(line, pairs, i, ns) {
  const [a, b] = pairs[i], next = pairs[i + 1] ? pairs[i + 1][0] : line.length;
  const own = (list) => ns.some((n) => names(list, n));
  return [...line.matchAll(REFS)].some((m) => {
    const at = m.index;
    if (pairs.some(([x, y]) => at >= x && at < y)) return false;
    if (at >= b && at < next) return own(m[1]) || tokens(line.slice(b, at)).length <= 3;
    if (at >= b) {
      for (let k = i; pairs[k + 1] && pairs[k + 1][0] < at; k++) if (!JOINED.test(line.slice(pairs[k][1], pairs[k + 1][0]))) return false;
      return own(m[1]);
    }
    if (!own(m[1]) || pairs.some(([, y]) => y <= at && /^[\s.,;:]*[(\[][^)\]"“”]*$/.test(line.slice(y, at + 1)))) return false;
    if (/^\s*•[^—]*$/.test(line.slice(0, at)) && /^[^"“”]*\)\s*—/.test(line.slice(at))) return true; // "• grief (Isaiah 53:3, 10) — …": the word's own verses
    // Ahead of it: no new sentence begins between them, and one in brackets stands right before it.
    let gap = line.slice(at + m[0].length, a);
    pairs.forEach(([x, y]) => { if (x > at && y <= a) gap = gap.replace(line.slice(x, y), '""'); });
    if (/[.!?]["”’)\]]*\s+["“‘(\[]*[A-Z]/.test(gap)) return false;
    const back = line.slice(0, at + 1).replace(/\([^()]*\)|\[[^\[\]]*\]/g, '');
    return !/[(\[]/.test(back) || tokens(gap).length <= 3;
  });
}

// A verse's name with its brackets: (Ezra 8:25, 30), (8:25), and Ezra 8:25 without them.
const REF_IN = /\s*(?:\((?:[1-3] )?(?:[A-Z][A-Za-z]+(?: of [A-Z][a-z]+)? )?\d+:\d+[\d:, –-]*[a-d]?\)|(?:[1-3] )?[A-Z][A-Za-z]+ \d+:\d+(?:\s?[–,-]\s?\d+)*)/g;
// Words that name where a quotation is from.
const SOURCE = /\b[HG]\d{1,4}\b|Strong|Easton|Smith|Brown|Thayer|Clarke|Jamieson|Henry|Josephus|dictionary|commentar|encyclop|lexicon|according to|scholar|author|writes|wrote|\bsays?\b|\bsaid\b|\bcalls?\b|\bcalled\b|\bask(?:s|ed)?\b|\bmeans?\b|meaning|https?:|\bp\. ?\d/i;

/** The marks of one line in order: { pairs: [[start, end]], open: [index], close: [index] } (left without a partner),
 *  loose: [index] of opening marks with a space after them (" in the beginning"). */
export function quoteMarks(line) {
  const pairs = [], open = [], close = [], loose = [];
  let at = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c !== '"' && c !== '“' && c !== '”') continue;
    const before = i ? line[i - 1] : ' ', after = line[i + 1] || ' ';
    // A straight mark opens after a space or bracket and before a word; it closes after anything else.
    // v8.46.4: after a ' only when that one opens too ('"Let the work); in "A'" and "the king's'" it closes.
    const lead = /['‘]/.test(before) ? (i > 1 ? line[i - 2] : ' ') : before;
    const opens = c === '“' || (c === '"' && /[\s(\[—–]/.test(lead) && /[A-Za-z0-9'‘(\[….]/.test(after));
    // v8.47.0: “to build” inside "my own words" is a pair within a pair.
    if (c === '“' && at >= 0 && line[at] === '"') { const e = line.indexOf('”', i), s = line.indexOf('"', i); if (e > 0 && s > e) { i = e; continue; } }
    // A mark with a space on both sides opens when none is open and another follows: the space is the slip, not the mark.
    if (!opens && at < 0 && c === '"' && /[\s(]/.test(before) && /\s/.test(after) && line.indexOf('"', i + 1) > 0) { loose.push(i); at = i; continue; }
    if (opens) { if (at >= 0) open.push(at); at = i; }
    else if (at >= 0) { pairs.push([at, i + 1]); at = -1; }
    else if (!(c === '"' && /\d/.test(before))) close.push(i); // 6" is inches
  }
  if (at >= 0) open.push(at);
  return { pairs, open, close, loose };
}

/** How many of the words a stand in b in the same order, close together (within a stretch of b not much longer than a). */
function inOrder(a, b) {
  let best = 0;
  for (let s = 0; s < b.length; s++) {
    if (!a.slice(0, 3).includes(b[s])) continue;
    const c = b.slice(s, s + a.length + 3);
    const row = new Array(c.length + 1).fill(0);
    a.forEach((w) => { let was = 0; c.forEach((x, j) => { const keep = row[j + 1]; row[j + 1] = w === x ? was + 1 : Math.max(row[j + 1], row[j]); was = keep; }); });
    best = Math.max(best, row[c.length]);
  }
  return best;
}

/** Finds words anywhere in the Bible: books [{ id, name, chapters }] → (words) => [{ ref, n }]. The text is gone through once. */
export function bibleFinder(books) {
  let big = '', at = [];
  books.forEach((b) => b.chapters.forEach((c) => c.verses.forEach((v) => { at.push([big.length, b.name + ' ' + c.number + ':' + v.number, Number(v.number)]); big += '| ' + tokens(v.text).map((x) => x.w).join(' ') + ' '; })));
  return (ws) => {
    const s = ' ' + ws.join(' ') + ' ', out = [];
    for (let i = big.indexOf(s); i >= 0 && out.length < 8; i = big.indexOf(s, i + 1)) {
      let lo = 0, hi = at.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (at[m][0] <= i) lo = m; else hi = m - 1; }
      if (!out.some((x) => x.ref === at[lo][1])) out.push({ ref: at[lo][1], n: at[lo][2] });
    }
    return out;
  };
}

/** verses: [{ number, text }] of the chapter the box is about; ref(n) → "Ezra 6:14". */
export function quoteSlips(text, { verses = [], ref = (n) => 'v. ' + n, nums = null, near = null, elsewhere = null } = {}) {
  const t = String(text || '');
  const vt = verses.map((v) => ({ n: Number(v.number), ws: tokens(v.text).map((x) => x.w) }));
  // The longest run of words from toks[i] on that stands in one verse: { len, ns }
  const runAt = (toks, i) => {
    let len = 0, ns = [];
    vt.forEach((v) => {
      for (let k = 0; k < v.ws.length; k++) {
        let L = 0;
        while (i + L < toks.length && k + L < v.ws.length && toks[i + L].w === v.ws[k + L]) L++;
        if (L > len) { len = L; ns = [v.n]; } else if (L && L === len && !ns.includes(v.n)) ns.push(v.n);
      }
    });
    return { len, ns };
  };
  // Where the words of a quotation stand: { refs: ['Ezra 7:11', …], ns: verse numbers, close } or null. Tried in turn: in one verse
  // of the chapter; across two verses; its parts around a “…”; elsewhere in the Bible; in the chapter with a word or two different.
  const run = vt.flatMap((v) => v.ws.map((w) => ({ w, n: v.n })));
  const pick = (ns, most) => {
    const x = [nums, near].map((s) => ns.filter((n) => s && s.has(n))).find((l) => l.length) || ns;
    return x.length && x.length <= most ? { refs: x.map(ref), ns } : null; // a common phrase: no one verse is meant
  };
  const whereOf = (text, qt) => {
    const r = runAt(qt, 0), ws = qt.map((x) => x.w), many = qt.length > 3 ? 6 : 1;
    if (r.len === qt.length) return qt.length === 3 && !(r.ns.length === 1 && qt.some((x, i) => i !== 1 && /^[A-Z][a-z]{4,}$/.test(x.raw) && !/^(God|Lord|House|Israel|Jerusalem|Levites)$/.test(x.raw)) && /[.,;:]["”]$/.test(text)) && elsewhere && elsewhere(ws).length > 3 ? null : pick(r.ns, many); // “house of God”: a phrase used all through the Bible
    if (qt.length < 4) return null;
    const two = [];
    for (let k = 0; k + ws.length <= run.length; k++) if (run[k].w === ws[0] && ws.every((w, j) => run[k + j].w === w)) two.push([run[k].n, run[k + ws.length - 1].n]);
    if (two.length === 1) return { refs: [ref(two[0][0]) + '–' + two[0][1]], ns: two[0] };
    const parts = text.split(/…|\.{3,}/).map(tokens).filter((p) => p.length);
    if (parts.length > 1 && parts.every((p) => p.length > 1 || parts.length === 2)) {
      const all = vt.filter((v) => { let k = 0; return parts.every((p) => { for (; k + p.length <= v.ws.length; k++) if (p.every((x, j) => v.ws[k + j] === x.w)) { k += p.length; return true; } return false; }); }).map((v) => v.n);
      if (all.length) return pick(all, 6);
    }
    const far = elsewhere ? elsewhere(ws) : [];
    if (far.length) return far.length <= 6 ? { refs: far.map((x) => x.ref), ns: far.map((x) => x.n) } : null;
    if (qt.length < 6) return null;
    const alike = vt.map((v) => ({ n: v.n, s: inOrder(ws, v.ws) / ws.length })).filter((x) => x.s >= 0.8).sort((x, y) => y.s - x.s);
    return alike.length && (!alike[1] || alike[1].s < alike[0].s) ? { refs: [ref(alike[0].n)], ns: [alike[0].n], close: true } : null;
  };
  // v8.54.0: six words or more in marks that stand nowhere in the KJV, with no book or writer named beside them. A verse named right
  // beside them is asked about by ref-check.js.
  const notKjv = (line, a, b, text, qt) => {
    if (qt.length < 6 || /^["“]?[^A-Za-z]*$/.test(text)) return false;
    const by = line.slice(Math.max(0, a - 90), a) + ' ' + line.slice(b, b + 70);
    if (SOURCE.test(by) || /^[\s,;:(]{0,4}(?:[1-3] )?(?:[A-Z][A-Za-z]+ )?\d+:\d/.test(line.slice(b)) || /\d[a-d]?[\s)]*[—–:-]?\s*$/.test(line.slice(Math.max(0, a - 8), a))) return false;
    const ws = qt.map((x) => x.w);
    // any five of its words together in the KJV: a quotation, though not an exact one
    for (let k = 0; k + 5 <= ws.length; k++) if (runAt(qt, k).len >= 5 || elsewhere(ws.slice(k, k + 5)).length) return false;
    return true;
  };
  const out = [];
  let base = 0;
  t.split('\n').forEach((line) => {
    const at0 = base;
    base += line.length + 1;
    if (/^\s*(#|\||[-–—=]{3,}|⏱)/.test(line) || !/[A-Za-z]/.test(line)) return;
    const add = (a, b, to, why) => out.push({ start: at0 + a, end: at0 + b, from: line.slice(a, b), to, why, word: '', guess: true });
    const q = quoteMarks(line);
    const toks = tokens(line);
    const used = q.pairs.slice();
    q.open.forEach((i) => {
      const k = toks.findIndex((x) => x.a > i);
      const r = k >= 0 && toks[k].a - i <= 2 ? runAt(toks, k) : { len: 0 };
      const mark = line[i] === '“' ? '”' : '"';
      if (r.len >= 3) { const e = toks[k + r.len - 1].b; add(i, e, line.slice(i, e) + mark, 'Quotation mark never closed'); used.push([i, e]); }
      else { const e = Math.min(line.length, i + 40); add(i, e, null, 'Quotation mark never closed: add one where the quoted words end'); used.push([i, e]); }
    });
    q.close.forEach((i) => { const a = Math.max(0, i - 40); add(a, i + 1, null, 'Closing quotation mark with no opening one: add one where the quoted words begin'); used.push([a, i + 1]); });
    q.loose.forEach((i) => { const e = i + 1 + line.slice(i + 1).match(/^\s+\S*/)[0].length; add(i, e, '"' + line.slice(i + 1, e).trimStart(), 'A space after the opening quotation mark'); });
    // v8.49.5: "have freely offered " (Ezra 7:15)
    q.pairs.forEach(([a, b]) => {
      const m = /\S*\s+$/.exec(line.slice(a, b - 1));
      if (m && m[0].trim() && b - 1 - a > m[0].length - 1) add(a + m.index, b, m[0].trimEnd() + line[b - 1], 'A space before the closing quotation mark');
    });
    // "Ezra 1:5 — Then rose up …": a verse written out after its reference is marked by it.
    if (!vt.length || new RegExp('^\\s*' + ref('N').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('N', '\\d+') + '\\s*[—–:-]\\s*[A-Z]').test(line)) return;
    for (let i = 0; i < toks.length;) {
      if (used.some(([a, b]) => toks[i].a >= a && toks[i].a < b)) { i++; continue; }
      let { len } = runAt(toks, i);
      while (len && used.some(([a, b]) => toks[i + len - 1].b > a && toks[i].a < b)) len--;
      while (len && /^(and|of|the|to|a|an|in|with|for|unto|that|which|by|from|on|at|his|their)$/.test(toks[i + len - 1].w)) len--;
      const run = toks.slice(i, i + len);
      // Names and small words ("Haggai the prophet and Zechariah the son of Iddo") are not a quotation.
      if (len >= 6 && run.filter((x) => /^[a-z]{4,}$/.test(x.raw)).length >= 3) {
        const a = run[0].a, b = run[len - 1].b, curly = /[“”]/.test(t);
        add(a, b, (curly ? '“' : '"') + line.slice(a, b) + (curly ? '”' : '"'), 'The KJV’s words without quotation marks');
        i += len;
      } else i++;
    }
    // v8.57.0: 12 words or more of another chapter with no marks (Psalm 141:2 in a note on Ezra 9). A verse written out under its own name
    // is marked by that. Every fourth word is looked up, so a run that long is always met; a whole document is not asked.
    if (elsewhere && t.length < 4000 && !/^\s*[(“"]?(?:[1-3] )?[A-Z][A-Za-z]+(?: [A-Za-z]+){0,2} \d+:\d+[^A-Za-z]*(?:KJV)?[^A-Za-z]*$/.test(t.slice(0, at0).trimEnd().split('\n').pop()) && !/^\s*(?:[1-3] )?[A-Z][A-Za-z]+(?: [A-Za-z]+){0,2} \d+:\d+[\d,– -]*[)”":—–-]*\s*[A-Z]/.test(line)) {
      const free = (i, j) => !used.some(([a, b]) => toks[j].b > a && toks[i].a < b) && !out.some((x) => toks[j].b > x.start - at0 && toks[i].a < x.end - at0);
      for (let i = 0; i + 8 <= toks.length; i += 4) {
        const at = (x, y) => elsewhere(toks.slice(x, y).map((w) => w.w));
        if (!free(i, i + 7) || !at(i, i + 8).length) continue;
        let x = i, y = i + 8;
        while (x > 0 && free(x - 1, y - 1) && at(x - 1, y).length) x--;
        while (y < toks.length && free(x, y) && at(x, y + 1).length) y++;
        if (y - x >= 12) { const a = toks[x].a, b = toks[y - 1].b, curly = /[“”]/.test(t); add(a, b, (curly ? '“' : '"') + line.slice(a, b) + (curly ? '”' : '"'), 'The KJV’s words without quotation marks, from ' + at(x, y)[0].ref); }
        i = y - 4;
      }
    }
    q.pairs.forEach(([a, b], i) => {
      const text = line.slice(a, b), qt = tokens(text);
      if (qt.length < 3) return;
      // v8.54.0: a verse's name that got inside the marks: "the vessels (Ezra 8:25, 30) weighed in the house".
      const ins = [...text.matchAll(REF_IN)];
      if (ins.length) {
        const bare = text.replace(REF_IN, ' ').replace(/ {2,}/g, ' ').replace(/ (?=[,.;:!?"”])/g, '').replace(/^(["“]) /, '$1');
        const w = tokens(bare).length >= 3 && whereOf(bare, tokens(bare));
        if (w) {
          const m = ins[ins.length - 1], own = w.ns.some((n) => names((m[0].match(/:\s*([\d, –-]+)/) || ['', ''])[1], n));
          const after = /^[\s,;:.]*\(?(?:[1-3] )?[A-Z]?[A-Za-z]* ?\d+:\d/.test(line.slice(b));
          add(a, b, bare + (after ? '' : own ? ' ' + m[0].trim() : ' (' + w.refs[0] + ')'), 'A verse’s name is inside this quotation, among the KJV’s words');
          out[out.length - 1].bad = true;
          return;
        }
      }
      const w = whereOf(text, qt);
      if (!w && elsewhere && notKjv(line, a, b, text, qt)) {
        add(a, b, line.slice(a + 1, b - 1), 'In quotation marks, but not the KJV’s words. If they are from a book, say which; if they are your own, take the marks off');
        out[out.length - 1].label = 'Take the marks off';
        return;
      }
      if (!w || named(line, q.pairs, i, w.ns)) return;
      const to = (r) => text + ' (' + r + ')';
      add(a, b, to(w.refs[0]), w.close ? 'Quoted, but no verse is named. The words are close to this verse, not the same' : 'Quoted, but no verse is named');
      if (w.refs.length > 1) Object.assign(out[out.length - 1], { why: 'Quoted, but no verse is named. These words are in ' + w.refs.length + ' verses. Tap the one you mean', or: w.refs.map((r) => ({ label: r, to: to(r) })) });
    });
  });
  return out.sort((x, y) => x.start - y.start);
}

// ---------- A point with no scripture beside it (v8.44.0) ----------
// A note of 10 words or more that quotes nothing from the KJV: the reader has only your word for it. The verse
// named in the note, else the verse of the box that shares the most of its words, is offered to quote.
// Lines that ask nothing of the reader's trust: what the app writes itself ("Ezra 1 was first listened to…"), a question left open.
const NO_PROOF = /was first listened to and read through|^\s*The shape of .{2,30}:|^\s*(?:Still open|Still unresolved|Questions?)\s*[—–:-]|\?["”’)\s]*$/;
const SMALL = new Set('that this these those they them their there then than with from have been were what when which where will would should could shall unto upon into also because very about after before being does doing done each every here more most only other over same some such through under until while your ours used uses using shows show showing verse verses chapter writer section god lord'.split(' '));
const root = (w) => w.replace(/'s$/, '').replace(/(ing|ed|es|s|eth|est|e)$/, '');
const content = (ws) => new Set(ws.filter((w) => w.length >= 4 && !SMALL.has(w)).map(root));

/** The words of a verse to quote: the clauses with the most of the note's words, 5 to about 24 words, exactly as written. */
export function bestClause(verse, wanted) {
  const v = String(verse || '').trim();
  const cuts = [0];
  for (const m of v.matchAll(/[,;:.?!]\s+/g)) cuts.push(m.index + m[0].length);
  cuts.push(v.length);
  let best = null;
  for (let i = 0; i < cuts.length - 1; i++) for (let j = i + 1; j < cuts.length; j++) {
    const s = v.slice(cuts[i], cuts[j]).trim().replace(/[,;:.?!]+$/, '');
    const n = tokens(s).length;
    if (n < 5 || (n > 24 && j > i + 1)) continue;
    const hits = [...content(tokens(s).map((x) => x.w))].filter((w) => wanted.has(w)).length;
    const score = hits * 10 - n * 0.3;
    if (!best || score > best.score) best = { s, score };
  }
  return best ? best.s : v.replace(/[,;:.?!]+$/, '');
}

/** verses: the chapter's; nums: Set of the verses the box is about (null: the whole chapter); chapter: its number. */
export function unsupported(text, { verses = [], nums = null, chapter = 0, ref = (n) => 'v. ' + n } = {}) {
  const t = String(text || '');
  const pool = verses.map((v) => ({ n: Number(v.number), text: v.text, c: content(tokens(v.text).map((x) => x.w)) }));
  if (!pool.length) return [];
  const often = new Map();
  pool.forEach((v) => v.c.forEach((w) => often.set(w, (often.get(w) || 0) + 1)));
  // v8.47.0: a whole document (it has ## headings) is asked once in a section, and only when nothing at all is quoted
  // there; its key words name their verses. A box by itself is asked line by line.
  const doc = /^## /m.test(t);
  const secs = [];
  let sec = null;
  const out = [];
  let base = 0;
  let head = false; // v8.53.4: "Matthew 6:18" on a line by itself: the next line is that verse, written out
  t.split('\n').forEach((line) => {
    const at0 = base, under = head;
    base += line.length + 1;
    if (line.trim()) head = /^\s*[(“"]?(?:[1-3] )?[A-Z][A-Za-z]+(?: [A-Za-z]+){0,2} \d+:\d+(?:\s?[–,-]\s?\d+)*[)”":.]*(?: \(?KJV\)?)?\s*$/.test(line);
    if (under && line.trim() && !head) return;
    if (!sec || /^## /.test(line)) secs.push(sec = { quoted: false, found: [] });
    if (quoteMarks(line).pairs.some(([a, b]) => tokens(line.slice(a, b)).length >= 3)) sec.quoted = true;
    if (NO_PROOF.test(line) || (doc && /^\s*•/.test(line))) return;
    if (/^\s*(#|\||[-–—=]{3,}|⏱|\d+\.\s|\[|\()/.test(line)) return;
    const toks = tokens(line);
    if (toks.length < 10) return;
    const q = quoteMarks(line);
    if (q.open.length || q.close.length || q.pairs.some(([a, b]) => tokens(line.slice(a, b)).length >= 3)) return;
    if (quoteSlips(line, { verses }).length) return; // its scripture is there, only the marks are missing
    const refs = [...line.matchAll(/(?:([A-Za-z]+)\.?\s+)?(\d+):(\d+)/g)];
    // Another book or chapter is named: which of its words to quote is yours to choose.
    if (refs.length && !refs.some((m) => Number(m[2]) === Number(chapter))) return;
    const named = new Set(refs.filter((m) => Number(m[2]) === Number(chapter)).map((m) => Number(m[3])));
    const wanted = content(toks.map((x) => x.w));
    let best = null;
    pool.filter((v) => (named.size ? named.has(v.n) : !nums || nums.has(v.n))).forEach((v) => {
      const hits = [...v.c].filter((w) => wanted.has(w));
      const score = hits.reduce((s, w) => s + 1 / Math.sqrt(often.get(w)), 0);
      if ((named.size || hits.length >= 2) && (!best || score > best.score)) best = { v, score };
    });
    const last = line.replace(/\s+$/, '');
    const a = last.length - (last.match(/\S+$/) || [''])[0].length;
    const from = last.slice(a);
    const mark = /[“”]/.test(t) ? ['“', '”'] : ['"', '"'];
    const end = /[.!?:;,]["”’)]*$/.test(from) ? '' : '.';
    (doc ? sec.found : out).push({ start: at0 + a, end: at0 + last.length, from, word: '', guess: true, support: true,
      to: best ? from + end + ' ' + mark[0] + bestClause(best.v.text, wanted) + mark[1] + ' (' + ref(best.v.n) + ').' : null,
      why: best ? 'No scripture quoted here to back this up. This verse may:' : 'No scripture quoted here to back this up: add the verse that shows it' });
  });
  if (doc) secs.forEach((x) => { if (!x.quoted && x.found.length) out.push(x.found[0]); });
  return out;
}

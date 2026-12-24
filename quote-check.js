// ---------- Quotation marks and references (v8.44.0) ----------
// Part of ✓ Check writing and Check your writing: what a reader needs to tell the KJV's words from yours.
//  1. A quotation mark opened and never closed, or closed and never opened.
//  2. The KJV's own words (6 or more in a row, from this chapter) with no quotation marks.
//  3. Quoted words of this chapter with no verse named for them (each quotation of a line on its own, v8.46.2).
//     Words that stand in several verses ("Ezra the priest, the scribe": 7:11 and 7:21, v8.49.3): the verse of the box's
//     own section; when several are left, each is offered in x.or: [{ label, to }], and x.to is the first.
// Returns findings as writing-check.js does: { start, end, from, to, why, word: '', guess: true }; to is null
// when only you can say where the mark goes. Tested in checks/writing-check.mjs (part 4).
const tokens = (t) => [...String(t).matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)?/g)].map((m) => ({ w: m[0].toLowerCase().replace(/’/g, "'"), raw: m[0], a: m.index, b: m.index + m[0].length }));
// A verse named: Ezra 7:7, 7:1–5, v. 7, or (7) by itself.
const REFS = /(?:\d+\s*:\s*|\bvv?\.?\s?|\((?=\d+[a-d]?(?:\s?[–,-]\s?\d+[a-d]?)*\)))(\d+[a-d]?(?:\s?[–,-]\s?\d+[a-d]?(?!\s*:))*)/gi;
const names = (list, n) => list.split(',').some((x) => { const [a, b] = x.split(/[–-]/).map((y) => parseInt(y, 10)); return b ? n >= a && n <= b : a === n; });

/** Is a verse named for this quotation (pairs[i], whose words stand in verse n)? One after it, before the next
 *  quotation; or its own verse named further on ("…" and "…" (Ezra 7:7), a word or three between them) or ahead of it (Ezra 7:7 says "…").
 *  The (Ezra 7:7) that closes an earlier quotation belongs to that one. */
function named(line, pairs, i, n) {
  const [a, b] = pairs[i], next = pairs[i + 1] ? pairs[i + 1][0] : line.length;
  return [...line.matchAll(REFS)].some((m) => {
    const at = m.index;
    if (pairs.some(([x, y]) => at >= x && at < y)) return false;
    if (at >= b) {
      if (at < next) return true;
      // v8.49.5: with a thought of yours between them, the verse of the next quotation is not this one's.
      const upTo = pairs.filter(([x]) => x < at).length - 1;
      for (let k = i; k < upTo; k++) if (tokens(line.slice(pairs[k][1], pairs[k + 1][0])).length > 3) return false;
      return names(m[1], n);
    }
    return at < a && names(m[1], n) && !pairs.some(([, y]) => y <= at && /^[\s.,;:]*[(\[][^)\]"“”]*$/.test(line.slice(y, at + 1)));
  });
}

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

/** verses: [{ number, text }] of the chapter the box is about; ref(n) → "Ezra 6:14". */
export function quoteSlips(text, { verses = [], ref = (n) => 'v. ' + n, nums = null, near = null } = {}) {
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
    q.pairs.forEach(([a, b], i) => {
      const qt = tokens(line.slice(a, b));
      if (qt.length < 3) return;
      const r = runAt(qt, 0);
      if (r.len !== qt.length || r.ns.some((n) => named(line, q.pairs, i, n))) return;
      const inBox = [nums, near].map((s) => r.ns.filter((n) => s && s.has(n))).find((x) => x.length) || r.ns;
      if (inBox.length > (qt.length > 3 ? 6 : 1)) return; // a common phrase: no one verse is meant
      const to = (n) => line.slice(a, b) + ' (' + ref(n) + ')';
      add(a, b, to(inBox[0]), 'Quoted, but no verse is named');
      if (inBox.length > 1) Object.assign(out[out.length - 1], { why: 'Quoted, but no verse is named. These words are in ' + inBox.length + ' verses. Tap the one you mean', or: inBox.map((n) => ({ label: ref(n), to: to(n) })) });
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
  t.split('\n').forEach((line) => {
    const at0 = base;
    base += line.length + 1;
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

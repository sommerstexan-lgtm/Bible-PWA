// Verses in his notes that are not the KJV (v8.87.0). Seven books on the owner's device had been another translation (kjv-verify.js), and he had copied
// from them: "Build the search". It looks through everything he wrote for words of those books that stand nearly as a verse, and not as the KJV has it,
// and gives the KJV's own words beside them. Nothing is changed until he taps. Pure: no screen, no storage. Guarded by checks/kjv-notes.mjs.
export const BOOKS7 = ['gen', 'exo', 'lev', 'num', '1sa', 'jer', 'hab'];
const OLD = { thou: 'you', thee: 'you', ye: 'you', thy: 'your', thine: 'your', shalt: 'shall', wilt: 'will', hath: 'has', hast: 'have', doth: 'does', saith: 'says', spake: 'spoke', unto: 'to', upon: 'on', yahweh: 'lord', art: 'are', wast: 'were', whither: 'where', wherefore: 'therefore', bare: 'bore', begat: 'fathered', an: 'a' };
const plain = (w) => { const x = w.toLowerCase().replace(/’/g, "'").replace(/'s?$/, ''); return OLD[x] || (/[a-z]{3}eth$/.test(x) ? x.replace(/eth$/, 's') : x); };
const toks = (t) => [...String(t).matchAll(/[A-Za-z][A-Za-z'’]*/g)].map((m) => ({ w: plain(m[0]), a: m.index, z: m.index + m[0].length }));
const norm = (t) => ' ' + (String(t).toLowerCase().replace(/’/g, "'").match(/[a-z][a-z']*/g) || []).join(' ') + ' ';
const REF = /\b(?:([1-3]) )?([A-Z][a-z]+)\.? (\d+):(\d+)/g;

/** all: the whole KJV, [{ id, name, chapters }] → { look(text, own) }. own: 'exo.28.30', the verse a note is about. */
export function notKjvFinder(all) {
  const kjv = all.flatMap((b) => b.chapters.map((c) => norm(c.verses.map((v) => v.text).join(' ')))).join('|');
  const rows = [], at = new Map(), by = new Map(), names = new Map();
  all.forEach((b) => { names.set(b.name.toLowerCase(), b.id); names.set(b.name.toLowerCase().replace(/^((?:\d )?[a-z]{3}).*/, '$1'), b.id); });
  all.filter((b) => BOOKS7.includes(b.id)).forEach((b) => b.chapters.forEach((c) => c.verses.forEach((v) => { const t = toks(v.text); at.set(b.id + '.' + c.number + '.' + v.number, rows.length); rows.push({ key: b.id + '.' + c.number + '.' + v.number, ref: b.name + ' ' + c.number + ':' + v.number, text: v.text, t }); new Set(t.map((x) => x.w)).forEach((w) => { if (!by.has(w)) by.set(w, []); by.get(w).push(rows.length - 1); }); })));
  // How much of his words stands in the verse, in its order and about as long there, and which of the verse's words they are
  const pair = (A, B) => {
    const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i].w === B[j].w ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let first = -1, last = -1, fi = 0, li = 0;
    for (let i = 0, j = 0; i < A.length && j < B.length;) { if (A[i].w === B[j].w) { if (first < 0) { first = j; fi = i; } last = j; li = i; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
    return { like: first < 0 ? 0 : 2 * L[0][0] / (A.length + Math.max(A.length, last - first + 1)), first, last, fi, li };
  };
  const nearest = (A) => {
    const score = new Map();
    new Set(A.map((x) => x.w)).forEach((w) => { const l = by.get(w); if (!l || l.length > 1500) return; const s = Math.log(rows.length / l.length); l.forEach((i) => score.set(i, (score.get(i) || 0) + s)); });
    return [...score].sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
  };
  // named: the verse named beside the words; sure: what it takes to say it is that verse, and to say it is any verse
  const best = (words, named, atNamed, atAny) => {
    const A = toks(words); let top = null;
    const ways = (i) => [1, 2, 3].map((n) => rows.slice(i, i + n)).filter((l) => l.length && l.every((r) => r.key.replace(/\.\d+$/, '') === l[0].key.replace(/\.\d+$/, '')));
    const tryAt = (i, need) => ways(i).forEach((l) => { let text = '', t = []; l.forEach((r) => { const by0 = text ? text.length + 1 : 0; t = t.concat(r.t.map((x) => ({ w: x.w, a: x.a + by0, z: x.z + by0 }))); text += (text ? ' ' : '') + r.text; }); const p = pair(A, t); if (p.like >= need && (!top || p.like > top.p.like + 0.08)) top = { l, text, t, p }; });
    if (named !== undefined) tryAt(named, atNamed);
    if (!top) nearest(A).forEach((i) => tryAt(i, atAny));
    if (!top) return null;
    const { p, t, text, l } = top; let a = Math.max(0, p.first - p.fi), z = Math.min(t.length - 1, p.last + (A.length - 1 - p.li));
    if (a <= 2) a = 0;
    if (z >= t.length - 3) z = t.length - 1;
    const end = (/[.?!]\s*$/.exec(words) || [''])[0].trim(), right = text.slice(t[a].a, t[z].z) + (end || '');
    return { right, ref: l[0].ref + (l.length > 1 ? '-' + l[l.length - 1].key.split('.')[2] : ''), like: p.like };
  };
  const keyOf = (m) => { const id = names.get(((m[1] ? m[1] + ' ' : '') + m[2]).toLowerCase()) || names.get(((m[1] ? m[1] + ' ' : '') + m[2].slice(0, 3)).toLowerCase()); return id ? id + '.' + m[3] + '.' + m[4] : ''; };
  const look = (text, own) => {
    const out = [];
    String(text || '').split('\n').forEach((line) => {
      if (line.length < 15) return;
      const refs = [...line.matchAll(REF)].map((m) => ({ key: keyOf(m), a: m.index, z: m.index + m[0].length })).filter((r) => r.key);
      const add = (words, a, quote) => {
        const w = words.trim(), n = toks(w).length;
        if (n < (quote ? 4 : 8) || n > 160 || kjv.includes(norm(w))) return;
        const z = a + words.length, next = refs.find((r) => r.a >= z && r.a - z < 12), prev = refs.filter((r) => r.z <= a && a - r.z < 12).pop(), r = next || prev;
        if (r && !at.has(r.key)) return; // it says it is from another book
        const k = r ? r.key : own && at.has(own) ? own : '', got = !k && (n < 7 || /["“”]/.test(w)) ? null : best(w, k ? at.get(k) : undefined, quote ? 0.5 : 0.65, quote ? (n > 9 ? 0.6 : 0.72) : 0.86);
        if (got && norm(got.right) !== norm(w)) out.push({ wrong: w, right: got.right, ref: got.ref });
      };
      let from = 0; const outside = [];
      for (const m of line.matchAll(/["“]([^"“”]{12,1200})["”]/g)) { outside.push([from, m.index]); from = m.index + m[0].length; m[1].split(/\.\.\.|…/).forEach((x, i, l) => add(x, m.index + 1 + l.slice(0, i).join('...').length, true)); }
      outside.push([from, line.length]);
      outside.forEach(([a, z]) => {
        // his own words, or a verse put in with no marks: the whole piece first, then each sentence of it
        const piece = line.slice(a, z).replace(/^\s*(?:\([^)]*\)|(?:[1-3] )?[A-Z][a-z]+ \d+:[\d, –-]+)?[\s:—-]*/, ''), at0 = z - piece.length, was = out.length, bare = piece.replace(/\s*\(?(?:[1-3] )?[A-Z][a-z]+ \d+:[\d, –-]+\)?[.\s]*$/, '');
        add(bare, at0, false);
        if (out.length === was) for (const m of bare.matchAll(/[^.!?;]+[.!?;]?/g)) add(m[0], at0 + m.index, false);
      });
    });
    return out;
  };
  return { look };
}

/** Every piece of writing in a saved record, wherever it stands in it. f(text) → the new text. Names, keys and places are left alone. */
const NOT = new Set(['key', 'id', 'verseKeys', 'imageIds', 'range', 'createdAt', 'updatedAt', 'savedAt', 'label', 'labels', 'kind', 'category', 'ref']);
export function eachText(x, f) {
  if (Array.isArray(x)) { x.forEach((v, i) => { if (typeof v === 'string') { const n = f(v); if (n !== v) x[i] = n; } else eachText(v, f); }); return x; }
  if (x && typeof x === 'object') Object.keys(x).forEach((k) => { if (NOT.has(k)) return; if (typeof x[k] === 'string') { const n = f(x[k]); if (n !== x[k]) x[k] = n; } else eachText(x[k], f); });
  return x;
}
/** The same words in several places are one row: [{ wrong, right, ref, where: [place] }]. recs: [{ rec, place, own }] */
export function findAll(recs, finder) {
  const by = new Map();
  for (const r of recs) eachText(r.rec, (t) => { finder.look(t, r.own).forEach((x) => { const k = x.wrong + '|' + x.right; if (!by.has(k)) by.set(k, Object.assign({ where: [] }, x)); const w = by.get(k).where; if (!w.includes(r.place)) w.push(r.place); }); return t; });
  return [...by.values()];
}
// Run as a worker (app.js, knFind): the Bible is read and the notes are looked through away from the screen.
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) globalThis.onmessage = async (e) => {
  try {
    const all = (await Promise.all(e.data.urls.map(async (u) => (await (await fetch(u)).json()).books))).flat();
    postMessage({ rows: findAll(e.data.recs, notKjvFinder(all)) });
  } catch (err) { postMessage({ error: String((err && err.message) || err) }); }
};

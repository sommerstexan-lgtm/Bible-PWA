// Verses in his notes that are not the KJV (v8.87.0). Seven books on the owner's device had been another translation (kjv-verify.js), and he had copied
// from them: "Build the search". It looks through everything he wrote for words of those books that stand nearly as a verse, and not as the KJV has it,
// and gives the KJV's own words beside them. v8.87.1: likeness alone took his own sentence for a verse (1 Kings 12:23 in his words → Jeremiah 35:13), so
// it goes by the exact words of what was in those books: the World English Bible (public domain), not-kjv-7.json. That file is only for this; never a Bible to read. Nothing is changed until he taps. Pure: no screen, no storage. Guarded by checks/kjv-notes.mjs.
export const BOOKS7 = ['gen', 'exo', 'lev', 'num', '1sa', 'jer', 'hab'];
const OLD = { thou: 'you', thee: 'you', ye: 'you', thy: 'your', thine: 'your', shalt: 'shall', wilt: 'will', hath: 'has', hast: 'have', doth: 'does', saith: 'says', spake: 'spoke', unto: 'to', upon: 'on', yahweh: 'lord', art: 'are', wast: 'were', whither: 'where', wherefore: 'therefore', bare: 'bore', begat: 'fathered', an: 'a' };
const plain = (w) => { const x = w.toLowerCase().replace(/’/g, "'").replace(/'s?$/, ''); return OLD[x] || (/[a-z]{3}eth$/.test(x) ? x.replace(/eth$/, 's') : x); };
const raw = (t) => (String(t).toLowerCase().replace(/’/g, "'").match(/[a-z][a-z']*/g) || []).map((w) => ({ w }));
const toks = (t) => [...String(t).matchAll(/[A-Za-z][A-Za-z'’]*/g)].map((m) => ({ w: plain(m[0]), a: m.index, z: m.index + m[0].length }));
const norm = (t) => ' ' + (String(t).toLowerCase().replace(/’/g, "'").match(/[a-z][a-z']*/g) || []).join(' ') + ' ';
const REF = /\b(?:([1-3]) )?([A-Z][a-z]+)\.? (\d+):(\d+)/g;

/** all: the whole KJV, [{ id, name, chapters }]; web: { gen: [[verse, …], …], … } → { look(text, own) }. own: 'exo.28.30', the verse a note is about. */
export function notKjvFinder(all, web) {
  const kjv = all.flatMap((b) => b.chapters.map((c) => norm(c.verses.map((v) => v.text).join(' ')))).join('|');
  const rows = [], at = new Map(), names = new Map();
  all.forEach((b) => { names.set(b.name.toLowerCase(), b.id); names.set(b.name.toLowerCase().replace(/^((?:\d )?[a-z]{3}).*/, '$1'), b.id); });
  all.filter((b) => BOOKS7.includes(b.id)).forEach((b) => b.chapters.forEach((c) => c.verses.forEach((v) => { const t = toks(v.text), other = raw(((web[b.id] || [])[c.number - 1] || [])[v.number - 1] || ''); at.set(b.id + '.' + c.number + '.' + v.number, rows.length); rows.push({ key: b.id + '.' + c.number + '.' + v.number, ref: b.name + ' ' + c.number + ':' + v.number, text: v.text, t, other }); })));
  // How much of his words stands in the verse, in its order and about as long there, and which of the verse's words they are
  const pair = (A, B) => {
    const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i].w === B[j].w ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let first = -1, last = -1, fi = 0, li = 0;
    for (let i = 0, j = 0; i < A.length && j < B.length;) { if (A[i].w === B[j].w) { if (first < 0) { first = j; fi = i; } last = j; li = i; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
    return { like: first < 0 ? 0 : 2 * L[0][0] / (A.length + Math.max(A.length, last - first + 1)), first, last, fi, li };
  };
  // Four words together, as the other translation has them, and the verses they begin in. Words that are nine tenths of a verse have at least one such four;
  // nearly all he wrote himself has none, and costs nothing (v8.87.2: it took minutes on his device).
  const four = new Map();
  rows.forEach((r, i) => { let w = r.other.map((x) => x.w); for (let j = i + 1; j < rows.length && j < i + 3 && rows[j].key.replace(/\.\d+$/, '') === r.key.replace(/\.\d+$/, ''); j++) w = w.concat(rows[j].other.slice(0, 3).map((x) => x.w)); for (let k = 0; k < r.other.length && k + 4 <= w.length; k++) { const g = w.slice(k, k + 4).join(' '); if (!four.has(g)) four.set(g, []); const l = four.get(g); if (l[l.length - 1] !== i) l.push(i); } });
  const nearest = (A) => {
    const score = new Map();
    for (let k = 0; k + 4 <= A.length; k++) { const l = four.get(A[k].w + ' ' + A[k + 1].w + ' ' + A[k + 2].w + ' ' + A[k + 3].w); if (l) l.forEach((i) => score.set(i, (score.get(i) || 0) + 1 / l.length)); }
    const top = [...score].sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]);
    return [...new Set(top.flatMap((i) => [i, i - 1, i - 2]))].filter((i) => i >= 0);
  };
  const ways = (i) => [1, 2, 3].map((n) => rows.slice(i, i + n)).filter((l) => l.length && l.every((r) => r.key.replace(/\.\d+$/, '') === l[0].key.replace(/\.\d+$/, '')));
  const runs = (l, k) => l.reduce((o, r) => o.concat(r[k]), []);
  /** The verse whose words in the other translation these are (nine in ten of them, in order), and the same stretch of it in the KJV. */
  const best = (words, own) => {
    const R = raw(words), from = nearest(R); let top = null;
    if (!from.length) return null;
    if (own !== undefined) from.unshift(own, Math.max(0, own - 1));
    from.forEach((i) => ways(i).forEach((l) => { const like = pair(R, runs(l, 'other')).like; if (like >= 0.9 && (!top || like > top.like + 0.001)) top = { l, like }; }));
    if (!top) return null;
    const { l } = top, A = toks(words); let text = '', t = [];
    l.forEach((r) => { const by0 = text ? text.length + 1 : 0; t = t.concat(r.t.map((x) => ({ w: x.w, a: x.a + by0, z: x.z + by0 }))); text += (text ? ' ' : '') + r.text; });
    const p = pair(A, t); if (p.first < 0) return null;
    // Where his words begin and end in the verse: at its edges when they do in the other translation too
    const o = pair(R, runs(l, 'other')), last = runs(l, 'other').length - 1;
    const a = o.first === 0 ? 0 : Math.max(0, p.first - p.fi), z = o.last === last ? t.length - 1 : Math.min(t.length - 1, p.last + (A.length - 1 - p.li));
    const end = (/[.?!]\s*$/.exec(words) || [''])[0].trim();
    return { right: text.slice(t[a].a, t[z].z) + end, ref: l[0].ref + (l.length > 1 ? '-' + l[l.length - 1].key.split('.')[2] : '') };
  };
  const keyOf = (m) => { const id = names.get(((m[1] ? m[1] + ' ' : '') + m[2]).toLowerCase()) || names.get(((m[1] ? m[1] + ' ' : '') + m[2].slice(0, 3)).toLowerCase()); return id ? id + '.' + m[3] + '.' + m[4] : ''; };
  const look = (text, own) => {
    const out = [];
    String(text || '').split('\n').forEach((line) => {
      if (line.length < 15) return;
      const refs = [...line.matchAll(REF)].map((m) => ({ key: keyOf(m), a: m.index, z: m.index + m[0].length })).filter((r) => r.key);
      const add = (words, a, quote) => {
        const w = words.trim(), n = toks(w).length;
        if (n < (quote ? 4 : 7) || n > 160) return;
        const z = a + words.length, next = refs.find((r) => r.a >= z && r.a - z < 12), prev = refs.filter((r) => r.z <= a && a - r.z < 12).pop(), r = next || prev;
        if (r && !at.has(r.key)) return; // it says it is from another book
        const k = r ? r.key : own && at.has(own) ? own : '', got = !k && n < 6 ? null : best(w, k ? at.get(k) : undefined);
        if (got && norm(got.right) !== norm(w) && !kjv.includes(norm(w))) out.push({ wrong: w, right: got.right, ref: got.ref });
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
export function findAll(recs, finder, tell) {
  const by = new Map();
  let n = 0;
  for (const r of recs) { if (tell && n++ % 10 === 0) tell(n); eachText(r.rec, (t) => { finder.look(t, r.own).forEach((x) => { const k = x.wrong + '|' + x.right; if (!by.has(k)) by.set(k, Object.assign({ where: [] }, x)); const w = by.get(k).where; if (!w.includes(r.place)) w.push(r.place); }); return t; }); }
  return [...by.values()];
}
// Run as a worker (app.js, knFind): the Bible is read and the notes are looked through away from the screen.
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) globalThis.onmessage = async (e) => {
  try {
    const all = (await Promise.all(e.data.urls.map(async (u) => (await (await fetch(u)).json()).books))).flat();
    const web = await (await fetch(e.data.web)).json();
    postMessage({ rows: findAll(e.data.recs, notKjvFinder(all, web), (n) => postMessage({ n })) });
  } catch (err) { postMessage({ error: String((err && err.message) || err) }); }
};

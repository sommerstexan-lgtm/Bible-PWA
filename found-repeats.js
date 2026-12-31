// Names and phrases a chapter repeats, found while he writes on a section (v8.77.0). The owner had to find them "from memory or by leaving the screen.
// The app should find them. I decide what they mean". So: the KJV words as they stand, with their verses, counted and never explained: nothing here says
// that two people are the same, or why words return. No page in it; found-repeats-view.js shows it, checks/found-repeats.mjs holds his own lists for it.
// The word lists are the ones Repeats and Shape use (structure-shape.js).
import { isCommonWord, phraseTokens } from './structure-shape.js';

export const DIFFERENT = 'Same name, different father. Check.', NOT_BOTH = 'Same name, father not given in both. Check.';
const SMALL = new Set('and the a an also even'.split(' ')); // "the locks thereof" / "and the locks thereof"
const LEAD = new Set('the a an his her their our my thy your thou ye'.split(' ')); // shown before a phrase when it always has it
const WEAK = new Set('against next about among between both each every much many more thus again away up down off out forth here because until till while whether such same other another one come came went over under within without toward beyond place thing things pass answered answering answer'.split(' '));
const ODD = { wives: 'wife', knives: 'knife', lives: 'life', men: 'man', women: 'woman', brethren: 'brother', children: 'child', feet: 'foot', teeth: 'tooth', oxen: 'ox', another: 'other' };
/** One word for its singular, plural and possessive: goldsmith, goldsmiths, goldsmith's. Nothing else is taken as the same. */
export function fold(word) {
  let w = String(word || '').toLowerCase().replace(/[’']s?$/, '');
  if (ODD[w]) return ODD[w];
  if (w.length < 4 || isJoin(w)) return w;
  if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
  if (/(?:ss|sh|ch|x|zz)es$/.test(w)) return w.slice(0, -2);
  return /[^su]s$/.test(w) ? w.slice(0, -1) : w;
}
const isJoin = (w) => !!(phraseTokens(w)[0] || {}).join;
const OWN = /^(?:my|thy|his|her|our|your|their)$/i, GOD = /^(?:God|GOD|Lord|LORD)$/; // "our God" (v8.79.0): two everyday words, and a phrase all the same
const plain = (w) => isJoin(w) || WEAK.has(w.toLowerCase()) || isCommonWord(w);
const WORD = /[A-Za-z]+(?:[’'][A-Za-z]+)*/g;

/** The words of a verse, without the small ones; each knows its place, its sentence (a phrase never runs over a full stop) and, for a name, its father.
 *  isName(word): never written small anywhere in the KJV. */
function read(v, isName) {
  const text = String(v.text || ''), all = [...text.matchAll(WORD)].map((m) => ({ w: m[0], s: m.index, e: m.index + m[0].length, k: fold(m[0]), name: /^[A-Z][a-z]/.test(m[0]) && isName(m[0].replace(/[’']s?$/, '')) }));
  let part = 0;
  all.forEach((t, i) => { if (i && /[.?!:;]/.test(text.slice(all[i - 1].e, t.s))) part++; t.part = part; t.i = i; });
  // "Hashub the son of Pahathmoab", "Hanun the sixth son of Zalaph": the father is the next name; "the son of one of the apothecaries" names none.
  const low = (i) => (all[i] ? all[i].w.toLowerCase() : ''), fatherAt = (i) => {
    let j = i + 1;
    if (low(j) !== 'the' || !all[j] || all[j].part !== all[i].part) return -1;
    if (!/^(?:son|daughter)$/.test(low(j + 1))) j++;
    return /^(?:son|daughter)$/.test(low(j + 1)) && low(j + 2) === 'of' && all[j + 3] && all[j + 3].name && all[j + 3].part === all[i].part ? j + 3 : -1;
  };
  all.forEach((t, i) => { if (t.name) t.father = fatherAt(i); });
  // A person with a father, and his father's father, is one name: no phrase begins or ends in the middle of it.
  let line = 0;
  for (let i = 0; i < all.length; i++) {
    if (!(all[i].father >= 0) || all[i].line) continue;
    line++;
    let end = i; while (all[end].father >= 0) end = all[end].father;
    for (let j = i; j <= end; j++) all[j].line = line;
    all[i].lineEnd = end; i = end;
  }
  return { v, text, all, t: all.filter((x) => !SMALL.has(x.w.toLowerCase())) };
}

/** Which words are names in this chapter: never written small anywhere in the KJV (small: word → how it is written, small when it ever is),
 *  or, for the few that are (Mark, Job, Dan), written with a capital here in the middle of a sentence. */
export function namesOf(verses, small) {
  const here = new Set(), no = /^(?:god|lord|spirit|ghost|holy|father|son|word|scriptures?|highest|high|almighty|most|sabbath|comforter|lamb|king)$/;
  verses.forEach((v) => { for (const m of String(v.text || '').matchAll(/[a-z,]?[a-z] ([A-Z][a-z]+)/g)) if (!no.test(m[1].toLowerCase())) here.add(m[1].toLowerCase()); });
  verses.forEach((v) => (String(v.text || '').match(/\b[a-z]+\b/g) || []).forEach((w) => here.delete(w)));
  return (w) => /^[A-Z][a-z]/.test(small.get(w.toLowerCase()) || '') || here.has(w.toLowerCase());
}
/** o: { mine: [verse], other: [verse] (absent: repeated inside mine), isName(word), rare(folded word) → how often it stands in the KJV, chapter: all its verses, skip: Set of keys already shown }
 *  verse: { number, text, keep?, stop: '6b', at: 'B' (its section, or '') }.
 *  → [{ key, text, kind: 'person' | 'name' | 'phrase' | 'word', check: '' | …, hits: [{ v, s, e }] }], the clear ones first, names before phrases, the longest first. */
export function findRepeats(o) {
  const inside = !o.other, A = o.mine.map((v) => read(v, o.isName)), spot = (r, s) => r.v.number + ':' + s;
  const own = new Set(); A.forEach((r) => r.all.forEach((t) => own.add(spot(r, t.s))));
  // A verse whose halves could not be told apart stands in both sections: its words are not "found in both" for that.
  const B = inside ? [] : o.other.map((v) => read(v, o.isName)).map((r) => (r.all.some((t) => own.has(spot(r, t.s))) ? Object.assign(r, { all: r.all.filter((t) => !own.has(spot(r, t.s))), t: r.t.filter((t) => !own.has(spot(r, t.s))) }) : r));
  const both = (hits) => (inside ? hits.length > 1 : hits.some((h) => h.a) && hits.some((h) => !h.a));
  const out = [], hit = (r, a, from, to) => ({ r, v: r.v, a, from, to, s: from.s, e: to.e });
  // A word that stands in half of the chapter's verses ("repaired" in Nehemiah 3) adds nothing at the edge of a phrase.
  const inVerses = new Map(), all = o.chapter || o.mine.concat(o.other || []);
  all.forEach((v) => new Set((String(v.text || '').match(WORD) || []).map(fold)).forEach((k) => inVerses.set(k, (inVerses.get(k) || 0) + 1)));
  const total = all.length, worn = (k) => (inVerses.get(k) || 0) >= Math.max(5, total / 2);

  // 1. Names. Each with the father its verse gives it.
  const names = new Map();
  [[A, true], [B, false]].forEach(([rs, a]) => rs.forEach((r) => r.all.forEach((t) => { if (t.name) { if (!names.has(t.k)) names.set(t.k, []); const f = t.father >= 0 ? r.all.find((x) => x.i === t.father) : null; names.get(t.k).push({ r, a, t, f }); } })));
  names.forEach((list, k) => {
    const mk = (x) => hit(x.r, x.a, x.t, x.f || x.t), done = new Set();
    new Set(list.filter((x) => x.f).map((x) => x.f.k)).forEach((f) => {
      const same = list.filter((x) => x.f && x.f.k === f), hits = same.map(mk);
      if (both(hits)) { out.push({ key: k + ' < ' + f, kind: 'person', check: '', hits }); done.add(f); }
    });
    const pairs = (test) => { const set = new Set(); list.forEach((x, i) => list.forEach((y, j) => { if ((inside ? i < j : x.a && !y.a) && test(x, y)) { set.add(x); set.add(y); } })); return list.filter((x) => set.has(x)); };
    const differ = pairs((x, y) => x.f && y.f && x.f.k !== y.f.k), open = pairs((x, y) => !x.f !== !y.f), bare = pairs((x, y) => !x.f && !y.f);
    if (differ.length) out.push({ key: k + ' <>', kind: 'name', check: DIFFERENT, hits: differ.map(mk) });
    if (open.length) out.push({ key: k + ' <?', kind: 'name', check: NOT_BOTH, hits: open.map(mk) });
    else if (bare.length) out.push({ key: k, kind: 'name', check: '', hits: bare.map(mk) });
  });

  // 2. Phrases, and a single word that is rare in the KJV (goldsmith). They begin and end on a word of weight.
  const found = new Map();
  [[A, true], [B, false]].forEach(([rs, a]) => rs.forEach((r) => r.t.forEach((x, i) => {
    const y = r.t[i + 1];
    if (OWN.test(x.w) && y && y.i === x.i + 1 && y.part === x.part && GOD.test(y.w)) { const key = x.k + ' ' + y.k; if (!found.has(key)) found.set(key, { key, n: 2, g: [x, y], own: true, hits: [] }); found.get(key).hits.push(hit(r, a, x, y)); return; }
    if (isJoin(x.w) || x.line) return;
    for (let n = 1; n <= 24 && i + n <= r.t.length; n++) {
      const g = r.t.slice(i, i + n), z = g[n - 1];
      if (z.part !== x.part || z.line || (n > 1 && r.all.indexOf(z) - r.all.indexOf(g[n - 2]) !== r.all.filter((y) => y.i > g[n - 2].i && y.i <= z.i).length)) break;
      if (isJoin(z.w)) continue;
      const key = g.map((y) => y.k).join(' ');
      if (!found.has(key)) found.set(key, { key, n, g, hits: [] });
      found.get(key).hits.push(hit(r, a, x, z));
    }
  })));
  const heavy = (g) => g.filter((y) => !plain(y.w));
  const good = (g) => (g.length === 1 ? !g[0].name && !plain(g[0].w) && o.rare(g[0].k) <= RARE : g.filter((y) => !isJoin(y.w)).length > 1 && heavy(g).length > 0);
  // Without a worn word at its edge it is still a phrase, or only a name: that one is the phrase.
  const lean = (g) => { let a = 0, b = g.length; while (a < b && (worn(g[a].k) || isJoin(g[a].w))) a++; while (b > a && (worn(g[b - 1].k) || isJoin(g[b - 1].w))) b--; return g.slice(a, b); };
  found.forEach((f) => {
    if (f.own && both(f.hits)) { out.push({ key: f.key, kind: 'phrase', check: '', hits: f.hits, weight: f.n }); return; }
    if (!both(f.hits) || !good(f.g)) return;
    const l = lean(f.g);
    if (l.length && l.length < f.g.length && (good(l) || (l.length === 1 && l[0].name))) return;
    // "gate repaired", "repaired another": one word of weight and a worn one, no phrase. "Next unto them repaired" is the writer's own refrain.
    if (l.length < f.g.length && (heavy(l).length === 1 || f.g.filter((y) => !isJoin(y.w)).length < 2 || (!heavy(l).length && f.g.length < 3))) return;
    if (/^other$/.test(f.g[f.g.length - 1].k)) return;
    if (f.g.length === 1 && f.g[0].name) return;
    out.push({ key: f.key, kind: f.g.length > 1 ? 'phrase' : 'word', check: '', hits: f.hits, weight: heavy(f.g).length * 100 + f.g.length });
  });

  // 3. Only the longest: what stands every time inside a longer one is not listed by itself.
  const holds = (x, y) => x !== y && y.hits.every((h) => x.hits.some((q) => q.v === h.v && q.s <= h.s && q.e >= h.e && q.e - q.s > h.e - h.s));
  // A father's own name stands inside the full name of his son, and his father's father after it.
  const lines = out.filter((x) => x.kind === 'person').flatMap((x) => x.hits.map((h) => ({ v: h.v, s: h.s, e: h.r.all.filter((t) => t.line && t.line === h.from.line).reduce((m, t) => Math.max(m, t.e), h.e) })));
  const father = (x) => (x.kind === 'name' || x.kind === 'person') && x.hits.every((h) => lines.some((l) => l.v === h.v && l.s < h.s && l.e >= h.e));
  const kept = out.filter((x) => !(o.skip && o.skip.has(x.key)) && !out.some((y) => !y.check && holds(y, x)) && !father(x));
  const rank = (x) => (x.check === NOT_BOTH ? 5 : x.check ? 4 : x.kind === 'person' ? 0 : x.kind === 'name' ? 1 : x.kind === 'phrase' ? 2 : 3);
  kept.forEach((x) => { x.hits.sort((a, b) => a.v.number - b.v.number || a.s - b.s); x.text = wording(x); });
  return kept.sort((a, b) => rank(a) - rank(b) || (b.weight || 0) - (a.weight || 0) || a.hits[0].v.number - b.hits[0].v.number || a.hits[0].s - b.hits[0].s);
}
const RARE = 25;

/** The single words both sides have (v8.79.0): "fight" in Nehemiah 4:8 and 4:20 is too usual in the KJV for the list above, and he was told "none".
 *  Everyday words (isCommonWord, WEAK) and names are left out, and a word that only stands inside what is listed already (shown: findRepeats' own list).
 *  o as in findRepeats, with other. The rarest in the KJV first; one that stands in half of the chapter's verses last. */
export function sharedWords(o, shown) {
  const by = new Map(), seen = new Set(), all = o.chapter || o.mine.concat(o.other);
  const inVerses = (k) => all.filter((v) => (String(v.text || '').match(WORD) || []).some((w) => fold(w) === k)).length;
  [[o.mine, true], [o.other, false]].forEach(([vs, a]) => vs.map((v) => read(v, o.isName)).forEach((r) => r.t.forEach((t) => {
    const spot = r.v.number + ':' + t.s; // a verse that stands in both sections is no match with itself
    if (t.name || t.line || plain(t.w) || seen.has(spot)) return;
    seen.add(spot);
    if (!by.has(t.k)) by.set(t.k, []);
    by.get(t.k).push({ r, v: r.v, a, from: t, to: t, s: t.s, e: t.e });
  })));
  const listed = (h) => shown.some((x) => x.hits.some((q) => q.v === h.v && q.s <= h.s && q.e >= h.e));
  const out = [...by].filter(([, hits]) => hits.some((h) => h.a) && hits.some((h) => !h.a) && !hits.every(listed)).map(([key, hits]) => {
    hits.sort((p, q) => p.v.number - q.v.number || p.s - q.s);
    const x = { key, kind: 'word', check: '', hits, worn: inVerses(key) >= Math.max(5, all.length / 2) };
    x.text = wording(x);
    return x;
  });
  return out.sort((p, q) => p.worn - q.worn || o.rare(p.key) - o.rare(q.key) || p.hits[0].v.number - q.hits[0].v.number);
}

/** The words as the verses have them: this section's first, and another wording beside it ("the other piece / another piece"). */
function wording(x) {
  const before = (h) => h.r.all[h.r.all.indexOf(h.from) - 1], after = (h) => h.r.all[h.r.all.indexOf(h.to) + 1], near = (h, t) => t && t.part === h.from.part;
  const lead = x.kind === 'person' || x.kind === 'word' ? '' : (() => { const l = x.hits.map((h) => (near(h, before(h)) ? before(h).w.toLowerCase() : '')); return LEAD.has(l[0]) && l.every((w) => w === l[0]) ? l[0] : ''; })();
  const tail = x.kind === 'phrase' && x.hits.every((h) => near(h, after(h)) && after(h).w.toLowerCase() === 'of');
  const say = (h) => {
    // "the other piece" beside "another piece": the small word is part of the wording there.
    const b = before(h), own = !lead && /^other$/i.test(h.from.w) && near(h, b) && LEAD.has(b.w.toLowerCase());
    return h.r.text.slice(lead || own ? b.s : h.s, tail ? after(h).e : h.e);
  };
  if (x.kind === 'person' || x.check) return x.check ? x.hits[0].from.w.replace(/[’']s?$/, '') : say(x.hits[0]);
  const bareOf = (t) => (t.toLowerCase().match(WORD) || []).filter((w) => !/^(?:and|also|even)$/.test(w)).filter((w, i, a) => !(SMALL.has(w) && a.length > 2 && !/^other$/.test(a[i + 1] || ''))).join(' ');
  const seen = [], list = [];
  [x.hits.find((h) => h.a), ...x.hits.filter((h) => !h.a), ...x.hits].forEach((h) => { const t = say(h), b = bareOf(t); if (!seen.includes(b)) { seen.push(b); list.push(t); } });
  return list.slice(0, 2).join(' / ');
}

/** Where they stand: [{ at: 'B', stops: ['4'] }, …] in the order given (this section first). */
export function whereOf(hits, first) {
  const by = new Map();
  hits.forEach((h) => { const at = h.v.at || ''; if (!by.has(at)) by.set(at, []); if (!by.get(at).includes(h.v.stop)) by.get(at).push(h.v.stop); });
  const l = [...by].map(([at, stops]) => ({ at, stops }));
  if (l.length === 1 && l[0].stops.length === 1 && hits.length > 1) l[0].times = hits.length;
  return l.filter((x) => x.at === first).concat(l.filter((x) => x.at !== first));
}
/** What he types, in the chapter's verses: the same simple differences are the same; the last word may be half typed. → [{ v, s, e }] */
export function searchVerses(verses, typed) {
  const q = (String(typed || '').match(WORD) || []).filter((w) => !SMALL.has(w.toLowerCase())), keys = q.map(fold), last = keys.length - 1;
  if (!keys.length) { const only = (String(typed || '').match(WORD) || [])[0]; return only ? verses.flatMap((v) => [...v.text.matchAll(WORD)].filter((m) => m[0].toLowerCase() === only.toLowerCase()).map((m) => ({ v, s: m.index, e: m.index + m[0].length }))) : []; }
  return verses.flatMap((v) => {
    const t = [...v.text.matchAll(WORD)].map((m) => ({ s: m.index, e: m.index + m[0].length, k: fold(m[0]), w: m[0].toLowerCase() })).filter((x) => !SMALL.has(x.w)), out = [];
    for (let i = 0; i + keys.length <= t.length; i++) if (keys.every((k, j) => t[i + j].k === k || (j === last && q[j].length > 2 && t[i + j].w.startsWith(q[j].toLowerCase())))) { out.push({ v, s: t[i].s, e: t[i + last].e }); i += last; }
    return out;
  });
}

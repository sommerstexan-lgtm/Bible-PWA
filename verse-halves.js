// A verse split between two sections (Nehemiah 1:11a in B′, 11b in A′) has one key point, kept with the whole verse. The owner opened B′ and
// found the key point about 11b there ("the wrong summary for the wrong verses"). So each sentence of it is shown only with the half it speaks of.
const LITTLE = new Set('the and that this with from have has had was were are his her him them they their thy thine thee thou you your our for not but all who whom which when then than into unto upon also will shall would there here what said say says saying did does done been being its about after before because'.split(' '));
const stem = (w) => w.replace(/'s$/, '').replace(/(ings?|ed|eth|est|es|ers?|s)$/, '').slice(0, 6);
const words = (t) => new Set((String(t).toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || []).filter((w) => w.length > 2 && !LITTLE.has(w)).map(stem));

/** Which half a sentence speaks of: 'here', 'other', 'both', or '' when the words cannot tell. A half named (11b) decides. */
export function sideOf(sentence, here, other, half, n) {
  const m = new RegExp('(?:^|[^0-9])' + n + '([ab])(?![a-z])', 'i').exec(sentence);
  if (m) return m[1].toLowerCase() === half ? 'here' : 'other';
  const h = words(here), o = words(other), w = [...words(sentence)];
  const a = w.filter((x) => h.has(x) && !o.has(x)).length, b = w.filter((x) => o.has(x) && !h.has(x)).length;
  return a && b ? 'both' : a ? 'here' : b ? 'other' : '';
}
/** A note written half by half: "11a: …" and "11b: …", each on its own line. → { a, b } or null when it has no such labels. */
export function labelled(text, n) {
  const re = new RegExp('^[ \\t]*' + n + '([ab])[ \\t]*:[ \\t]*', 'gim'), t = String(text || ''), m = [...t.matchAll(re)];
  if (!m.length) return null;
  const out = { a: t.slice(0, m[0].index).trim(), b: '' };
  m.forEach((x, i) => { const h = x[1].toLowerCase(), s = t.slice(x.index + x[0].length, i + 1 < m.length ? m[i + 1].index : t.length).trim(); out[h] = [out[h], s].filter(Boolean).join('\n'); });
  return out;
}
export const joinHalves = (h, n) => ['a', 'b'].filter((x) => String(h[x] || '').trim()).map((x) => n + x + ': ' + h[x].trim()).join('\n');
/** What stands in each half's own box, every word once. full, at: the verse and where its second half begins (0: not known). */
export function halvesOf(text, n, full, at) {
  const l = labelled(text, n);
  if (l) return l;
  const t = String(text || '');
  if (!t.trim() || !at) return { a: t.trim(), b: '' };
  const one = full.slice(0, at), two = full.slice(at), parts = sentences(t), out = { a: '', b: '' };
  let last = 'a'; // what cannot be told follows the sentence before it; at the start, it is about the first half
  const sides = parts.map((p) => { const s = sideOf(p, one, two, 'a', n); if (s) last = s === 'other' ? 'b' : 'a'; return s ? last : ''; });
  const first = sides.find(Boolean);
  last = first && parts.length > 1 && /\n\s*$/.test(parts[0]) ? 'a' : first || 'a';
  parts.forEach((p, i) => { last = sides[i] || last; out[last] += p; });
  return { a: out.a.trim(), b: out.b.trim() };
}
const sentences = (t) => t.match(/[^.!?\n]*(?:[.!?](?=\d)[^.!?\n]*)*[.!?]*["”’)]*(?:\s*\([^()\n]*\d:\d[^()\n]*\)\.?)?\s*/g).filter((x) => x.trim());
/** The key point of verse v (from sectionVersesExact) as it belongs in this section: '' when it is all about the other half.
 *  A sentence that cannot be told stays with the one before it; when none can be told, the whole is shown in both. */
export function pointFor(text, v) {
  const t = String(text || '');
  if (!t.trim() || !v.keep) return t;
  const lab = labelled(t, v.number);
  if (lab) return lab[v.keep[0] ? 'b' : 'a'];
  const [a, b] = v.keep, here = v.fullText.slice(a, b), other = v.fullText.slice(0, a) + v.fullText.slice(b), half = a ? 'b' : 'a';
  const parts = sentences(t);
  let last = '';
  const sides = parts.map((p) => (last = sideOf(p, here, other, half, v.number) || last));
  const first = sides.find(Boolean);
  if (!first) return t;
  return parts.filter((p, i) => (sides[i] || first) !== 'other').join('').trim();
}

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
/** The key point of verse v (from sectionVersesExact) as it belongs in this section: '' when it is all about the other half.
 *  A sentence that cannot be told stays with the one before it; when none can be told, the whole is shown in both. */
export function pointFor(text, v) {
  const t = String(text || '');
  if (!t.trim() || !v.keep) return t;
  const [a, b] = v.keep, here = v.fullText.slice(a, b), other = v.fullText.slice(0, a) + v.fullText.slice(b), half = a ? 'b' : 'a';
  const parts = t.match(/[^.!?\n]*(?:[.!?](?=\d)[^.!?\n]*)*[.!?]*["”’)]*(?:\s*\([^()\n]*\d:\d[^()\n]*\)\.?)?\s*/g).filter((x) => x.trim());
  let last = '';
  const sides = parts.map((p) => (last = sideOf(p, here, other, half, v.number) || last));
  const first = sides.find(Boolean);
  if (!first) return t;
  return parts.filter((p, i) => (sides[i] || first) !== 'other').join('').trim();
}

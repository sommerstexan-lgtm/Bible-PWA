// ---------- Replace, without putting a verse's name inside the KJV's words (v8.54.0) ----------
// ⇄ Replace and "Fix it there too" change the same words in every box. When the new words have a verse's name in them, (Ezra 8:25), and
// the old ones do not, a place in the middle of a longer quotation is left as it is: the name would stand among the KJV's own words.
const HAS_REF = /\d+:\d+/;
/** t: the text; re: what is looked for (flag g); to(m): what goes in. Returns { text, n: changed, left: places left alone }. */
export function replaceSafe(t, re, to) {
  let n = 0, left = 0;
  const s = String(t);
  const marks = [...s.matchAll(/"[^"\n]*"|“[^”\n]*”/g)].map((m) => [m.index, m.index + m[0].length]);
  re.lastIndex = 0;
  const text = s.replace(re, (...a) => {
    const m = a[0], at = a.find((x, i) => i && typeof x === 'number'), w = to(m);
    if (HAS_REF.test(w) && !HAS_REF.test(m) && marks.some(([x, y]) => at > x && at + m.length < y)) { left++; return m; }
    n++;
    return w;
  });
  return { text, n, left };
}

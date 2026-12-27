// ---------- Wrap up: the KJV's words in a note get their verse (v8.11.4; its own file, and mended, v8.54.1) ----------
// Eight words or more of a verse of the chapter, with no verse named near them, get its name after them.
// v8.54.1: "the silver and the gold and the vessels" is in Ezra 8:25 and 8:30, and so it named those two IN THE MIDDLE of the owner's
// quotation of 8:33, which has the same words. So: words that are part of a longer run of one verse belong to that verse, and nothing
// is ever put inside a pair of quotation marks.
const REF = /\b\d+\s*:\s*\d+|\bvv?\.\s*\d+/i;
export function citeQuotes(text, bookName, chapter, verses) {
  const t = String(text || '');
  const toks = [...t.matchAll(/[A-Za-z]+/g)].map((x) => ({ w: x[0].toLowerCase(), a: x.index, b: x.index + x[0].length }));
  if (toks.length < 7) return t;
  let runs = [];
  verses.forEach((v) => {
    const vs = ' ' + (String(v.text || '').toLowerCase().match(/[a-z]+/g) || []).join(' ') + ' ';
    let i = 0;
    while (i < toks.length) {
      let L = 0;
      while (i + L < toks.length && vs.includes(' ' + toks.slice(i, i + L + 1).map((x) => x.w).join(' ') + ' ')) L++;
      if (L >= 8) { runs.push({ a: toks[i].a, b: toks[i + L - 1].b, n: Number(v.number) }); i += L; } else i++;
    }
  });
  runs = runs.filter((r) => !runs.some((x) => x.a <= r.a && x.b >= r.b && x.b - x.a > r.b - r.a));
  if (!runs.length) return t;
  const marks = [...t.matchAll(/"[^"\n]*"|“[^”\n]*”/g)].map((m) => [m.index, m.index + m[0].length]);
  const by = new Map();
  runs.forEach((r) => { const k = r.a + ':' + r.b; const x = by.get(k) || Object.assign({}, r, { ns: [] }); x.ns.push(r.n); by.set(k, x); });
  let out = t;
  [...by.values()].sort((x, y) => y.b - x.b).forEach((r) => {
    if (REF.test(t.slice(Math.max(0, r.a - 50), Math.min(t.length, r.b + 30)))) return;
    let end = r.b;
    const q = marks.find(([x, y]) => r.a > x && r.a < y) || marks.find(([x, y]) => end > x && end < y);
    if (q) { // your own "and" after the closing mark may be the verse's next word too: the quotation ends at its mark
      if (/[A-Za-z]/.test(t.slice(Math.min(r.b, q[1]), q[1]))) return; // the quotation goes on: its verse is not this one alone
      end = q[1];
    } else while (end < t.length && /["”’')]/.test(t[end]) && end - r.b < 3) end++;
    const ns = [...new Set(r.ns)].sort((a, b) => a - b);
    out = out.slice(0, end) + ' (' + bookName + ' ' + chapter + ':' + ns.join(', ') + ')' + out.slice(end);
  });
  return out;
}

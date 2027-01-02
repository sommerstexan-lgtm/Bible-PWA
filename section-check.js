// ---------- A Main point that tells another section's verses (v8.57.0) ----------
// Ezra 9: the box for B (9:3–5) told 9:1–2 again, which is A, and never came to 9:5; the box for C′ (9:13) spoke only of 9:14. No check saw it.
// A Main point says what its own section says. Verses further off, or of the section it answers (A and A′), are named to connect them, and that
// is right writing: only the sections beside it are asked about. Tried on ten finished studies (checks/writing-check.mjs, part 10).

/** The verses of the chapter named in a text: [{ n, at }], also "Ezra 9:1-2", "(Ezra 9:1, 3)", "v. 5" and "vv. 5–6". */
export function versesNamed(text, book, chapter) {
  const out = [], name = String(book || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const list = '(\\d+[a-d]?(?:\\s?[–,-]\\s?\\d+[a-d]?(?!\\s*:))*)';
  const re = new RegExp('(?:(?<![A-Za-z] ?)|(?<=\\b' + name + ' ))' + Number(chapter) + ':' + list + '|\\bvv?\\.?\\s?' + list, 'g');
  for (const m of String(text || '').matchAll(re)) (m[1] || m[2]).split(',').forEach((x) => {
    const [a, b] = x.split(/[–-]/).map((y) => parseInt(y, 10));
    if (a) for (let n = a; n <= Math.min(b || a, a + 60); n++) out.push({ n, at: m.index });
  });
  return out;
}
const run = (ns) => { const s = [...new Set(ns)].sort((a, b) => a - b), out = []; s.forEach((n) => { const l = out[out.length - 1]; if (l && n === l[1] + 1) l[1] = n; else out.push([n, n]); }); return out.map(([a, b]) => (a === b ? a : a + '–' + b)).join(', '); };

/** o: { book: 'Ezra', chapter, label: 'B', nums: Set, beside: [{ label, nums: Set }], partner: Set of verse numbers it may tell }.
 *  Returns null, or { msg, at, named: [verse numbers told that are not its own], missing: [its own it never names] }. */
export function sectionSlip(text, o) {
  if (!o || !o.nums || !o.nums.size) return null;
  const seen = versesNamed(text, o.book, o.chapter);
  if (!seen.length) return null;
  const own = seen.filter((x) => o.nums.has(x.n)), ref = (ns) => o.book + ' ' + o.chapter + ':' + run(ns);
  const next = seen.filter((x) => !o.nums.has(x.n) && !(o.partner && o.partner.has(x.n)) && o.beside.some((b) => b.nums.has(x.n)));
  // One that begins with its own verse and looks on to the next is right ("… and what Ezra asks next rests on it (Ezra 9:14)").
  if (!next.length || next[0] !== seen[0]) return null;
  // So is one that begins with the single verse that leads into it, and goes on to its own ("Nehemiah 7:7 introduces the list", 7:8–60; v8.86.2).
  const first = seen.findIndex((x) => o.nums.has(x.n)), lead = Math.min(...o.nums) - 1;
  if (first > 0 && seen.slice(0, first).every((x) => x.n === lead)) return null;
  const whose = o.beside.filter((b) => next.some((x) => b.nums.has(x.n))).map((b) => b.label);
  const told = [...new Set(next.map((x) => x.n))], missing = [...o.nums].filter((n) => !own.some((x) => x.n === n));
  const is = 'This box is ' + o.label + ', ' + ref([...o.nums]) + '. ';
  const msg = !own.length ? is + 'It speaks of ' + ref(told) + ', which is ' + whose.join(' and ') + ', and names none of its own verses'
    : is + 'It begins with ' + ref(told) + ', which is ' + whose.join(' and ') + (missing.length && missing.length < o.nums.size && o.nums.size <= 8 ? ', and never names ' + ref(missing) : '');
  return { msg: msg + '.', at: next[0].at, named: told, missing, none: !own.length };
}

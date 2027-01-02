// The KJV on this device is the KJV (v8.86.1). The owner copied Exodus 28:30 from the app and it was another translation: a device keeps its own
// copy of every book, a file or a backup can put any text there, and at the start the verses were only counted. So every verse is compared with the
// KJV that comes with the app (kjv-ot.json, kjv-nt.json); a book that differs anywhere is put right, and his colors move with their words.
// What was compared already, and has not changed since, is not compared again. Guarded by checks/kjv-verify-browser.js.

/** A number for the words of these books, to see at the next start whether they are still the same. */
export function markOf(books) {
  let a = 2166136261, b = 5381;
  const add = (s) => { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } };
  books.slice().sort((x, y) => (x.id < y.id ? -1 : 1)).forEach((x) => { add('#' + x.id); (x.chapters || []).forEach((c) => { add('.' + c.number); (c.verses || []).forEach((v) => add(v.number + String(v.text))); }); });
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const versesOf = (book) => { const m = new Map(); ((book && book.chapters) || []).forEach((c) => (c.verses || []).forEach((v) => m.set(Number(c.number) + '.' + Number(v.number), String(v.text)))); return m; };
/** The verses of a book on this device that are not as the KJV has them: [{ key, was, now }] (was '': it was missing; now '': the KJV has no such verse). */
export function wrongVerses(mine, kjv) {
  const a = versesOf(mine), b = versesOf(kjv), out = [];
  b.forEach((now, k) => { const was = a.get(k); if (was !== now) out.push({ key: kjv.id + '.' + k, was: was || '', now }); });
  a.forEach((was, k) => { if (!b.has(k)) out.push({ key: kjv.id + '.' + k, was, now: '' }); });
  return out;
}
const words = (t) => [...t.matchAll(/[A-Za-z][A-Za-z'’]*/g)].map((m) => ({ w: m[0].toLowerCase().replace(/’/g, "'"), a: m.index, z: m.index + m[0].length }));
/** Colors kept by their place in the old wording → the same words in the new. Words the KJV does not have there: what stands between the nearest it has. None is lost. */
export function moveRanges(ranges, was, now) {
  const A = words(was), B = words(now), L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1)), to = new Array(A.length).fill(-1);
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i].w === B[j].w ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  for (let i = 0, j = 0; i < A.length && j < B.length;) { if (A[i].w === B[j].w) to[i++] = j++; else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return ranges.map((r) => {
    if (r.start <= 0 && r.end >= was.length) return Object.assign({}, r, { start: 0, end: now.length }); // the whole verse
    const hit = A.map((x, i) => (x.z > r.start && x.a < r.end ? to[i] : -1)).filter((j) => j >= 0);
    if (hit.length || !B.length) return Object.assign({}, r, hit.length ? { start: B[hit[0]].a, end: B[hit[hit.length - 1]].z } : { start: 0, end: now.length });
    const i = A.findIndex((x) => x.z > r.start), at = i < 0 ? A.length : i, near = to.slice(0, at).filter((j) => j >= 0), after = to.slice(at).find((j) => j >= 0);
    const z = Math.max(0, (after === undefined ? B.length : after) - 1), a = Math.min(near.length ? near[near.length - 1] + 1 : 0, z);
    return Object.assign({}, r, { start: B[a].a, end: B[z].z });
  });
}
/** d: { books (this device's KJV books), load(testament) → the app's own books, put(book), colors(key), setColors(key, ranges), marks(key), setMarks(key, starts), seen, keep(mark) }
 *  → null: compared before, nothing has changed; or { verses, books: [{ id, name, n }] }. */
export async function verifyKjv(d) {
  if (!d.books.length || d.seen === markOf(d.books)) return null;
  const pack = (await Promise.all(['OT', 'NT'].map((t) => d.load(t)))).flat(), out = { verses: 0, books: [] };
  for (let i = 0; i < d.books.length; i++) {
    const mine = d.books[i], kjv = pack.find((b) => b.id === mine.id);
    if (!kjv) continue;
    const wrong = wrongVerses(mine, kjv);
    if (!wrong.length) continue;
    for (const w of wrong) {
      if (!w.was || !w.now) continue;
      const c = await d.colors(w.key), m = await d.marks(w.key);
      if (c && c.length) await d.setColors(w.key, moveRanges(c, w.was, w.now));
      if (m && m.length) await d.setMarks(w.key, moveRanges(m.map((p) => ({ start: p, end: p + 1 })), w.was, w.now).map((r) => r.start));
    }
    await d.put(kjv);
    d.books[i] = kjv;
    out.verses += wrong.length; out.books.push({ id: kjv.id, name: kjv.name, n: wrong.length });
  }
  d.keep(markOf(d.books));
  return out;
}

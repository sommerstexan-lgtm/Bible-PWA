// v8.57.0: two marks, not one. ✓ Checked used to mean only that spelling, verses and quotations were looked at; Ezra 9 had it with 20
// mistakes in it. Now each box also remembers that its very words were read for meaning (read-chapter-view.js), and ✓ Checked needs both.
// The ✓ on Chapter study's Check button (v8.45.0). Each chapter's last check is remembered with a print of
// the very words it read, so the ✓ is shown only while your writing is still what was checked.
const KEY = 'kjv-check-marks'; // kept in backups with the other kjv- settings

const load = () => { try { const m = JSON.parse(localStorage.getItem(KEY) || '{}'); return m && typeof m === 'object' ? m : {}; } catch (_) { return {}; } };

// A short print of a text (cyrb53): another letter anywhere gives another print.
export function print(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
export const printOf = (boxes) => print(boxes.map((b) => b.where + '\u0001' + b.text.trim()).sort().join('\u0002'));

// v8.57.1: a ✓ belongs to the rules it was earned under. Ezra 9 still said ✓ Spelling when the rules that found B, C and Ezzra had just come.
// Raise RULES whenever the checks learn to find something new: every chapter is then checked again, by itself, when Chapter study shows it
// (v8.66.0: `stale` in look(); it used to ask for a tap in every finished chapter). What was read for meaning stays.
const RULES = 3;
const stillGood = (r) => r.v === RULES;

/** The last check of a chapter: { at, left, good: under the rules of today }, or null (Step by step). */
export function last(key) { const r = load()[key]; return r && r.p ? { at: r.at, left: r.left || 0, good: stillGood(r) } : null; }
// left: how many things the check still lists. Nothing written is never marked as checked.
export function remember(key, boxes, left) {
  const m = load();
  if (boxes.length) m[key] = Object.assign({}, m[key], { p: printOf(boxes), left, v: RULES, at: Date.now() });
  else delete m[key];
  save(m);
}
const save = (m) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {} };

// Read for meaning, box by box: another word in a box, and that box is to be read again; the others keep theirs.
export const boxPrint = (where, text) => print(where + '\u0001' + String(text).trim());
export function markRead(key, prints) {
  const m = load(), r = m[key] = m[key] || {};
  r.read = [...new Set((r.read || []).concat(prints))].slice(-600);
  save(m);
}
/** A correction put in (or taken back), or a slip the app itself mended: the box was read, and stays so with its new words. */
export function moveRead(key, where, was, now) {
  if (((load()[key] || {}).read || []).includes(boxPrint(where, was))) markRead(key, [boxPrint(where, now)]);
}
export function unread(key, boxes) { const had = new Set((load()[key] || {}).read || []); return boxes.filter((b) => !had.has(boxPrint(b.where, b.text))); }
/** Where the meaning stands: { ok, say }. waiting: corrections not decided yet. */
export function meaning(key, boxes, waiting = 0) {
  const n = unread(key, boxes).length;
  return waiting ? { ok: false, n, say: waiting + ' to decide' } : !n ? { ok: true, n, say: '' } : n === boxes.length ? { ok: false, n, say: 'meaning not read' } : { ok: false, n, say: n + ' to read again' };
}

// What the button says for a chapter: its name, the line under it, and is: 'ok' | 'half' | 'todo' | 'start' | ''.
export function look(key, boxes, waiting = 0) {
  const read = boxes.filter((b) => !b.note); // the key points of the verses are checked, and read for meaning where they are joined
  if (!boxes.length) return { is: 'start', label: '✏️ Start writing', sub: 'tap to begin' };
  const r = load()[key];
  if (!r || !r.p) return { is: '', label: 'Check', sub: 'not checked yet' };
  if (!stillGood(r)) return { is: '', label: 'Check', sub: 'new rules: checking', stale: true };
  if (r.p !== printOf(boxes)) return { is: '', label: 'Check', sub: 'changed: check again' };
  if (r.left) return { is: 'todo', label: 'Check · ' + r.left + ' to fix', sub: 'tap to see ' + (r.left === 1 ? 'it' : 'them') };
  const m = meaning(key, read, waiting);
  // A phone shows only the name: it must say by itself that one mark is missing.
  return m.ok ? { is: 'ok', label: '✓ Checked', sub: 'and for meaning' } : { is: 'half', label: '✓ Spelling', sub: m.say };
}

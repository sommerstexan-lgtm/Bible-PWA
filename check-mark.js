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

// left: how many things the check still lists. Nothing written is never marked as checked.
export function remember(key, boxes, left) {
  const m = load();
  if (boxes.length) m[key] = { p: printOf(boxes), left, at: Date.now() };
  else delete m[key];
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {}
}

// What the button says for a chapter: its name, the line under it, and is: 'ok' | 'todo' | 'start' | ''.
export function look(key, boxes) {
  if (!boxes.length) return { is: 'start', label: '✏️ Start writing', sub: 'tap to begin' };
  const r = load()[key];
  if (!r) return { is: '', label: 'Check', sub: 'not checked yet' };
  if (r.p !== printOf(boxes)) return { is: '', label: 'Check', sub: 'changed: check again' };
  if (r.left) return { is: 'todo', label: 'Check · ' + r.left + ' to fix', sub: 'tap to see ' + (r.left === 1 ? 'it' : 'them') };
  return { is: 'ok', label: '✓ Checked', sub: 'nothing to fix' };
}

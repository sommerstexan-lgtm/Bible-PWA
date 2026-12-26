// Corrections sent for a chapter (v8.46.0): kept on the site (studies/fixes/index.json names the list for a chapter),
// offered in its Chapter study only when your own writing still has words they correct, and put in with one tap.
// A list: { key, label, fixes: [{ find, text, note? }] }; note: only in the General Note, no box holds it.

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Words as they stand in a box: any spacing, straight or curly quotation marks; a verse of this chapter written
// "Ezra 6:7", "v. 7" or "v7" (the General Note writes it out), and its (Ezra 6:7) after a quotation may be missing.
export function finder(find, label = '') { // label: the chapter, "Ezra 6"
  const soft = (s) => esc(s).replace(/\s+/g, '\\s+').replace(/["“”]/g, '["“”]').replace(/['’‘]/g, "['’‘]").replace(/[–-]/g, '\\s?[–-]\\s?');
  if (!label) return new RegExp(soft(find), 'g');
  const ref = esc(label) + ':([\\d–-]+(?:, ?[\\d–-]+)*)';
  const short = find.replace(new RegExp('\\s*\\(' + ref + '\\)', 'g'), '').trim().length < 15; // little but a verse: it must be there
  let out = '', at = 0;
  for (const m of find.matchAll(new RegExp('(\\s*)\\(' + ref + '\\)(\\s*)|' + ref, 'g'))) {
    const v = (x) => '(?:' + esc(label) + ':|vv?\\.?\\s?)' + soft(x);
    out += soft(find.slice(at, m.index));
    if (m[4]) out += v(m[4]);
    else out += short ? soft(m[1]) + '\\(' + v(m[2]) + '\\)' + soft(m[3]) : '(?:' + (m[1] ? '\\s*' : '') + '\\(' + v(m[2]) + '\\))?' + (m[3] ? '\\s*' : '');
    at = m.index + m[0].length;
  }
  return new RegExp(out + soft(find.slice(at)), 'g');
}

// One text with every correction that fits it; used: which ones (their numbers).
export function correct(text, fixes, label) {
  let now = String(text || '');
  const used = [];
  fixes.forEach((f, k) => {
    const next = now.replace(finder(f.find, label), () => f.text);
    if (next !== now) { now = next; used.push(k); }
  });
  return { now, used };
}

// What would change: { changes: [{ b, was, now }], used: Set, missing: [numbers found neither old nor new] }.
export function plan(boxes, fixes, label) {
  const own = fixes.map((f) => (f.note ? null : f));
  const changes = [], used = new Set();
  const list = own.map((f) => f || { find: '\u0000', text: '\u0000\u0000' });
  boxes.forEach((b) => { const r = correct(b.text, list, label); if (r.used.length) { changes.push({ b, was: b.text, now: r.now }); r.used.forEach((k) => used.add(k)); } });
  const missing = own.map((f, k) => k).filter((k) => own[k] && !used.has(k) && !boxes.some((b) => finder(own[k].text).test(b.text)));
  return { changes, used, missing };
}

// What was read is kept for a minute (Chapter study is drawn at every pause in typing), then asked for again: a list sent
// while the app is open shows without a restart (v8.51.3). With no connection, what was read before still stands.
const KEEP = 60000;
const kept = new Map(); // file: { at, data }
let asked = new Map(); // one question at a time for each file
function read(f) {
  const k = kept.get(f);
  if (k && Date.now() - k.at < KEEP) return Promise.resolve(k.data);
  if (!asked.has(f)) {
    const mine = asked;
    mine.set(f, fetch('studies/fixes/' + f, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => { kept.set(f, { at: mine === asked ? Date.now() : 0, data }); return data; }, () => (k ? k.data : null)).finally(() => mine.delete(f)));
  }
  return asked.get(f);
}
// Back at the app (from another tab, say): ask again the next time.
export function lookAgain() { kept.forEach((k) => { k.at = 0; }); asked = new Map(); }
// The list for a chapter ("ezr.6"), or null: none, or no connection.
export async function listFor(key) {
  const index = await read('index.json');
  const l = index && index[key] ? await read(index[key] + '.json') : null;
  return l && l.key === key && Array.isArray(l.fixes) && l.fixes.every((f) => f && f.find && typeof f.text === 'string') ? l : null;
}

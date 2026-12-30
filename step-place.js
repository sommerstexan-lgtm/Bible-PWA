// ---------- Where he was in a step (v8.75.0) ----------
// The owner closed his note on Nehemiah 3:26 and Verses opened at verse 12, one he had left blank on purpose. A step now opens where he was in
// it, also after a restart; and closing its window with × leaves a button back to that very place (stepAside in app.js).
// Kept on this device, by chapter: { 'neh.3': { verses: { at: '26', label: '3:26' }, sections: …, page: … } }. Guarded by checks/step-place-browser.js.
const KEY = 'kjv-step-place', MAX = 60;
const read = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); return d && typeof d === 'object' ? d : {}; } catch (_) { return {}; } };

/** { at, label } for a step of a chapter, or null. */
export const placeOf = (ch, step) => { const p = (read()[ch] || {})[step]; return p && p.at ? p : null; };
/** at '': forget it. */
export function setPlace(ch, step, at, label = '') {
  const d = read(), was = (d[ch] || {})[step];
  if (was ? was.at === at && was.label === label : !at) return;
  const c = Object.assign({}, d[ch]);
  if (at) c[step] = { at: String(at), label }; else delete c[step];
  delete d[ch]; d[ch] = c; // the newest last
  Object.keys(d).slice(0, -MAX).forEach((k) => delete d[k]);
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (_) {}
}
/** The verse to open with no place kept yet: the furthest one written when he has been writing in order, never one he passed over; else the first. */
export function verseToOpen(verses, noted) {
  const done = verses.filter((v) => noted.has(v)), far = done[done.length - 1];
  if (far && done.length >= verses.filter((v) => v <= far).length / 2) return far;
  return verses.find((v) => !noted.has(v)) || verses[0] || 1;
}

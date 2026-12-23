// ---------- Back survives a restart (v8.43.10) ----------
// The Back steps were kept only while the app was running, and knew verses and chapters but not the
// study screens. An update closed Word study at "year" and left no way back. Now the steps are kept on
// this device, with the study screen that is open; when the app starts again, that screen becomes the
// first Back step ("← Back · Word study · year"). Nothing is opened by itself.
// app.js says what is open (backStudyNow) and opens it again (goNavBack). Guarded by checks/back-browser.js.
const KEY = 'kjv-back';
const MAX = 30;
const NAMES = { words: 'Word study', shape: 'Shape', study: 'Chapter study' };

const valid = (x) => !!(x && typeof x === 'object' && x.bookId && Number(x.chapter) > 0);
/** The same study screen, on the same chapter: only the newest is kept. */
const sameStudy = (a, b) => !!(a.study && b.study && a.study.kind === b.study.kind && a.bookId === b.bookId && Number(a.chapter) === Number(b.chapter));

/** A Back step to a study screen. study: { kind: 'words' | 'shape' | 'study', id, word, field, view } */
export function studyStep(bookId, chapter, study) {
  return { bookId, chapter: Number(chapter), study, label: NAMES[study.kind] + (study.word ? ' · ' + study.word : '') };
}

/** The steps kept from last time; the screen that was open then comes first. */
export function loadBack() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
  if (!d) return [];
  const steps = (Array.isArray(d.steps) ? d.steps : []).filter(valid);
  if (!valid(d.open) || !d.open.study) return steps;
  return steps.filter((x) => !sameStudy(x, d.open)).concat([d.open]);
}

let last = '';
/** Keep the steps and the study screen open now (null when none). Written only when something changed. */
export function saveBack(steps, open) {
  const s = JSON.stringify({ steps: steps.slice(-MAX), open: open || null });
  if (s === last) return;
  try { localStorage.setItem(KEY, s); last = s; } catch (_) {}
}

/** The step on top is where you already are again: it is used up. */
export function atTop(steps, open) {
  const top = steps[steps.length - 1];
  return !!(top && open && sameStudy(top, open));
}

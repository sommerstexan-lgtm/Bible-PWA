// ---------- Back survives a restart (v8.43.10) ----------
// The Back steps were kept only while the app was running, and knew verses and chapters but not the
// study screens. An update closed Word study at "year" and left no way back. Now the steps are kept on
// this device, with the study screen that is open; when the app starts again, that screen becomes the
// first Back step ("← Back · Word study · year"). Nothing is opened by itself.
// app.js says what is open (backStudyNow) and opens it again (goNavBack). Guarded by checks/back-browser.js.
const KEY = 'kjv-back';
const MAX = 30;
const NAMES = { note: 'Your note', page: 'Chapter study', words: 'Word study', shape: 'Shape', study: 'Chapter study', sections: 'Sections', teaching: 'Teaching point', keywords: 'Key words' };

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

// ---------- The box you were writing in (v8.46.3) ----------
// A step also keeps the box: which one, the cursor, and its words when they were typed so shortly before the
// restart that they may not have been saved. Back puts you in that box, with those words.
const sig = (ta) => ta.id || ta.classList[0] + JSON.stringify(Object.assign({}, ta.dataset));
const boxes = (root, s) => [...root.querySelectorAll('textarea')].filter((x) => !x.readOnly && !x.disabled && sig(x) === s);

let typing = null; // { ta, base, t }: base is what the box held before this burst of typing
document.addEventListener('beforeinput', (e) => {
  const ta = e.target;
  if (!ta || ta.tagName !== 'TEXTAREA') return;
  if (!typing || typing.ta !== ta || Date.now() - typing.t > 5000) typing = { ta, base: ta.value, t: 0 };
  typing.t = Date.now();
}, true);

/** The box to come back to in root, or null. last: { ta, at }, the box written in last. */
export function boxOf(root, last) {
  const ta = last && last.ta;
  if (!ta || !ta.isConnected || !root.contains(ta) || !ta.getClientRects().length) return null;
  const b = { sig: sig(ta), n: boxes(root, sig(ta)).indexOf(ta), at: Number(ta.selectionEnd) || 0 };
  if (typing && typing.ta === ta && Date.now() - typing.t < 10000 && ta.value !== typing.base) { b.text = ta.value; b.base = typing.base; }
  return b;
}

/** Find the box again (its screen may still be drawing), put back words that were not saved, and the cursor in it.
 *  here(): false when another word or view is on screen. Words you have changed since are never written over. */
export async function toBox(root, box, here, focus = true) {
  if (!box || !box.sig) return false;
  for (let i = 0; i < 40 && root.isConnected; i++) {
    const ta = here() && boxes(root, box.sig)[box.n];
    if (ta && ta.getClientRects().length) {
      await new Promise((r) => setTimeout(r, 150)); // the screen puts its own scroll back first
      if (!ta.isConnected) continue;
      if (typeof box.text === 'string' && ta.value !== box.text && (ta.value === box.base || box.text.startsWith(ta.value))) {
        ta.value = box.text;
        ta.dispatchEvent(new Event('input', { bubbles: true })); // saved the way typing is
      }
      if (focus) {
        ta.focus({ preventScroll: true });
        try { ta.setSelectionRange(box.at, box.at); } catch (_) {}
        ta.scrollIntoView({ block: 'center' });
      }
      return true;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

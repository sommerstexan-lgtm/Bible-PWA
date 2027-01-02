/* The opening screen's list (v8.43.6): what the app is checking, and what it found, in plain words.
   It covers the app until everything on it is finished, so nothing can be tapped too early.
   A line gets its ✓ only when that check has really finished. index.html draws the screen itself. */

const el = (id) => document.getElementById(id);
let current = null;      // the line being worked on
let shownAt = Date.now();
let anywayT = 0;
const stopKeys = (e) => { if (!e.target.closest || !e.target.closest('#boot')) { e.stopImmediatePropagation(); e.preventDefault(); } };

export const bootUp = () => !!el('boot');

/** Take the screen out of #app, over everything, before the app is drawn under it. */
export function bootCover() {
  const b = el('boot'), app = el('app');
  if (!b) return;
  if (b.parentNode !== document.body) document.body.appendChild(b);
  b.classList.add('boot-over');
  [document.body, document.documentElement].forEach((x) => x.classList.add('booting')); // the time bar sits beside <body>
  if (app) app.inert = true;
  document.addEventListener('keydown', stopKeys, true);
}

/** Start a line: "Checking …". */
export function bootStep(text) {
  const list = el('boot-steps'), msg = el('boot-msg');
  if (!list) return;
  if (!current && !list.children.length) shownAt = Date.now();
  if (current) bootDone(current.firstText);
  const li = document.createElement('li');
  li.innerHTML = '<span class="boot-i" aria-hidden="true"></span><span class="boot-t"></span>';
  li.querySelector('.boot-t').textContent = text;
  li.firstText = text.replace(/…$/, '');
  list.appendChild(li);
  current = li;
  if (msg) msg.textContent = text; // read out by a screen reader
}

/** How far it is. */
export function bootNow(text) { if (current) current.querySelector('.boot-t').textContent = text; }
/** Finish it with what was found. kind: '' ✓, 'warn' ! (worth knowing; the app still opens). */
export function bootDone(text, kind) {
  if (!current) return;
  current.className = kind === 'warn' ? 'is-warn' : 'is-done';
  current.querySelector('.boot-i').textContent = kind === 'warn' ? '!' : '✓';
  if (text) current.querySelector('.boot-t').textContent = text;
  current = null;
}

/** Once the chapter is drawn: a check that takes long can be skipped by hand. */
export function bootMayOpen(after = 10000) {
  clearTimeout(anywayT);
  anywayT = setTimeout(() => {
    const b = el('boot');
    if (!b || el('boot-anyway')) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'boot-anyway'; btn.textContent = 'Open the app now';
    btn.onclick = () => bootClose();
    el('boot-steps').after(btn);
  }, after);
}

export function bootClose() {
  clearTimeout(anywayT);
  const b = el('boot'), app = el('app');
  document.removeEventListener('keydown', stopKeys, true);
  if (app) app.inert = false;
  [document.body, document.documentElement].forEach((x) => x.classList.remove('booting'));
  if (b) b.remove();
}

/** Everything is finished: say so, long enough to be read, and open. */
export async function bootFinish() {
  if (!bootUp()) return;
  const msg = el('boot-msg'), bar = document.querySelector('.boot-bar');
  if (msg) msg.textContent = 'Ready';
  if (bar) bar.classList.add('is-full');
  await new Promise((r) => setTimeout(r, Math.max(700, 1500 - (Date.now() - shownAt))));
  bootClose();
}

/** A check that must not hold the app: its answer, or `late` after ms. */
export const within = (promise, ms, late) => Promise.race([Promise.resolve(promise).catch(() => late), new Promise((r) => setTimeout(() => r(late), ms))]);

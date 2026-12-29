// The first visit (v8.47.0): a card above the chapter that says what this is and offers three ways to begin.
// Shown only on a device that had no Bible on it when the app was opened, until it is closed.
import { whyHtml } from './study-plan.js';
const KEY = 'kjv-welcome';
const get = () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } };
const set = (v) => { try { localStorage.setItem(KEY, v); } catch (_) {} };

export const markNew = () => { if (!get()) set('new'); };
export const isNew = () => get() === 'new';

export function welcomeHtml() {
  return '<section class="welcome" aria-label="Welcome"><h2>Welcome</h2>' +
    '<p>This is the King James Bible, with tools to study it one chapter at a time. It is free, and there is no account.</p>' + whyHtml((s) => s) +
    '<div class="welcome-go"><button type="button" data-w="guide">🧭 Show me how, step by step</button>' +
    '<button type="button" data-w="books">📖 Choose a chapter</button>' +
    '<button type="button" data-w="listen">▶ Listen to this one</button>' +
    '<a href="studies/index.html" target="_blank" rel="noopener">👀 See finished studies</a></div>' +
    '<p class="welcome-s">The <b>📖 Guide</b> is always in the Menu. What you write stays on this device, so make a backup now and then: <b>Menu → Backups</b>.</p>' +
    '<button type="button" class="welcome-x" data-w="close">Got it, close this</button></section>';
}

/** on: { guide, books, listen } */
export function welcomeWire(root, on) {
  const el = root.querySelector('.welcome');
  if (!el) return;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-w]');
    if (!b) return;
    if (b.dataset.w === 'close') { set('seen'); el.remove(); } else on[b.dataset.w]();
  });
}

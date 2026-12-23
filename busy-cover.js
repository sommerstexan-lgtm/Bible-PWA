// A still screen with a progress bar over work that redraws what is behind it (v8.46.1).
// const c = cover('Putting in your corrections'); await c.step(3, 12, 'Box 3 of 12'); c.end();
export function cover(title) {
  const el = document.createElement('div');
  el.className = 'busy-cover';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', title); el.tabIndex = -1;
  el.innerHTML = '<div class="busy-box"><div class="busy-t"></div><div class="busy-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div><div class="busy-s" aria-live="polite"></div></div>';
  el.querySelector('.busy-t').textContent = title;
  const bar = el.querySelector('.busy-bar'), fill = bar.firstChild, say = el.querySelector('.busy-s');
  const from = document.activeElement;
  const keys = (e) => { e.preventDefault(); e.stopPropagation(); }; // nothing behind it is typed into meanwhile
  document.addEventListener('keydown', keys, true);
  document.documentElement.appendChild(el); // beside the time bar, which stands outside the page: over both
  el.focus({ preventScroll: true });
  return {
    // Shown before the work goes on (a hidden page draws nothing: it does not wait for that).
    step(done, of, text) {
      const pc = of ? Math.round((100 * done) / of) : 0;
      fill.style.width = pc + '%'; bar.setAttribute('aria-valuenow', pc); say.textContent = text || '';
      return new Promise((ok) => { const t = setTimeout(ok, 120); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); ok(); }, 0)); });
    },
    end() { document.removeEventListener('keydown', keys, true); el.remove(); if (from && from.isConnected) from.focus({ preventScroll: true }); },
  };
}

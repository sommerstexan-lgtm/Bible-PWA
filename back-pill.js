// The floating "← Back to …" button (v8.52.0): one way to make it, so every one of them has its ✕.
// ✕ only puts the button away: nothing else closes, moves or is saved. Asking to go somewhere again shows a new one.
export function backPill({ label, cls = '', id = '', go, closed, keepFocus = false }) {
  const p = document.createElement('div');
  p.className = 'back-pill ' + cls;
  if (id) p.id = id;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'back-pill-go';
  b.textContent = label;
  b.onclick = () => go(p);
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'back-pill-x';
  x.textContent = '✕';
  x.title = 'Close: I am not going back';
  x.setAttribute('aria-label', 'Close this button; stay here');
  x.onclick = (e) => { e.stopPropagation(); p.remove(); if (closed) closed(); };
  if (keepFocus) p.onmousedown = (e) => e.preventDefault(); // the cursor stays in the box you are writing in
  p.append(b, x);
  document.body.appendChild(p);
  return p;
}

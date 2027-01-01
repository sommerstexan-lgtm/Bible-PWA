// Copy, beside every verse and every note (v8.86.0). The owner, writing A / A′ from what he had written for A: "I really need a copy button beside each
// verse and each note". One button and one way everywhere: a verse is copied as he quotes it, "words" (Nehemiah 7:5), and a note as he wrote it.
// Its word is drawn by the styles (.cp::before), so it is never part of a verse: not in what he selects, and not in where a color stands.
// Tab passes it by: from one note Tab goes to the next note. Guarded by checks/copy-button-browser.js.
export const copyVerse = (n = '') => '<button type="button" tabindex="-1" class="cp" data-cp="verse" aria-label="Copy verse' + (n ? ' ' + n : '') + '" title="Copy this verse with its reference"></button>';
export const copyNote = (name = 'your note') => '<button type="button" tabindex="-1" class="cp cp-n" data-cp="note" aria-label="Copy ' + name + '" title="Copy these words"></button>';

/** A verse as it is quoted: without the comma or stop it ends on, and the … of a half verse. */
export const quoted = (text, ref) => '"' + text.replace(/\s+/g, ' ').trim().replace(/^…\s*/, '').replace(/\s*…$/, '').replace(/[\s,;:.]+$/, '') + '" (' + ref + ')';
const shown = (el) => { const c = el.cloneNode(true); c.querySelectorAll('sup, button').forEach((x) => x.remove()); return c.textContent; };
/** What a tap on this button copies, or ''. d: { ref(key) } */
export function copyOf(b, d) {
  if (b.dataset.cp === 'note') {
    const box = b.closest('.cp-in'), ta = box && box.querySelector('textarea'), t = box && (ta || box.querySelector('.cp-t'));
    return t ? (ta ? t.value : t.textContent).trim() : '';
  }
  const p = b.closest('[data-vkey]'), row = p || b.closest('[data-key]'), el = p || (row && row.querySelector('.verse-text, .cs-verse-text'));
  const t = el ? shown(el).trim() : '';
  return t ? quoted(t, d.ref(p ? p.dataset.vkey : row.dataset.key)) : '';
}
/** What he last took on purpose, by Copy or by selecting his own words beside a box: putting it in another box is no mistake. */
let took = '';
export const tookOnPurpose = () => took;
/** d: { ref, copy(text) → Promise<ok>, fail() } */
export function listenCopy(d) {
  const of = (e) => e.target.closest && e.target.closest('.cp');
  // The box he writes in keeps its cursor: tap Copy, then Ctrl+V.
  ['pointerdown', 'mousedown'].forEach((n) => document.addEventListener(n, (e) => { if (of(e)) { e.preventDefault(); e.stopPropagation(); } }, true));
  document.addEventListener('copy', () => { const s = getSelection(), n = s && s.anchorNode, e = n && (n.nodeType === 1 ? n : n.parentElement); if (e && e.closest('.cp-t')) took = String(s); });
  document.addEventListener('click', async (e) => {
    const b = of(e);
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const t = copyOf(b, d), ok = !!t && await d.copy(t);
    if (!ok) { d.fail(); return; }
    took = t;
    document.querySelectorAll('.cp.is-done').forEach((x) => x.classList.remove('is-done'));
    b.classList.add('is-done'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('is-done'), 1800);
  }, true);
}

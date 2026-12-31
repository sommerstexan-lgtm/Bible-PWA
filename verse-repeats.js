// "Also in this chapter", one line under a verse's note (v8.82.0): words of this verse that come up again, with their verses. A tap opens those verses under it.
// He asked for it while writing on Nehemiah 5:1, and agreed to a line, not a column: here he tells what this one verse says, and comparing is the work of Sections.
// It uses found-repeats.js. It never says why a word returns, links nothing, writes nothing in his note and asks for nothing; with nothing to show it is not there.
import { findRepeats, sharedWords } from './found-repeats.js';
// Everyday words that Sections may still list in a pair; on this line they would crowd out the ones worth hearing.
const USUAL = new Set('great people some moreover beside nothing according together likewise therefore time place'.split(' '));
const MOST = 5;

/** o: { verses: the chapter's [{ number, text }], n, half: '' | 'a' | 'b', cut: where a split verse is cut, isName, rare } → [{ text, hits: [{ n, spans }] }], phrases first; never this verse itself. */
export function repeatsOf(o) {
  const all = o.verses.map((v) => ({ number: Number(v.number), text: String(v.text || ''), stop: String(v.number), at: '' })), me = all.find((v) => v.number === Number(o.n));
  if (!me) return [];
  // half a verse: its own words only (blanks before them, so that every place is still the place in the whole verse)
  const mine = !o.half ? me : Object.assign({}, me, { text: o.half === 'a' ? me.text.slice(0, o.cut) : ' '.repeat(o.cut) + me.text.slice(o.cut) });
  const q = { mine: [mine], other: all.filter((v) => v !== me), isName: o.isName, rare: o.rare, chapter: all }, found = findRepeats(q), out = [];
  found.filter((x) => !x.check).concat(sharedWords(q, found)).forEach((x) => {
    if (x.kind === 'word' && USUAL.has(x.key)) return;
    const by = new Map();
    x.hits.forEach((h) => { if (h.v.number === me.number) return; if (!by.has(h.v.number)) by.set(h.v.number, []); by.get(h.v.number).push([h.s, h.e]); });
    const text = x.text.split(' / ')[0].trim(), hits = [...by].map(([n, spans]) => ({ n, spans }));
    // a word of a phrase already here, and in no other verse than the phrase, says nothing new
    if (!hits.length || out.some((y) => (' ' + y.text.toLowerCase().replace(/[^a-z]+/g, ' ') + ' ').includes(' ' + text.toLowerCase() + ' ') && hits.every((h) => y.hits.some((k) => k.n === h.n)))) return;
    out.push({ text, hits });
  });
  return out;
}
/** 5:5, 7, 8; many verses are counted. */
export const whereSay = (hits, chapter) => (hits.length > 6 ? hits.length + ' verses' : chapter + ':' + hits.map((h) => h.n).join(', '));

/** root: the line's place; o: as above, with { key: 'neh.5', chapter, name: 'Nehemiah 5', esc } */
export function mountRepeats(root, o) {
  const { esc } = o, list = repeatsOf(o);
  if (!list.length) return;
  let on = -1, all = false, most = MOST, wide = 0, from = 0;
  const mark = (t, spans) => { let h = '', a = 0; spans.forEach(([s, e]) => { if (s < a) return; h += esc(t.slice(a, s)) + '<b class="kw-hit hl-skip">' + esc(t.slice(s, e)) + '</b>'; a = e; }); return h + esc(t.slice(a)); };
  const draw = () => {
    const l = all ? list : list.slice(0, most), x = list[on];
    root.innerHTML = '<div class="vr-line"><span class="vr-h">Also in this chapter:</span>' + l.map((r, i) => '<button type="button" class="vr-w" data-i="' + i + '" aria-expanded="' + (i === on) + '"><b>' + esc(r.text) + '</b> ' + whereSay(r.hits, o.chapter) + '</button>').join('') +
      (list.length > l.length ? '<button type="button" class="vr-more">' + (list.length - l.length) + ' more</button>' : '') + '</div>' +
      (x ? '<div class="vr-list">' + x.hits.map((h) => '<p class="vr-v" data-vkey="' + esc(o.key + '.' + h.n) + '"><sup>' + o.chapter + ':' + h.n + '</sup> ' + mark(o.verses.find((v) => Number(v.number) === h.n).text, h.spans) + '</p>').join('') + '</div>' : '');
  };
  // One row, whatever the width: what does not fit is behind "more". On two rows it pushed the verse out of sight on his screen.
  const fit = () => {
    if (all || !root.offsetWidth || root.offsetWidth === wide) return;
    wide = root.offsetWidth; most = MOST; draw();
    while (most > 1 && root.querySelector('.vr-line').lastElementChild.offsetTop > root.querySelector('.vr-line').firstElementChild.offsetTop + 20) { most--; draw(); }
  };
  // his box keeps its cursor
  ['pointerdown', 'mousedown'].forEach((ev) => root.addEventListener(ev, (e) => { if (e.target.closest('button')) e.preventDefault(); }));
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const panel = root.closest('.panel') || root;
    if (on < 0) from = panel.scrollTop;
    if (b.matches('.vr-more')) all = true; else on = Number(b.dataset.i) === on ? -1 : Number(b.dataset.i);
    draw();
    // opened: in sight; closed: the window as it was before, with the verse at its top
    const v = root.querySelector('.vr-list'), nav = panel.querySelector('.vn-nav');
    if (!v) { panel.scrollTop = from; return; }
    const over = v.getBoundingClientRect().bottom - Math.min(panel.getBoundingClientRect().bottom, nav && getComputedStyle(nav).position === 'sticky' ? nav.getBoundingClientRect().top : Infinity);
    if (over > 0) panel.scrollTop += over + 4;
  });
  root.hidden = false; fit(); new ResizeObserver(fit).observe(root);
}

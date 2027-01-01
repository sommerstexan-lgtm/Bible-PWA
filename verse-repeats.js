// "Also in this chapter", one line under a verse's note (v8.82.0): words of this verse that come up again, with their verses. A tap opens those verses under it.
// He asked for it while writing on Nehemiah 5:1, and agreed to a line, not a column: here he tells what this one verse says, and comparing is the work of Sections.
// It uses found-repeats.js. It never says why a word returns, links nothing, writes nothing in his note and asks for nothing; with nothing to show it is not there.
import { copyVerse } from './copy-button.js';
import { findRepeats, sharedWords } from './found-repeats.js';
// Everyday words that Sections may still list in a pair; on this line they would crowd out the ones worth hearing.
const USUAL = new Set('great people some moreover beside nothing according together likewise therefore time place'.split(' '));
const MOST = 5;

/** o: { verses: the chapter's [{ number, text }], n, half: '' | 'a' | 'b', cut: where a split verse is cut, isName, rare } → [{ text, here: its places in this verse, hits: [{ n, spans }] }], phrases first; never this verse itself. */
export function repeatsOf(o) {
  const all = o.verses.map((v) => ({ number: Number(v.number), text: String(v.text || ''), stop: String(v.number), at: '' })), me = all.find((v) => v.number === Number(o.n));
  if (!me) return [];
  // half a verse: its own words only (blanks before them, so that every place is still the place in the whole verse)
  const mine = !o.half ? me : Object.assign({}, me, { text: o.half === 'a' ? me.text.slice(0, o.cut) : ' '.repeat(o.cut) + me.text.slice(o.cut) });
  const q = { mine: [mine], other: all.filter((v) => v !== me), isName: o.isName, rare: o.rare, chapter: all }, found = findRepeats(q), out = [];
  found.filter((x) => !x.check).concat(sharedWords(q, found)).forEach((x) => {
    if (x.kind === 'word' && USUAL.has(x.key)) return;
    const by = new Map(), here = [];
    x.hits.forEach((h) => { if (h.v.number === me.number) { here.push([h.s, h.e]); return; } if (!by.has(h.v.number)) by.set(h.v.number, []); by.get(h.v.number).push([h.s, h.e]); });
    const text = x.text.split(' / ')[0].trim(), hits = [...by].map(([n, spans]) => ({ n, spans }));
    // a word of a phrase already here, and in no other verse than the phrase, says nothing new
    if (!hits.length || out.some((y) => (' ' + y.text.toLowerCase().replace(/[^a-z]+/g, ' ') + ' ').includes(' ' + text.toLowerCase() + ' ') && hits.every((h) => y.hits.some((k) => k.n === h.n)))) return;
    out.push({ text, here, hits });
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
  // The word chosen, marked in his own verse too (he asked, "for visual confirmation and reference"): over his colors while the verses are open, the verse itself untouched.
  const verse = (root.closest('.panel') || root).querySelector('.vn-verse'), can = verse && window.Highlight && window.CSS && CSS.highlights;
  const here = () => {
    if (!can) return;
    const x = list[on], mine = o.verses.find((v) => Number(v.number) === Number(o.n)).text, rs = [];
    const by = o.half === 'b' ? 2 - o.cut : 0; // the second half is shown after "… "
    (x ? x.here : []).forEach(([s, e]) => {
      if (verse.textContent.slice(s + by, e + by) !== mine.slice(s, e)) return;
      const w = document.createTreeWalker(verse, NodeFilter.SHOW_TEXT), r = document.createRange(); let at = 0, open = false;
      for (let n; (n = w.nextNode()); at += n.data.length) {
        if (!open && s + by < at + n.data.length) { r.setStart(n, s + by - at); open = true; }
        if (open && e + by <= at + n.data.length) { r.setEnd(n, e + by - at); rs.push(r); break; }
      }
    });
    if (rs.length) CSS.highlights.set('vr-here', new window.Highlight(...rs)); else CSS.highlights.delete('vr-here');
  };
  if (can) new MutationObserver(() => { if (on >= 0) here(); }).observe(verse, { childList: true, subtree: true }); // he colors a word meanwhile
  const draw = () => {
    const l = all ? list : list.slice(0, most), x = list[on];
    root.innerHTML = '<div class="vr-line"><span class="vr-h">Also in this chapter:</span>' + l.map((r, i) => '<button type="button" class="vr-w" data-i="' + i + '" aria-expanded="' + (i === on) + '"><b>' + esc(r.text) + '</b> ' + whereSay(r.hits, o.chapter) + '</button>').join('') +
      (list.length > l.length ? '<button type="button" class="vr-more">' + (list.length - l.length) + ' more</button>' : '') + '</div>' +
      (x ? '<div class="vr-list">' + x.hits.map((h) => '<p class="vr-v" data-vkey="' + esc(o.key + '.' + h.n) + '">' + copyVerse(h.n) + '<sup>' + o.chapter + ':' + h.n + '</sup> ' + mark(o.verses.find((v) => Number(v.number) === h.n).text, h.spans) + '</p>').join('') + '</div>' : '');
    here();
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
    const v = root.querySelector('.vr-list');
    panel.classList.remove('vr-tight');
    if (!v) { panel.scrollTop = from; return; } // closed: the window as it was before
    // Opened: his verse stays in sight, the word marked in it, and the list has the room that is left, scrolling in itself.
    const nav = panel.querySelector('.vn-nav'), top = (e) => e.getBoundingClientRect().top;
    const room = () => Math.min(panel.getBoundingClientRect().bottom, nav && getComputedStyle(nav).position === 'sticky' ? top(nav) : Infinity) - top(v) - 4;
    const enough = Math.min(v.scrollHeight, 150);
    panel.scrollTop = 0; v.style.maxHeight = '3000px';
    if (room() < enough) panel.classList.add('vr-tight'); // a short window: the question above the box waits
    if (room() < enough && verse) panel.scrollTop = Math.min(enough - room(), top(verse) - panel.getBoundingClientRect().top - 4); // then the title
    const h = Math.max(room(), 84); v.style.maxHeight = h + 'px';
    if (h > room() + 1) panel.scrollTop += h - room(); // a phone, a very long verse
  });
  root.hidden = false; fit(); new ResizeObserver(fit).observe(root);
}

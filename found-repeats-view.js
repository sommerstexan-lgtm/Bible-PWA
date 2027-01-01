// Beside a section's writing box (v8.77.0; a column of its own since v8.78.0: under the box a tip left it two lines): what the KJV repeats in both sides of a pair, inside the section, and in the rest of the chapter.
// It only shows verses: nothing here writes, asks for anything, or says what a match means. found-repeats.js finds them; openSections in app.js gives the verses.
import { copyVerse } from './copy-button.js';
import { findRepeats, sharedWords, whereOf, searchVerses } from './found-repeats.js';
const FIRST = 8;

/** root: the empty .fr; o: { pair: beside a pair's box (v8.80.0: only what the two share, and the search), label: 'B', name: 'Nehemiah 3', key: 'neh.3', partners: ['B′'], verses: [{ number, text, keep, stop, at }], chapter, isName, rare, esc } */
export function mountFound(root, o) {
  const { esc, label } = o, mine = o.verses.filter((v) => v.at === label), base = { mine, isName: o.isName, rare: o.rare, chapter: o.chapter };
  const list = {}, all = {};
  // The names and phrases, then the single words (v8.79.0). "None" is only said when there is no word either, and says what was not counted.
  const both = o.partners.map((p, i) => {
    const pair = label + ' and ' + p, q = Object.assign({ other: o.verses.filter((v) => v.at === p) }, base), items = findRepeats(q), words = sharedWords(q, items);
    return { id: 'both' + i, wid: 'words' + i, title: 'Found in both ' + pair, wtitle: 'Words in both ' + pair, items, words, count: items.length + words.length || 'none',
      none: words.length ? 'No names or phrases in both.' : 'No name, phrase or word was found in both ' + pair + '. Everyday words, such as “said” and “day”, are not counted.' };
  });
  both.forEach((b) => { list[b.id] = b.items; list[b.wid] = b.words; });
  const skip = new Set(both.flatMap((b) => b.items.map((x) => x.key)));
  const later = { inside: () => findRepeats(base), else: () => findRepeats(Object.assign({ other: o.verses.filter((v) => v.at !== label), skip }, base)) };
  const none = { inside: 'No repeated phrases found inside ' + label + '.', else: both.length ? 'Nothing more found elsewhere in this chapter.' : 'Nothing in ' + label + ' was found elsewhere in this chapter.' };

  const where = (x) => whereOf(x.hits, label).map((w) => ' · <span>' + esc((w.at + '\u00a0' + w.stops.map((s) => 'v' + s).join(', ')).trim()) + (w.times ? ', ' + w.times + ' times' : '') + '</span>').join('');
  const lines = (id) => { const l = list[id], n = all[id] ? l.length : FIRST; return l.slice(0, n).map((x, i) => '<button type="button" class="fr-line" data-l="' + id + '" data-i="' + i + '" aria-expanded="false"><b>' + esc(x.text) + '</b>' + where(x) + (x.check ? '<i>' + esc(x.check) + '</i>' : '') + '</button>').join('') +
    (l.length > n ? '<button type="button" class="fr-more" data-more="' + id + '">Show more (' + (l.length - n) + ')</button>' : ''); };
  // The verses with the words marked, each with its section's letter. A half verse as Sections shows it: "… and mourned".
  const verses = (hits) => {
    const by = new Map(); hits.forEach((h) => { const k = h.v.stop + '|' + h.v.at; if (!by.has(k)) by.set(k, []); by.get(k).push(h); });
    return [...by.values()].map((hs) => {
      const v = hs[0].v, from = v.keep ? v.keep[0] : 0, to = v.keep ? v.keep[1] : v.text.length;
      let at = from, h = '';
      hs.slice().sort((a, b) => a.s - b.s).forEach((x) => { if (x.s < at) return; h += esc(v.text.slice(at, x.s)) + '<b class="kw-hit hl-skip">' + esc(v.text.slice(x.s, x.e)) + '</b>'; at = x.e; });
      h += esc(v.text.slice(at, to));
      return '<div class="fr-v">' + (v.at ? '<span class="fr-at">' + esc(v.at) + '</span>' : '') + '<p class="vn-verse ss-v" data-vkey="' + esc(o.key + '.' + v.number) + '">' + copyVerse(esc(v.stop)) + '<sup>' + esc(v.stop) + '</sup> ' + (from ? '… ' : '') + h.trim() + (v.keep && to < (v.fullText || '').length ? ' …' : '') + '</p></div>';
    }).join('');
  };
  const title = (id) => ({ inside: 'Repeated inside ' + label, else: 'Found elsewhere in this chapter', find: 'Search this chapter' }[id]);
  const fold = (id, title) => '<button type="button" class="fr-fold" data-fold="' + id + '" aria-expanded="false">' + esc(title) + '</button>', inside = (id) => '<div class="fr-in" data-in="' + id + '" hidden></div>';
  // The two buttons stand under the list, never scrolled out of sight: he does not look for what he cannot see.
  // What the pair has is said above the list and stays there: the lists he opens pushed it out of sight, and they looked like the pair's (v8.79.0).
  root.innerHTML = (both.length ? '<div class="fr-top">' + both.map((b) => '<h4><button type="button" class="fr-up" data-up="' + b.id + '">' + esc(b.title) + '<span>: ' + b.count + '</span></button></h4>').join('') + '</div>' : '') +
    '<div class="fr-scroll">' + (both.length ? '<div class="fr-both">' + both.map((b) => '<div data-pair="' + b.id + '">' + (both.length > 1 ? '<h4>' + esc(b.title) + '</h4>' : '') + (b.items.length ? '<div data-lines="' + b.id + '">' + lines(b.id) + '</div>' : '<p class="fr-none">' + esc(b.none) + '</p>') + (b.words.length ? '<h4>' + esc(b.wtitle) + '</h4><div data-lines="' + b.wid + '">' + lines(b.wid) + '</div>' : '') + '</div>').join('') + '</div>' : '') + (o.pair ? inside('find') : inside('inside') + inside('else')) + '</div><div class="fr-row">' + (o.pair ? fold('find', title('find')) : fold('inside', title('inside')) + fold('else', title('else'))) + '</div>';
  const view = root.querySelector('.fr-scroll');

  // The box he writes in keeps its cursor: a tap here never takes it away.
  root.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  root.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  // An opened list's heading stays at the top while he reads it: nothing is brought up under it.
  const under = (x) => { const inn = x.closest('.fr-in'), h = inn && inn !== x ? inn.querySelector('h4') : null; return h ? h.offsetHeight : 0; };
  const show = (b, part) => { const r = view.getBoundingClientRect(), p = part.getBoundingClientRect(), t = b.getBoundingClientRect(); if (r.height && p.bottom > r.bottom) view.scrollTop += Math.min(p.bottom - r.bottom, t.top - r.top - under(b)); };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.up) { const to = root.querySelector('[data-pair="' + b.dataset.up + '"]'); if (getComputedStyle(view).overflowY === 'auto') view.scrollTop += to.getBoundingClientRect().top - view.getBoundingClientRect().top; return; }
    if (b.dataset.more) { all[b.dataset.more] = true; const h = b.parentElement, opened = [...h.querySelectorAll('.fr-line[aria-expanded="true"]')].map((x) => x.dataset.i); h.innerHTML = lines(b.dataset.more); opened.forEach((i) => h.querySelector('[data-i="' + i + '"]').click()); return; }
    if (b.dataset.fold) {
      const id = b.dataset.fold, inn = root.querySelector('[data-in="' + id + '"]'), open = inn.hidden;
      if (open && !inn.innerHTML) {
        list[id] = later[id] ? later[id]() : [];
        inn.innerHTML = '<h4>' + esc(title(id)) + '</h4>' + (id === 'find' ? '' : list[id].length ? '<div data-lines="' + id + '">' + lines(id) + '</div>' : '<p class="fr-none">' + esc(none[id]) + '</p>') +
          (id !== 'inside' ? '<label class="fr-find"><span>' + (id === 'find' ? 'A word or phrase' : 'Search this chapter for a word or phrase') + '</span><input type="text" class="fr-q" autocomplete="off" spellcheck="false" data-rc="off"></label><div class="fr-got" role="status"></div>' : '');
        const q = inn.querySelector('.fr-q'), got = inn.querySelector('.fr-got');
        let t = 0;
        const find = () => { const w = q.value.trim(), hits = w.length > 1 ? searchVerses(o.verses, w) : [], n = new Set(hits.map((h) => h.v.number)).size; got.innerHTML = w.length < 2 ? '' : hits.length ? '<p class="fr-none">' + n + (n === 1 ? ' verse' : ' verses') + ' in ' + esc(o.name) + '</p>' + verses(hits) : '<p class="fr-none">“' + esc(w) + '” is not in ' + esc(o.name) + '.</p>'; const l = q.parentElement.getBoundingClientRect(), r = view.getBoundingClientRect(); if (w.length > 1 && getComputedStyle(view).overflowY === 'auto') view.scrollTop += l.top - r.top - under(q); };
        if (q) { q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(find, 250); }); ['keydown', 'keyup'].forEach((k) => q.addEventListener(k, (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); clearTimeout(t); find(); } })); }
      }
      if (open) { b._at = view.scrollTop; }
      inn.hidden = !open; b.setAttribute('aria-expanded', String(open));
      if (open && id === 'find') inn.querySelector('.fr-q').focus({ preventScroll: true });
      if (open) show(inn, inn); else if (b._at != null) view.scrollTop = b._at;
      return;
    }
    if (!b.dataset.l) return;
    const next = b.nextElementSibling;
    if (next && next.matches('.fr-open')) { next.remove(); b.setAttribute('aria-expanded', 'false'); if (b._at != null) view.scrollTop = b._at; return; } // back where he was
    b._at = view.scrollTop;
    b.insertAdjacentHTML('afterend', '<div class="fr-open">' + verses(list[b.dataset.l][Number(b.dataset.i)].hits) + '</div>');
    b.setAttribute('aria-expanded', 'true');
    show(b, b.nextElementSibling);
  });
}

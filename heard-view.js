// The “Is it so?” window (v8.73.0): on the left what you heard, on the right what is written, with the verses around it and what you wrote about it.
// heard.js compares the words. From the button beside ☀ Daily, over any screen: closing it leaves everything as it was.
// It never says that a speaker is wrong, nor what a verse means. Guarded by checks/heard-browser.js.
import { copyVerse, copyNote } from './copy-button.js';
import { hearingSoon, refsOf } from './heard.js';
import { thoughts, verseFinder, topicsFor } from './find-verses.js';

let H = null, F = null, last = null, making = null;
const ready = async (d) => { if (H) return H; if (!making) making = d.allVerses().then(hearingSoon); try { H = await making; } finally { making = null; } return H; };
// built once from the whole KJV; what was asked last is there again
const list = (a, n = 5) => a.slice(0, n).map((x) => '“' + x + '”').join(', ') + (a.length > n ? ' and more' : '');
const uniq = (a) => [...new Set(a)];

/** What is said about a quotation: { title, more: [sentences] }. heard: its text; p: a piece from heard.js; textOf(key). */
export function verdict(p, heard, textOf) {
  const cut = (kind, list0) => list0.filter((m) => m[2] === kind);
  const mine = uniq(cut('not', p.heard).map((m) => heard.slice(m[0], m[1]).toLowerCase())), out = p.verses.flatMap((v) => cut('out', v.marks).map((m) => textOf(v.key).slice(m[0], m[1])));
  if (p.say === 'same') return { title: 'Word for word', more: p.whole ? [] : ['The verse says more than this. Read all of it.'] };
  if (p.say === 'newer') return { title: 'The same, in newer words', more: ['Only older words differ, such as “thee” for “you”.'].concat(p.whole ? [] : ['The verse says more than this. Read all of it.']) };
  if (p.say === 'cut') return { title: 'Something was left out', more: ['The words you heard are there. Left out: ' + list(out) + '.'] };
  return { title: 'Close, but not the same', more: mine.length && out.length ? ['You heard: ' + list(mine) + '.', 'It is written: ' + list(out) + '.'] : [mine.length ? 'Added: ' + list(mine) + '.' : 'Left out: ' + list(out) + '.'] };
}
const paint = (t, marks, esc, cls) => { let h = '', a = 0; [...marks].sort((x, y) => x[0] - y[0]).forEach(([x, y, k]) => { if (x < a) return; h += esc(t.slice(a, x)) + '<span class="' + cls[k] + '">' + esc(t.slice(x, y)) + '</span>'; a = y; }); return h + esc(t.slice(a)); };

export async function openHeard(d, start) {
  const { esc, ref } = d;
  document.querySelectorAll('.hd-overlay').forEach((o) => d.closeOverlay(o));
  const was = document.activeElement, box = was && was.matches && was.matches('textarea, input') ? { el: was, a: was.selectionStart, b: was.selectionEnd } : null;
  const ov = d.showOverlay('<div class="panel ss-panel hd-panel" role="dialog" aria-label="Is it so?"><div class="ss-head"><h2>Is it so?</h2><p class="hd-sub">What you heard, beside what is written</p><button type="button" class="close" aria-label="Close">×</button></div>' +
    '<div class="ss-body"><div class="ss-left"><form class="hd-form"><label class="bg-t" for="hd-in">What did you hear or read?</label><p class="bg-s">Type it as you remember it. Name the verse too, if you were told it.</p>' +
    '<textarea id="hd-in" class="hd-in" rows="2" data-nospell data-nodraft data-rc="off" placeholder="Money is the root of all evil"></textarea><button type="submit" class="hd-go">Look it up</button></form><div class="hd-out" aria-live="polite"></div></div>' +
    '<div class="ss-right"><div class="hd-top"></div><div class="hd-read" tabindex="0" role="region" aria-label="What is written"></div></div></div></div>');
  ov.classList.add('ss-overlay', 'hd-overlay');
  ov.dataset.study = 'no';
  // Above what is open now (the one-box writer stands high), and no higher: the guide, Daily or a word's card opened from here must come over it.
  const high = Math.max(0, ...[...document.querySelectorAll('body > .overlay')].filter((o) => o !== ov && o.getClientRects().length).map((o) => Number(getComputedStyle(o).zIndex) || 0));
  if (high > (Number(getComputedStyle(ov).zIndex) || 0)) ov.style.zIndex = String(high);
  const $ = (q) => ov.querySelector(q), inp = $('#hd-in'), out = $('.hd-out'), top = $('.hd-top'), read = $('.hd-read');
  const gone = () => { last = st && Object.assign({}, st, { text: inp.value }); d.closeOverlay(ov); };
  const close = () => { gone(); if (box && box.el.isConnected) { try { box.el.focus({ preventScroll: true }); box.el.setSelectionRange(box.a, box.b); } catch (_) {} } };
  ov._ssClose = gone;
  ov.addEventListener('click', (e) => { if (e.target === ov) e.stopImmediatePropagation(); }, true);
  $('.close').onclick = close;
  ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  let st = null, turn = 0; // st: { text, res, at (piece), pick: a verse key or '' }
  const textOf = (k) => (H ? H.text(k) : '');
  const go = (label, keys, on, extra) => '<button type="button" class="hd-pick' + (on ? ' is-on' : '') + '" data-k="' + esc(keys) + '"' + (on ? ' aria-current="true"' : '') + '><b>' + esc(label) + '</b>' + (extra || '') + '</button>';

  // ---- the right side: what is written ----
  const wroteHtml = (w, whole) => (w.length ? '<section class="hd-wrote"><div class="hd-wh"><h3>What you wrote</h3><button type="button" class="hd-study">Read or change it ›</button></div>' + w.map((x) => '<div class="hd-item cp-in" data-stop="' + esc(x.stop || '') + '">' + copyNote(esc(x.name)) + '<b>' + esc(x.name) + '</b><p class="cp-t">' + esc(x.text) + '</p></div>').join('') + '</section>' : whole ? '<p class="hd-none">You have not written about this chapter yet.</p>' : '');
  const restHtml = '<details class="hd-more"><summary>Where else scripture speaks of it</summary><div class="hd-else"></div></details>';
  // The verse itself keeps only the marks of the comparison (hl-skip): his highlights over them hid what was left out. Around it they stay.
  /** v: { keys, marks: Map(key → marks) } one verse or a few together. */
  const show = async (v, back) => {
    const n = ++turn, keys = v.keys, k0 = keys[0], ch = k0.slice(0, k0.lastIndexOf('.')), one = keys.length === 1, label = d.label(keys);
    const a = H.around(k0, one ? 2 : 1), z = H.around(keys[keys.length - 1], 2), near = (k) => '<p class="vn-verse hd-near" data-vkey="' + esc(k) + '">' + copyVerse(esc(k.split('.')[2])) + '<sup>' + esc(k.split('.')[2]) + '</sup> ' + esc(textOf(k)) + '</p>';
    top.innerHTML = '<h3>' + esc(label) + '</h3><span class="hd-btns">' + (back ? '<button type="button" class="hd-back">‹ ' + esc(back.label) + '</button>' : '') + d.listen(keys) + '<button type="button" class="hd-open">Chapter ›</button></span>';
    const wrote = await d.wrote(k0);
    if (n !== turn || !ov.isConnected) return;
    read.innerHTML = a.before.map(near).join('') + '<div class="hd-it">' + keys.map((k) => '<p class="vn-verse" data-vkey="' + esc(k) + '">' + copyVerse(esc(k.split('.')[2])) + '<sup>' + esc(k.split('.')[2]) + '</sup> <span class="hl-skip">' + paint(textOf(k), (v.marks && v.marks.get(k)) || [], esc, { hit: 'hd-hit', new: 'hd-hit', out: 'hd-out-w' }) + '</span></p>').join('') + '</div>' + z.after.map(near).join('') + wroteHtml(wrote) + restHtml;
    const it = read.querySelector('.hd-it'), over = it.offsetTop + it.offsetHeight - read.clientHeight; // the verse itself is in sight, with what comes before it when there is room
    read.scrollTop = over > 0 ? Math.min(it.offsetTop - 4, over + 8) : 0;
    top.querySelector('.hd-open').onclick = () => { gone(); d.open(k0); };
    const bk = top.querySelector('.hd-back'); if (bk) bk.onclick = () => show(back.v, back.back);
    wireWrote(k0);
    const more = read.querySelector('.hd-more');
    // What stands below is named above, in sight: he does not have to find it by scrolling.
    const jump = (cls, label, el, on) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.onclick = () => { if (on) on(); read.scrollTop = el.offsetTop - 4; }; top.querySelector('.hd-btns').prepend(b); };
    jump('hd-j-else', 'Elsewhere ↓', more, () => { more.open = true; });
    if (wrote.length) jump('hd-j-wrote', 'Your notes ↓', read.querySelector('.hd-wrote'));
    more.addEventListener('toggle', async () => {
      const el = more.querySelector('.hd-else');
      if (!more.open || el.innerHTML) return;
      el.textContent = 'Looking…';
      const ties = uniq((await Promise.all(keys.slice(0, 6).map((k) => d.tiedTo(k)))).flat()).filter((k) => !keys.includes(k) && textOf(k)).slice(0, 12);
      el.innerHTML = ties.length ? '<p class="hd-note">Verses the cross-references give for it. Read each one: they are tied to it by subject or by words.</p>' + ties.map((k, i) => (i === 5 ? '<details class="hd-more2"><summary>' + (ties.length - 5) + ' more</summary>' : '') + go(ref(k), k, false, '<span data-vkey="' + esc(k) + '">' + esc(textOf(k)) + '</span>')).join('') + (ties.length > 5 ? '</details>' : '') : '<p class="hd-note">There are no cross-references for it.</p>';
      el.querySelectorAll('.hd-pick').forEach((b) => { b.onclick = () => show({ keys: [b.dataset.k] }, { label, v, back }); });
    });
  };
  const wireWrote = (key) => {
    const b = read.querySelector('.hd-study');
    if (b) b.onclick = () => { gone(); d.study(key); };
    read.querySelectorAll('.hd-item').forEach((x) => { x.onclick = () => { if (String(window.getSelection() || '').trim()) return; gone(); d.study(key, x.dataset.stop); }; });
  };
  /** A chapter: what you found in it, then its verses. */
  const showChapter = async (book, c, vs) => {
    const n = ++turn, wrote = await d.wroteChapter(book, c);
    if (n !== turn || !ov.isConnected) return;
    top.innerHTML = '<h3>' + esc(d.bookName(book) + ' ' + c) + '</h3><span class="hd-btns">' + (vs.length ? d.listen(vs) : '') + '<button type="button" class="hd-open">Open the chapter ›</button></span>';
    read.innerHTML = wroteHtml(wrote, true) + '<h3 class="hd-h">The chapter</h3>' + vs.map((k) => '<p class="vn-verse" data-vkey="' + esc(k) + '">' + copyVerse(esc(k.split('.')[2])) + '<sup>' + esc(k.split('.')[2]) + '</sup> ' + esc(textOf(k)) + '</p>').join('');
    read.scrollTop = 0;
    top.querySelector('.hd-open').onclick = () => { gone(); d.open(vs[0]); };
    wireWrote(vs[0]);
  };
  const showBook = async (book) => {
    const n = ++turn, rows = await d.wroteBook(book);
    if (n !== turn || !ov.isConnected) return;
    top.innerHTML = '<h3>' + esc(d.bookName(book)) + '</h3>';
    read.innerHTML = rows.length ? '<p class="hd-note">What you found in each chapter you studied. Tap one to read it.</p>' + rows.map((r) => '<button type="button" class="hd-pick" data-c="' + r.chapter + '"><b>' + esc(d.bookName(book) + ' ' + r.chapter) + '</b><span>' + esc(r.text) + '</span></button>').join('') : '<p class="hd-none">You have not studied a chapter of this book yet. Name a chapter to read it here, like ' + esc(d.bookName(book)) + ' 1.</p>';
    read.scrollTop = 0;
    read.querySelectorAll('.hd-pick').forEach((b) => { b.onclick = () => showChapter(book, Number(b.dataset.c), H.chapter(book + '.' + b.dataset.c)); });
  };
  const none = () => { top.innerHTML = ''; read.innerHTML = '<p class="hd-note">No verse stands beside these words.</p>'; };
  const empty = () => {
    const k = 'act.17.11';
    top.innerHTML = '<h3>' + esc(ref(k)) + '</h3>';
    read.innerHTML = '<p class="vn-verse" data-vkey="' + k + '">' + esc(textOf(k)) + '</p><p class="hd-note">The verse will stand here, with the verses around it and what you wrote about it. You can also name a verse, a chapter or a book, or ask about a subject.</p>';
  };

  // ---- the left side: what you heard ----
  const NOTE = '<p class="hd-note">This compares words with the KJV. Another translation may word it another way.</p>';
  const drawPiece = (i, pick) => {
    const { res, text } = st, p = res.pieces[i];
    st.at = i; st.pick = pick || p.verses[0].key;
    const v = verdict(p, text, textOf), many = res.pieces.length > 1, marks = res.pieces.flatMap((x) => x.heard), others = p.others.slice(0, 8), raw = text.slice(res.from, res.to), from = res.from + raw.length - raw.trimStart().length, said = raw.trim();
    out.innerHTML = '<h3 class="hd-say is-' + (many ? 'many' : p.say) + '">' + (many ? 'Words from ' + res.pieces.length + ' places, put together' : esc(v.title)) + '</h3>' +
      (st.wrongRef ? '<p class="hd-ref">You named ' + esc(st.wrongRef) + '. These words are in ' + esc(d.label(p.verses.map((x) => x.key))) + '.</p>' : '') +
      (marks.length ? '<p class="hd-heard">“' + paint(said, marks.map((m) => [m[0] - from, m[1] - from, m[2]]), esc, { not: 'hd-not', new: 'hd-new' }) + '”</p>' : '') +
      (many ? '<div class="hd-parts">' + res.pieces.map((x, j) => '<button type="button" class="hd-part' + (j === i ? ' is-on' : '') + '" data-i="' + j + '"' + (j === i ? ' aria-current="true"' : '') + '><b>' + (j + 1) + '. ' + esc(d.label(x.verses.map((y) => y.key))) + '</b><span>' + esc(verdict(x, text, textOf).title) + '</span></button>').join('') + '</div>' : '') +
      v.more.map((m) => '<p class="hd-m">' + esc(m) + '</p>').join('') +
      (others.length ? '<p class="hd-m">The same words are also in:</p><div class="hd-same">' + [p.verses[0].key].concat(others).map((k) => go(ref(k), k, k === st.pick)).join('') + (p.others.length > 8 ? '<span class="hd-note">and ' + (p.others.length - 8) + ' more</span>' : '') + '</div>' : '') +
      (p.say === 'close' || st.wrongRef ? NOTE : '');
    out.querySelectorAll('.hd-part').forEach((b) => { b.onclick = () => drawPiece(Number(b.dataset.i)); });
    out.querySelectorAll('.hd-pick').forEach((b) => { b.onclick = () => drawPiece(i, b.dataset.k); });
    if (st.pick === p.verses[0].key) show({ keys: p.verses.map((x) => x.key), marks: new Map(p.verses.map((x) => [x.key, x.marks])) });
    else { const r = H.check(text.slice(p.from, p.to), { claimed: [st.pick] }).pieces.find((x) => x.verses[0].key === st.pick); show({ keys: r ? r.verses.map((x) => x.key) : [st.pick], marks: r && new Map(r.verses.map((x) => [x.key, x.marks])) }); }
  };
  /** Verses to choose from: those with some of the words, and those under the subject. Few. */
  const choices = async (text, within) => {
    if (!F) F = verseFinder(await d.allVerses());
    const inside = within && new Set(within), rows = [], put = (k, why) => { if (rows.length < 6 && textOf(k) && !rows.some((r) => r.k === k) && (!inside || inside.has(k))) rows.push({ k, why }); };
    (st.res.nearest || []).forEach((k) => put(k, 'Has some of these words'));
    // A subject is a few words; a sentence with "one day" in it is not about the subject Day.
    if (!inside && text.trim().split(/\s+/).length <= 5) for (const t of topicsFor(text, await d.topics(), 1)) { const near = new Map(thoughts(text).flatMap((p) => F.find(p, { limit: 400 })).map((x) => [x.key, x.score])); d.runs(t.refs).map((r) => ({ k: r.keys.slice().sort((a, b) => (near.get(b) || 0) - (near.get(a) || 0))[0], s: Math.max(0, ...r.keys.map((k) => near.get(k) || 0)) })).sort((a, b) => b.s - a.s).slice(0, 3).forEach((x) => put(x.k, 'Under the subject ' + t.name)); }
    thoughts(text).slice(0, 4).forEach((p) => F.find(p, { limit: inside ? 400 : 4 }).forEach((x) => put(x.key, 'Has some of these words')));
    return rows;
  };
  const drawList = (title, more, rows, first) => {
    const draw = (on) => {
      out.innerHTML = '<h3 class="hd-say is-close">' + esc(title) + '</h3>' + more.map((m) => '<p class="hd-m">' + esc(m) + '</p>').join('') + (rows.length ? '<div class="hd-list">' + rows.map((r) => go(ref(r.k), r.k, r.k === on, '<span>' + esc(r.why) + '</span>')).join('') + '</div>' : '') + NOTE;
      out.querySelectorAll('.hd-pick').forEach((b) => { b.onclick = () => { draw(b.dataset.k); show({ keys: [b.dataset.k] }); }; });
    };
    draw(first || '');
  };
  const run = async () => {
    const text = inp.value, my = ++turn;
    if (!text.trim()) { out.innerHTML = ''; st = null; empty(); inp.focus(); return; }
    ov.classList.add('hd-asked');
    out.innerHTML = '<p class="hd-m">Looking through the KJV…</p>'; inp.scrollTop = 0;
    await new Promise((r) => setTimeout(r, 30)); // let that show
    try {
      await ready(d);
      if (my !== turn || !ov.isConnected) return;
      let { refs, rest } = refsOf(text, d.bookNames);
      if (!refs.length && d.isRefs(text)) { refs = [text.trim()]; rest = ''; } // "jn 3:16", "Ezra"
      const named = refs.flatMap((r) => d.ranges(r)), claimed = uniq(named.flatMap((r) => r.keys)), words = /[a-z]{2}/i.test(rest.replace(/\b(?:says?|said|in|the|book|of|chapter|verses?|and|that|what|does|about|say|is|it)\b/gi, ''));
      if (my !== turn || !ov.isConnected) return;
      st = { text, res: { pieces: [], nearest: [] }, at: 0, pick: '' };
      const lab = named.map((r) => r.label).join('; ');
      if (refs.length && !claimed.length) { drawList(refs.join('; ') + ' is not in the KJV', ['No verse has that number. Look at the number again, or type the words.'], []); none(); return; }
      if (claimed.length && !words) { // only the place
        const r = named[0];
        out.innerHTML = '<h3 class="hd-say">' + esc(lab) + '</h3><p class="hd-m">' + (r.kind === 'verse' ? 'Here it is, with the verses around it.' : r.kind === 'chapter' ? 'Here is the chapter, with what you wrote about it.' : 'Here is the book, by the chapters you studied.') + '</p><p class="hd-m">To check what was said about it, type the words too.</p>' +
          (named.length > 1 ? '<div class="hd-list">' + named.map((x, i) => go(x.label, String(i), !i)).join('') + '</div>' : '');
        const open = (x) => (x.kind === 'verse' ? show({ keys: x.keys }) : x.kind === 'chapter' ? showChapter(x.book, x.c, x.keys) : showBook(x.book));
        out.querySelectorAll('.hd-pick').forEach((b) => { b.onclick = () => { out.querySelectorAll('.hd-pick').forEach((y) => { y.classList.toggle('is-on', y === b); y.removeAttribute('aria-current'); }); b.setAttribute('aria-current', 'true'); open(named[Number(b.dataset.k)]); }; });
        await open(r);
        return;
      }
      const res = st.res = H.check(rest, { claimed });
      if (res.pieces.length) { st.text = rest.length === text.length ? rest : text; st.wrongRef = claimed.length && !res.pieces.some((p) => p.named) ? lab : ''; drawPiece(0); return; }
      const nothing = 'These words are not in the KJV';
      if (res.saying) {
        const rows = res.saying.keys.map((k) => ({ k, why: 'Read it beside what you heard' }));
        drawList(nothing, [res.saying.note], rows, rows.length ? rows[0].k : '');
        if (rows.length) await show({ keys: [rows[0].k] }); else none();
        return;
      }
      if (claimed.length && named[0].kind === 'verse') { // the verse was named, and does not say it in these words
        drawList('Not in these words', ['The verse you named is on the right. Read it beside what you heard.'], named.map((r) => ({ k: r.keys[0], why: 'The verse you named' })), named[0].keys[0]);
        await show({ keys: named[0].keys });
        return;
      }
      const rows = await choices(rest, claimed.length ? claimed : null);
      if (my !== turn || !ov.isConnected) return;
      drawList(claimed.length ? 'These words are not in ' + lab : nothing, [rows.length ? 'These verses come nearest in words or subject. Read one before you decide: a verse can say the same thing in other words.' : 'No verse came near them. Try the few words you remember best.'], rows, rows.length ? rows[0].k : '');
      if (rows.length) await show({ keys: [rows[0].k] }); else if (claimed.length && named[0].kind === 'chapter') await showChapter(named[0].book, named[0].c, claimed); else none();
    } catch (err) { console.error('Is it so:', err); if (ov.isConnected) out.innerHTML = '<p class="hd-m">The Bible text could not be read. Close this and try again.</p>'; }
  };
  $('.hd-form').onsubmit = (e) => { e.preventDefault(); run(); };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
  if (start != null) inp.value = start; else if (last) inp.value = last.text;
  if (inp.value.trim()) { inp.select(); inp.focus({ preventScroll: true }); await run(); }
  else { inp.focus({ preventScroll: true }); out.innerHTML = ''; ready(d).then(() => { if (!st && ov.isConnected && !read.innerHTML) empty(); }).catch((err) => console.error('Is it so:', err)); }
  return ov;
}

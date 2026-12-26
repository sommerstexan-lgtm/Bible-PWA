// ☀ Daily listening (v8.53.0): the chapters, verses and ranges you like to hear each day, kept in one list and read to you in one tap,
// with the words on the screen. Opened by ☀ Daily in the clock row, from Tools under a verse, and from the sidebar.
// The words are shown in this window, so the place you are studying never moves. Guarded by checks/daily-browser.js.
const KEY = 'kjv-daily-listen'; // in the small store that every backup takes along

/** [{ book, c1, v1, c2, v2, on }] in the order they are read; v2 999: to the end; c2 999: the whole book. */
export function load() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(l) ? l.filter((r) => r && r.book && r.c1 > 0 && r.v1 > 0 && r.c2 >= r.c1 && r.v2 > 0) : [];
  } catch (_) { return []; }
}
/** false: it could not be kept (the device's store is full or closed). */
export function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (_) { return false; } }
export const same = (a, b) => ['book', 'c1', 'v1', 'c2', 'v2'].every((k) => a[k] === b[k]);
export function add(list, ranges) { // { list, added: [ranges that were not there yet] }
  const added = ranges.filter((r, i) => !list.some((x) => same(x, r)) && ranges.findIndex((x) => same(x, r)) === i);
  return { list: list.concat(added.map((r) => ({ book: r.book, c1: r.c1, v1: r.v1, c2: r.c2, v2: r.v2, on: true }))), added };
}
export function move(list, i, by) {
  const j = i + by, l = list.slice();
  if (j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]];
  return l;
}
/** "about 4 min": the words at an ordinary reading speed. */
export function about(words, rate) { const m = words / (150 * (rate || 1)); return m < 1 ? 'less than a minute' : 'about ' + Math.round(m) + ' min'; }

/** d: what app.js gives (esc, windows, narrator, verses). at: { book, chapter, verse } to offer first in the add box. */
export function openDaily(d, at) {
  const { esc, narr } = d;
  document.querySelectorAll('.daily-overlay').forEach((o) => d.closeOverlay(o));
  let list = load(), gone = null, said = '';
  const ov = d.showOverlay('<div class="panel search-panel daily-panel"><div class="search-header"><div class="search-header-top"><h2 class="search-title">☀ Daily listening</h2>' +
    '<button type="button" class="close search-close" aria-label="Close">×</button></div><div class="daily-top"></div></div><div class="search-body daily-body"></div></div>');
  ov.classList.add('daily-overlay');
  const $ = (q) => ov.querySelector(q), body = $('.daily-body'), top = $('.daily-top');
  let view = '', playing = null; // playing: { rows } whose words are shown
  const nameOf = (r) => (r.c2 === 999 && r.c1 === 1 ? d.bookName(r.book) : d.formatRange(r));
  const piecesOf = (rows) => rows.map((r) => d.pieces([r]));
  const wordsOf = (rows) => piecesOf(rows).reduce((n, p) => n + p.pieces.reduce((m, x) => m + d.verses(x).reduce((k, v) => k + v.text.split(/\s+/).length, 0), 0), 0);
  const keep = () => { if (!save(list)) said = '⚠ This device could not keep the change: its storage is full.'; };
  const mine = () => { const q = d.request(); return q && q.daily && narr.state !== 'idle' ? q : null; };
  const stop = narr.onChange(() => { if (!ov.isConnected) { stop(); return; } follow(); });
  const close = () => { stop(); d.closeOverlay(ov); };
  $('.search-close').onclick = close;
  ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  const play = (rows, from) => {
    const ps = piecesOf(rows), pieces = [].concat(...ps.map((p) => p.pieces)), missing = [...new Set([].concat(...ps.map((p) => p.missing)))];
    if (!pieces.length) { said = missing.length ? 'Not on this device yet: ' + missing.join(', ') + '. Load it from Books.' : 'Tick what you want to hear.'; showList(); return; }
    if (from == null || shown !== d.order()) showText(rows, d.order());
    started(d.play({ kind: 'pieces', pieces, missing, title: '☀ Daily · ' + (rows.length === 1 ? nameOf(rows[0]) : rows.length + ' readings'), daily: rows.map((r) => Object.assign({}, r)) }, shown === d.order() ? from : 0));
  };

  // Order: Structure or Text, the narrator's own setting (one for the whole app), offered when a whole chapter here has an outline.
  let shown = '', waiting = 0;
  const started = (p) => { waiting++; Promise.resolve(p).catch(() => {}).then(() => { waiting--; if (ov.isConnected) follow(); }); };
  const offerOrder = async (rows) => {
    const b = document.createElement('button'), at = view;
    b.type = 'button'; b.className = 'daily-order'; b.hidden = true;
    b.title = 'Structure: section by section, A then A′, the center last. Text: straight through.';
    top.appendChild(b);
    const say = () => { b.textContent = 'Order: ' + ((view === 'text' ? shown : d.order()) === 'structure' ? 'Structure' : 'Text'); };
    say();
    b.onclick = () => {
      if (mine()) started(d.flip()); else d.setOrder(d.order() === 'structure' ? 'text' : 'structure');
      if (at === 'text' && !mine()) showText(playing, d.order()); else say();
    };
    for (const p of [].concat(...piecesOf(rows).map((x) => x.pieces))) if (await d.hasOutline(p)) { b.hidden = false; return; }
  };

  // ----- the list -----
  const showList = () => {
    view = 'list';
    const on = list.filter((r) => r.on), q = mine();
    top.innerHTML = (list.length ? '<button type="button" class="daily-go"' + (on.length ? '' : ' disabled') + '>▶ ' + (!on.length ? 'Tick what you want to hear' : list.length === 1 ? 'Listen' : on.length === list.length ? 'Listen to all ' + list.length : 'Listen to ' + on.length + ' of ' + list.length) +
      (on.length ? ' <small>' + about(wordsOf(on), d.rate()) + '</small>' : '') + '</button>' : '') + (q ? '<button type="button" class="daily-back">📖 Back to the words</button>' : '');
    body.innerHTML = '<p class="daily-said" role="status">' + esc(said) + (gone ? ' <button type="button" class="daily-undo">↶ Undo</button>' : '') + '</p>' +
      (list.length ? '<ol class="daily-list">' + list.map((r, i) => '<li data-i="' + i + '"><label><input type="checkbox"' + (r.on ? ' checked' : '') + '><span>' + esc(nameOf(r)) + '</span></label>' +
        '<span class="daily-b"><button type="button" data-d="one" aria-label="Listen to ' + esc(nameOf(r)) + '" title="Listen to only this">▶</button>' +
        '<button type="button" data-d="up" aria-label="Move ' + esc(nameOf(r)) + ' up" title="Read it sooner"' + (i ? '' : ' disabled') + '>↑</button>' +
        '<button type="button" data-d="down" aria-label="Move ' + esc(nameOf(r)) + ' down" title="Read it later"' + (i < list.length - 1 ? '' : ' disabled') + '>↓</button>' +
        '<button type="button" data-d="out" aria-label="Take ' + esc(nameOf(r)) + ' off the list" title="Take it off the list">✕</button></span></li>').join('') + '</ol>'
        : '<p class="daily-none">Nothing here yet. Add the chapters and verses you like to hear each day. They stay here, ready for one tap.</p>') +
      '<div class="daily-add"><label for="daily-in">Add a chapter, a verse or some verses</label>' +
      '<div class="daily-row"><input type="text" id="daily-in" class="search-box" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-nospell placeholder="Ps 91, or John 3:16-21"><button type="button" class="daily-put" disabled>＋ Add</button></div>' +
      '<div class="daily-pick" hidden>Verses <select class="daily-f" aria-label="From verse"></select> to <select class="daily-t" aria-label="To verse"></select></div><p class="daily-see" aria-live="polite"></p></div>';
    if (on.length) offerOrder(on);
    said = ''; const undo = gone; gone = null;
    const inp = $('#daily-in'), put = $('.daily-put'), see = $('.daily-see'), pick = $('.daily-pick'), f = $('.daily-f'), t = $('.daily-t');
    let found = [];
    const look = (keepPick) => {
      const rs = d.parseRefs(inp.value), ps = piecesOf(rs), missing = [...new Set([].concat(...ps.map((p) => p.missing)))];
      found = rs.filter((r, i) => ps[i].pieces.length);
      const one = rs.length === 1 && found.length === 1 && rs[0].c1 === rs[0].c2 ? rs[0] : null;
      if (!one) pick.hidden = true;
      else if (!keepPick) {
        const vs = d.verses(d.pieces([Object.assign({}, one, { v1: 1, v2: 999 })]).pieces[0]).map((v) => Number(v.number)), last = vs[vs.length - 1];
        f.innerHTML = t.innerHTML = vs.map((n) => '<option>' + n + '</option>').join(''); f.value = one.v1; t.value = Math.min(one.v2, last); t.dataset.last = last; pick.hidden = false;
      }
      const old = found.filter((r) => list.some((x) => same(x, r)));
      put.disabled = !found.length || old.length === found.length;
      see.textContent = !inp.value.trim() ? '' : missing.length ? missing.join(', ') + ' is not on this device yet. Load it from Books.' : !rs.length ? 'Not a chapter or verse yet. Type it like: Ps 91' :
        found.length < rs.length ? 'There is no ' + rs.filter((r) => !found.includes(r)).map(nameOf).join(' or ') + '.' : old.length === found.length ? found.map(nameOf).join('; ') + ' is already in your list.' : 'Adds: ' + found.map(nameOf).join('; ');
    };
    inp.oninput = () => look();
    f.onchange = t.onchange = (e) => {
      if (Number(f.value) > Number(t.value)) { if (e.target === f) t.value = f.value; else f.value = t.value; }
      const r = d.parseRefs(inp.value)[0], a = Number(f.value), b = Number(t.value);
      inp.value = d.bookName(r.book) + ' ' + r.c1 + (a === 1 && b === Number(t.dataset.last) ? '' : ':' + a + (b > a ? '-' + b : '')); look(true);
    };
    const go = () => { look(true); if (put.disabled) return; const r = add(list, found); list = r.list; keep(); said = said || 'Added: ' + r.added.map(nameOf).join('; ') + '.'; at = null; showList(); $('.daily-list li:last-child').scrollIntoView({ block: 'nearest' }); };
    put.onclick = go; inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    const w = at || (list.length ? null : d.here());
    if (w && w.book) { inp.value = d.bookName(w.book) + ' ' + w.chapter + (w.verse ? ':' + w.verse : ''); look(); }
    if ($('.daily-go')) $('.daily-go').onclick = () => play(list.filter((r) => r.on));
    if ($('.daily-back')) $('.daily-back').onclick = () => { const r = mine(); if (r) showText(r.daily); else showList(); };
    if ($('.daily-undo')) $('.daily-undo').onclick = () => { list = undo; keep(); said = said || 'Put back.'; showList(); };
    body.querySelectorAll('.daily-list input').forEach((c) => { c.onchange = () => { list[c.closest('li').dataset.i].on = c.checked; keep(); showList(); const n = body.querySelectorAll('.daily-list input')[list.length ? c.closest('li').dataset.i : 0]; if (n) n.focus(); }; });
    body.querySelectorAll('.daily-list [data-d]').forEach((b) => { b.onclick = () => {
      const i = Number(b.closest('li').dataset.i), k = b.dataset.d;
      if (k === 'one') { play([list[i]]); return; }
      if (k === 'out') { gone = list; said = nameOf(list[i]) + ' is off the list.'; list = list.filter((x, j) => j !== i); } else list = move(list, i, k === 'up' ? -1 : 1);
      keep(); showList();
      const n = k === 'out' ? null : $('.daily-list li[data-i="' + (i + (k === 'up' ? -1 : 1)) + '"] [data-d="' + k + '"]:not(:disabled)'); if (n) n.focus();
    }; });
  };

  // ----- the words, following the voice -----
  let drawing = 0;
  const showText = async (rows, order) => {
    const tok = ++drawing, q = mine();
    view = 'text'; playing = rows; shown = order || (q && q.orderRead) || d.order();
    top.innerHTML = '<button type="button" class="daily-go daily-pp"></button><button type="button" class="daily-edit">☰ My list</button>';
    $('.daily-pp').onclick = () => { if (mine()) narr.toggle(); else play(playing); };
    $('.daily-edit').onclick = showList;
    offerOrder(rows);
    let u = 0, h = '';
    for (const r of rows) {
      const ps = d.pieces([r]).pieces;
      for (const p of ps) {
        const l = await d.layout(p, u, shown), words = new Map(d.verses(p).map((v) => [Number(v.number), v.text]));
        u = l.unit; let sect = '';
        h += '<h3>' + esc(ps.length > 1 ? d.bookName(p.bookId) + ' ' + p.c : nameOf(r)) + (l.saved ? ' <small>in your saved order</small>' : '') + '</h3>';
        l.items.forEach((x) => {
          if (x.sect && x.sect !== sect) h += '<h4>' + esc(x.sect.charAt(0).toUpperCase() + x.sect.slice(1)) + '</h4>';
          sect = x.sect || '';
          h += '<p class="daily-v" data-u="' + x.u + '" data-vkey="' + esc(x.key) + '"><sup>' + x.n + (x.half || '') + '</sup> ' + esc(words.get(x.n) || '') + '</p>';
        });
      }
    }
    if (tok !== drawing || view !== 'text' || !ov.isConnected) return; // the list, or another order, was asked for meanwhile
    body.innerHTML = '<div class="daily-text">' + h + '<p class="daily-tip">Tap a verse to read from there.</p></div>';
    body.scrollTop = 0; last = -1; drawn = tok;
    follow();
  };
  let last = -1, drawn = 0;
  body.addEventListener('click', (e) => {
    const v = e.target.closest('.daily-v');
    if (!v || String(window.getSelection() || '').trim()) return; // words being selected are left alone
    if (mine()) { narr.goUnit(Number(v.dataset.u)); if (narr.state !== 'playing') narr.toggle(); } else play(playing, Number(v.dataset.u));
  });
  function follow() {
    const q = mine();
    if (view === 'list') { if (!!q !== !!$('.daily-back') && !(document.activeElement && document.activeElement.id === 'daily-in')) showList(); return; }
    const st = q ? narr.state : 'idle', pp = $('.daily-pp');
    if (pp) pp.textContent = st === 'playing' ? '❚❚ Pause' : st === 'paused' ? '▶ Go on' : st === 'done' ? '▶ Hear it again' : '▶ Listen';
    if (q && !waiting && q.orderRead && q.orderRead !== shown) { showText(playing, q.orderRead); return; } // changed on the bar below
    if (waiting || drawn !== drawing) return; // its words are not on the screen yet
    const seg = q && st !== 'done' ? narr.current() : null, u = seg ? seg.unit : -1;
    if (u === last) return;
    last = u;
    body.querySelectorAll('.daily-now').forEach((x) => x.classList.remove('daily-now'));
    const el = u < 0 ? null : body.querySelector('.daily-v[data-u="' + u + '"]');
    if (!el) return;
    el.classList.add('daily-now');
    const r = el.getBoundingClientRect(), b = body.getBoundingClientRect();
    if (r.top < b.top + 60 || r.bottom > b.top + b.height * 0.7) { const by = r.top - b.top - Math.min(b.height * 0.25, 160); body.scrollTo({ top: body.scrollTop + by, behavior: Math.abs(by) > b.height * 1.2 ? 'instant' : 'smooth' }); } // a long way: at once
  }

  const q = mine();
  if (q && !at) showText(q.daily); else showList();
  if (at) { const i = $('#daily-in'); i.scrollIntoView({ block: 'center' }); i.focus(); }
  return ov;
}

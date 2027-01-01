// The chapter's verses beside the teaching point (v8.81.0). He wanted verses for his points and "there is nothing available in the left column to help me do this": they
// could be read there, not put in. So: every verse of this chapter with Quote it and Reference only, and first those with his words, or words like them.
// This chapter only (his choice); the rest of the Bible is 🔎 Find verses, one tap away. It compares words: it never says that a verse proves a point.
// The first half has no page in it (checks/chapter-verses.mjs); teaching-view.js has the tabs, openTeachingBoxes in app.js the box.
import { copyVerse } from './copy-button.js';
import { words, small, alikeOf } from './find-verses.js';
const has = (t) => !!String(t || '').trim(), plain = (t) => String(t || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const QUOTED = /"[^"]*"|“[^”]*”/g;

/** The verse numbers a box has already: named (4:14, 4:19-20), or four words or more of it in quotation marks. */
export function inBox(writing, chapter, rows) {
  const t = String(writing || ''), got = new Set();
  for (const m of t.matchAll(/(\d+):(\d+)(?:\s*[-–]\s*(\d+))?/g)) if (Number(m[1]) === Number(chapter)) for (let v = Number(m[2]); v <= Math.min(Number(m[3] || m[2]), Number(m[2]) + 200); v++) got.add(v);
  (t.match(QUOTED) || []).map(plain).filter((q) => q.split(' ').length > 3).forEach((q) => rows.forEach((r) => { if ((' ' + plain(r.text) + ' ').includes(' ' + q + ' ')) got.add(r.v); }));
  return got;
}
/** The verses with his words or words like them, the most first. What he quotes is not his own words. rows: [{ v, text }] → [{ row, spans }] */
export function withWords(writing, rows, skip = new Set()) {
  const mine = new Set(words(String(writing || '').replace(QUOTED, ' ').replace(/\([^()]*\d+:\d+[^()]*\)/g, ' ')).filter((w) => !small(w.raw) && w.r.length > 1).map((w) => w.r));
  if (!mine.size) return [];
  // each of his words, and the ones like it, is counted once in a verse; one that stands all over the chapter counts little
  const groups = [...mine].map((r) => new Set([r, ...(alikeOf.get(r) || [])])), read = rows.map((r) => words(r.text));
  const worth = groups.map((g) => { const n = read.filter((ws) => ws.some((w) => g.has(w.r))).length; return n ? Math.log(1 + rows.length / n) : 0; });
  return rows.map((row, i) => {
    const seen = new Set(), spans = [];
    let score = 0;
    groups.forEach((g, gi) => { const at = read[i].filter((w) => g.has(w.r)); if (!at.length) return; const k = at.map((w) => w.r).sort().join(); if (!seen.has(k)) { seen.add(k); score += worth[gi]; } at.forEach((w) => { if (!spans.some((s) => s[0] === w.a)) spans.push([w.a, w.b]); }); });
    return { row, score, spans: spans.sort((a, b) => a[0] - b[0]) };
  }).filter((x) => x.score > 0.9 && !skip.has(x.row.v)).sort((a, b) => b.score - a.score || a.row.v - b.row.v);
}
/** What he selected in a verse, as the verse has it, whole words only; '' when it is not in it. */
export function chosen(text, sel) {
  const s = String(sel || '').replace(/\s+/g, ' ').replace(/^\s*…?\s*\d+[ab]?\s+/, '').trim(), i = s ? text.indexOf(s) : -1;
  if (i < 0) return '';
  let a = i, b = i + s.length;
  while (a > 0 && /[A-Za-z’']/.test(text[a - 1])) a--;
  while (b < text.length && /[A-Za-z’']/.test(text[b])) b++;
  return text.slice(a, b);
}
/** A quotation, with its verse, where the cursor is: "…" (Nehemiah 4:14). → { value, at } */
export function quoteAt(value, at, text, ref) {
  const before = value.slice(0, at), after = value.slice(at), [q, z] = /“/.test(value) ? ['“', '”'] : ['"', '"'];
  const alone = !after.trim() || /^\s*(?:\n|["“A-Z])/.test(after); // the end of a sentence: with its full stop
  const put = (before && !/[\s(]$/.test(before) ? ' ' : '') + q + text.trim().replace(/[\s,;:.]+$/, '') + z + ' (' + ref + ')' + (alone ? '.' : '');
  return { value: before + put + (after && !/^[\s.,;:!?)]/.test(after) ? ' ' : '') + after, at: (before + put).length };
}

/** root: the left column's list; o: { rows: [{ key, v, n: '11a', text, ref, at: 'B, Nehemiah 4:7-9' }], chapter, box() → the box he is in, put(ta, value, at), find(ta), putAt, esc } → { look }: his words changed. */
export function mountVerses(root, o) {
  const { esc, rows } = o, FIRST = 4;
  let shown = '', all = false, pick = null, t = 0;
  const mark = (x, spans) => { let h = '', a = 0; (spans || []).forEach(([s, e]) => { h += esc(x.slice(a, s)) + '<b class="kw-hit hl-skip">' + esc(x.slice(s, e)) + '</b>'; a = e; }); return h + esc(x.slice(a)); };
  const item = (r, spans) => '<div class="cq-v" data-i="' + rows.indexOf(r) + '"><p class="vn-verse ss-v" data-vkey="' + esc(r.key) + '">' + copyVerse(esc(r.n)) + '<sup>' + esc(r.n) + '</sup> ' + mark(r.text, spans) + '</p><div class="cq-b"><button type="button" class="cq-q">Quote it</button><button type="button" class="cq-r">Reference only</button><span class="cq-in"></span></div></div>';
  let head = '';
  root.innerHTML = '<div class="cq-top"></div><h4>All of the chapter</h4><p class="cq-hint">Select words in a verse to quote only those.</p>' + rows.map((r) => { const h = r.at !== head ? '<h5>' + esc(head = r.at) + '</h5>' : ''; return h + item(r); }).join('') + '<button type="button" class="cq-more-bible">Look in the rest of the Bible ›</button>';
  const top = root.querySelector('.cq-top');
  const label = (b, words) => { b.textContent = words ? 'Quote the words you chose' : 'Quote it'; };
  const look = () => {
    if (!root.isConnected || pick) return;
    const w = o.box().value, had = inBox(w, o.chapter, rows), l = withWords(w, rows, had), n = all ? l.length : FIRST;
    root.querySelectorAll('.cq-v').forEach((x) => { x.querySelector('.cq-in').textContent = had.has(rows[x.dataset.i].v) ? '✓ In your box' : ''; });
    const h = '<h4>Verses with your words, or words like them</h4>' + (l.length ? l.slice(0, n).map((x) => item(x.row, x.spans)).join('') + (l.length > n ? '<button type="button" class="cq-more">Show more (' + (l.length - n) + ')</button>' : '')
      : '<p class="cq-hint">' + (has(w) ? 'No other verse of this chapter has them. All of its verses are below.' : 'Write in the box, and they show here.') + '</p>');
    if (h === shown) return;
    // the verse he is reading below stays where it is
    const was = top.offsetHeight, y = root.scrollTop;
    top.innerHTML = shown = h;
    if (y > was) root.scrollTop = y + top.offsetHeight - was;
  };
  const choose = () => {
    if (!root.isConnected) { document.removeEventListener('selectionchange', choose); return; }
    const s = window.getSelection(), el = (n) => { const x = n && (n.nodeType === 1 ? n : n.parentElement); return x && root.contains(x) ? x.closest('.cq-v') : null; };
    const a = s && !s.isCollapsed ? el(s.anchorNode) : null, v = a && a === el(s.focusNode) ? a : null, words = v ? chosen(rows[v.dataset.i].text, String(s)) : '';
    if (pick) label(pick.v.querySelector('.cq-q'));
    pick = words ? { v, words } : null;
    if (pick) label(v.querySelector('.cq-q'), true);
  };
  document.addEventListener('selectionchange', choose);
  // the box keeps its cursor, and the words he chose stay chosen
  ['pointerdown', 'mousedown'].forEach((ev) => root.addEventListener(ev, (e) => { if (e.target.closest('button')) e.preventDefault(); }));
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('.cq-more')) { all = true; look(); return; }
    const ta = o.box();
    if (b.matches('.cq-more-bible')) { o.find(ta); return; }
    const v = b.closest('.cq-v');
    if (!v) return;
    const r = rows[v.dataset.i], at = Math.min(ta.selectionEnd == null ? ta.value.length : ta.selectionEnd, ta.value.length);
    const x = b.matches('.cq-r') ? o.putAt(ta.value, at, r.ref, '') : quoteAt(ta.value, at, pick && pick.v === v ? pick.words : r.text, r.ref);
    if (pick) { try { window.getSelection().removeAllRanges(); } catch (_) {} label(pick.v.querySelector('.cq-q')); pick = null; }
    o.put(ta, x.value, x.at);
  });
  look();
  return { look: () => { clearTimeout(t); t = setTimeout(look, 500); } };
}

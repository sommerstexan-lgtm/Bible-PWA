// The guide (v8.48.0): what every tool is for and how to use it, step by step, with pictures of the real app.
// The words are in guide-pages.js, the pictures in guide/. It opens over whatever is on the screen and closes nothing.
// "Open this tool" puts 📖 Guide in the time bar, which leads back to the same page.
import { PAGES, GROUPS } from './guide-pages.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const byId = new Map(PAGES.map((p) => [p.id, p]));
/** **bold** and [[page]] or [[page|words]] in a line of the guide. */
export const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/\[\[([a-z-]+)(?:\|([^\]]+))?\]\]/g, (m, id, w) => '<button type="button" class="gd-link" data-page="' + id + '">' + (w || esc((byId.get(id) || {}).title || id)) + '</button>');
const plain = (p) => [p.title, p.k, p.one, p.what, p.when, ...(p.steps || []).map((s) => s.t), ...(p.tips || [])].join(' ').replace(/\*\*|\[\[[a-z-]+\|?|\]\]/g, '').toLowerCase();
let words = null;

/** Pages that have every word typed, those with it in the title first. */
export function find(q) {
  if (!words) words = PAGES.map((p) => ({ p, t: (p.title + ' ' + (p.k || '')).toLowerCase(), all: plain(p) }));
  const skip = /^(how|do|does|to|i|the|a|an|is|my|can|what|where|of|in|on|for|it)$/;
  const all = q.toLowerCase().replace(/[^a-z0-9' -]/g, ' ').split(/\s+/).filter(Boolean);
  const ws = all.filter((w) => !skip.test(w));
  if (!ws.length) return all.length ? null : [];
  const at = (s, w) => new RegExp('(^|[^a-z])' + w.replace(/[-']/g, '.')).test(s);
  return words.filter((x) => ws.every((w) => at(x.all, w))).map((x) => ({ p: x.p, n: ws.filter((w) => at(x.t, w)).length }))
    .sort((a, b) => b.n - a.n).map((x) => x.p);
}

const tile = (p) => '<button type="button" class="gd-tile" data-page="' + p.id + '"><span class="gd-ic" aria-hidden="true">' + p.icon + '</span><span><b>' + esc(p.title) + '</b><span class="gd-one">' + esc(p.one) + '</span></span></button>';
const home = () => '<p class="gd-lead">Every page says what a tool is for and how to use it, one step at a time, with pictures. New here? Begin with the first one.</p>' +
  GROUPS.map((g) => '<section class="gd-group"><h3>' + esc(g.label) + '</h3><div class="gd-tiles' + (g.id === 'start' ? ' gd-start' : '') + '">' + PAGES.filter((p) => p.group === g.id).map(tile).join('') + '</div></section>').join('');
const pic = (img, alt) => '<button type="button" class="gd-pic" data-pic="' + img + '" aria-label="Make this picture bigger"><img src="./guide/' + img + '.webp" alt="' + esc(alt) + '" loading="lazy"></button>';

function pageHtml(p) {
  const i = PAGES.indexOf(p), prev = PAGES[i - 1], next = PAGES[i + 1];
  const open = p.act ? '<button type="button" class="gd-open" data-act="' + p.act + '">Open ' + esc(p.name || p.title) + ' ›</button>' : '';
  return '<article class="gd-page"><h2 tabindex="-1">' + p.icon + ' ' + esc(p.title) + '</h2><p class="gd-what">' + rich(p.what) + '</p>' +
    (p.when ? '<p class="gd-when"><b>When to use it:</b> ' + rich(p.when) + '</p>' : '') +
    (p.where ? '<p class="gd-where"><b>Where it is:</b> ' + rich(p.where) + '</p>' : '') + open +
    '<ol class="gd-steps">' + p.steps.map((s) => '<li><div class="gd-t">' + rich(s.t) + '</div>' + (s.img ? pic(s.img, s.alt || s.t.replace(/\*\*|\[\[[a-z-]+\|?|\]\]/g, '')) : '') +
      (s.act ? '<button type="button" class="gd-open gd-small" data-act="' + s.act + '">' + esc(s.go) + ' ›</button>' : '') + '</li>').join('') + '</ol>' +
    (p.tips && p.tips.length ? '<div class="gd-tips"><h3>Good to know</h3><ul>' + p.tips.map((t) => '<li>' + rich(t) + '</li>').join('') + '</ul></div>' : '') +
    (p.links ? '<p class="gd-out">' + p.links.map(([u, l]) => '<a href="' + u + '" target="_blank" rel="noopener">' + esc(l) + ' ↗</a>').join('') + '</p>' : '') +
    (p.see && p.see.length ? '<div class="gd-see"><h3>See also</h3><div class="gd-tiles">' + p.see.map((id) => tile(byId.get(id))).join('') + '</div></div>' : '') +
    '<nav class="gd-pn">' + (prev ? '<button type="button" data-page="' + prev.id + '">‹ ' + esc(prev.title) + '</button>' : '<span></span>') + (next ? '<button type="button" data-page="' + next.id + '">' + esc(next.title) + ' ›</button>' : '') + '</nav></article>';
}

let last = '';
const chip = () => document.getElementById('gd-chip');
const chipOff = () => { const c = chip(); if (c) c.remove(); };

/** hooks: { showOverlay, run(action), version }. page: a page's id, or '' for the list. */
export function openGuide(hooks, page = '') {
  chipOff();
  document.querySelectorAll('.gd-overlay').forEach((o) => o.remove());
  const ov = hooks.showOverlay('<div class="panel gd-panel" role="dialog" aria-label="Guide"><div class="gd-head"><button type="button" class="gd-home" data-page="">📖 Guide</button>' +
    '<input type="search" class="gd-find" placeholder="Find: listen, color, backup …" aria-label="Find in the guide" autocomplete="off" spellcheck="false">' +
    '<button type="button" class="gd-x" aria-label="Close the guide">×</button></div><div class="gd-body"></div></div>', { center: true });
  ov.classList.add('gd-overlay');
  ov.dataset.study = 'no'; // reading the guide is not studying a chapter
  const body = ov.querySelector('.gd-body'), q = ov.querySelector('.gd-find'), was = new Map();
  const show = (id) => {
    was.set(last, body.scrollTop);
    const p = byId.get(id);
    last = p ? id : '';
    q.value = '';
    body.innerHTML = p ? '<button type="button" class="gd-all" data-page="">‹ All pages</button>' + pageHtml(p) : home();
    body.scrollTop = p ? 0 : (was.get('') || 0);
    if (p) body.querySelector('h2').focus({ preventScroll: true });
  };
  const shut = () => { document.removeEventListener('keydown', key, true); ov.remove(); };
  const key = (e) => {
    if (!ov.isConnected) { document.removeEventListener('keydown', key, true); return; }
    if (e.key !== 'Escape' || [...document.querySelectorAll('body > .overlay')].pop() !== ov) return;
    e.preventDefault(); e.stopPropagation();
    const big = ov.querySelector('.gd-big');
    if (big) big.remove(); else shut();
  };
  document.addEventListener('keydown', key, true);
  q.addEventListener('input', () => {
    const s = q.value.trim();
    if (!s) { show(last); return; }
    const r = find(s);
    if (!r) return; // "how do I": not yet a word to look for
    body.innerHTML = r.length ? '<p class="gd-lead">' + r.length + (r.length === 1 ? ' page' : ' pages') + ' about “' + esc(s) + '”</p><div class="gd-tiles">' + r.map(tile).join('') + '</div>'
      : '<p class="gd-lead">Nothing in the guide about “' + esc(s) + '”. Try one plain word, such as <b>note</b>, <b>voice</b> or <b>map</b>.</p><button type="button" class="gd-all" data-page="">‹ All pages</button>';
    body.scrollTop = 0;
  });
  ov.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (e.target.closest('.gd-big')) { ov.querySelector('.gd-big').remove(); return; }
    if (!b) return;
    if (b.classList.contains('gd-x')) shut();
    else if (b.dataset.page != null) show(b.dataset.page);
    else if (b.dataset.pic) {
      const d = document.createElement('div');
      d.className = 'gd-big';
      d.innerHTML = '<button type="button">× Close the picture</button><div><img src="./guide/' + b.dataset.pic + '.webp" alt="' + b.querySelector('img').alt.replace(/"/g, '&quot;') + '"></div>';
      ov.querySelector('.gd-panel').appendChild(d);
    } else if (b.dataset.act) { const back = last; shut(); chipOn(hooks, back); hooks.run(b.dataset.act); }
  });
  show(page);
  keepPictures(hooks.version);
  return ov;
}

/** 📖 Guide, beside the clock: back to the page you came from. × takes it away. */
function chipOn(hooks, page) {
  const bar = document.querySelector('#time-bar .tb-left');
  if (!bar) return;
  chipOff();
  const s = document.createElement('span');
  s.id = 'gd-chip';
  s.className = 'gd-chip';
  s.innerHTML = '<button type="button" class="gd-chip-b" aria-label="Back to the guide">📖 <span>Back to the </span>guide</button><button type="button" class="gd-chip-x" aria-label="Take this button away">×</button>';
  s.querySelector('.gd-chip-b').onclick = () => openGuide(hooks, page);
  s.querySelector('.gd-chip-x').onclick = chipOff;
  bar.appendChild(s);
}

// Once for each version, after the guide is opened with internet: fetch its pictures, so they are there without it.
function keepPictures(version) {
  const KEY = 'kjv-guide-pics';
  try { if (localStorage.getItem(KEY) === version || !navigator.onLine || !(navigator.serviceWorker && navigator.serviceWorker.controller)) return; } catch (_) { return; }
  const list = [...new Set(PAGES.flatMap((p) => p.steps.map((s) => s.img).filter(Boolean)))];
  setTimeout(async () => {
    try { for (const i of list) { const r = await fetch('./guide/' + i + '.webp'); if (!r.ok) return; await r.blob(); } localStorage.setItem(KEY, version); } catch (_) {}
  }, 4000);
}
export { PAGES, GROUPS };

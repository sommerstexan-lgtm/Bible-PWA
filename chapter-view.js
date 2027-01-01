// Chapter study (v8.69.0): one section of scripture beside everything he wrote about it, to read over and change. The owner: "over
// engineered, confusing and no longer practical"; and every note came out in a box of a different color. So: the steps are where he
// writes; here he reads. Nothing is asked for and nothing empty is shown. The screen with all the boxes is one tap away.
import { copyVerse, copyNote } from './copy-button.js';
const has = (t) => !!String(t || '').trim();

/** One thing he wrote, with Edit. it: { id, name, ref, text } */
const item = (it, esc) => '<div class="cv-item cp-in"><div class="cv-ih"><b>' + esc(it.name) + '</b>' + (it.ref ? ' <span class="cv-ref">' + esc(it.ref) + '</span>' : '') +
  copyNote(esc(it.name + (it.ref ? ', ' + it.ref : ''))) + '<button type="button" class="cv-edit" data-id="' + esc(it.id) + '" aria-label="Edit ' + esc(it.name + (it.ref ? ', ' + it.ref : '')) + '">Edit</button></div>' +
  '<div class="cv-text cp-t" data-id="' + esc(it.id) + '" title="Tap to change it">' + esc(it.text.trim()) + '</div></div>';

// Few key words are shown; many (he has 28 in Ezra 1) are one line until he opens it.
const words = (l, esc) => (l.length > 5 ? '<details class="cv-words"><summary>What you wrote about ' + l.length + ' key words</summary>' : '') + l.map((x) => item(x, esc)).join('') + (l.length > 5 ? '</details>' : '');

/** o: { title, row, stops: [{ id, name, here, done }], ref, listen, verses: [{ key, n, text }], here: [items], whole: [items], hereName, outline, full } */
export function chapterHtml(o, esc) {
  return '<div class="panel ss-panel cv-panel" role="dialog" aria-label="' + esc(o.title) + '"><div class="ss-head"><h2>' + esc(o.title) + '</h2>' + o.row + '<button type="button" class="close" aria-label="Close">×</button></div>' +
    (o.stops.length ? '<div class="cv-bar"><div class="ss-stops" role="group" aria-label="Sections">' + o.stops.map((x) => '<button type="button" data-stop="' + x.id + '"' + (x.done ? ' class="is-done"' : '') + (x.here ? ' aria-current="step"' : '') + ' aria-label="Section ' + esc(x.name) + (x.done ? ', written' : '') + '">' + esc(x.name) + '</button>').join('') + '</div>' + o.listen + '</div>'
      : '<p class="cv-none">There is no outline yet, so the chapter is shown whole. <button type="button" class="cv-outline">Add the outline ›</button></p>') +
    '<div class="ss-body"><div class="cv-left"><h3>What scripture says, ' + esc(o.ref) + '</h3>' + o.verses.map((v) => '<p class="vn-verse ss-v" data-vkey="' + esc(v.key) + '">' + copyVerse(esc(v.n)) + '<sup>' + esc(v.n) + '</sup> ' + esc(v.text) + '</p>').join('') + '</div>' +
    '<div class="cv-right"><h3>What you wrote</h3>' + (o.here.length ? o.here.map((x) => item(x, esc)).join('') : '<p class="cv-empty">Nothing ' + (o.stops.length ? 'about ' + esc(o.hereName) : 'here') + ' yet. <button type="button" class="cv-write">' + (o.stops.length ? 'Write it ›' : 'Write your notes ›') + '</button></p>') +
    (o.write && o.here.length ? '<p class="cv-empty"><button type="button" class="cv-write">Write your commentary for ' + esc(o.write) + ' ›</button></p>' : '') +
    (o.whole.length ? '<h3 class="cv-wh">For the whole chapter</h3>' + o.whole.filter((x) => !x.id.startsWith('k:')).map((x) => item(x, esc)).join('') + words(o.whole.filter((x) => x.id.startsWith('k:')), esc) : '') + '</div></div>' +
    '<div class="ss-nav"><button type="button" class="cv-all" title="Shape, Key verse, the chapter map and every other box">All the boxes ›</button><p class="tf-status">To read over and change. The steps are where you write.</p><button type="button" class="ss-next cv-page">Read it as one page ›</button></div></div>';
}
/** Everything written about one section, in the order he writes it: his key points, the Main point, its other boxes, its smaller parts, then what ties it to its partner. */
export function sectionItems({ s, ei, points, ref, pairName }) {
  const el = s.elements[ei], out = points.map((p) => ({ id: 'n:' + p.key + ':' + (p.half || ''), name: 'Your note', ref: p.ref, text: p.text }));
  const NAMES = ['Main point', 'Words', 'Connects', 'Still open', 'What it shows'], PAIR = ['How they correspond', 'Clearer together', 'Toward the center', ''];
  NAMES.forEach((n, pi) => { const t = (el.answers || [])[pi]; if (has(t)) out.push({ id: 'e:' + ei + ':' + pi, name: el.label + (pi ? ' · ' + n : ''), ref: pi ? '' : ref, text: t }); });
  Object.keys(s.partAnswers || {}).filter((l) => l.startsWith(el.label + '.')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).forEach((l) => (s.partAnswers[l] || []).forEach((t, pi) => { if (has(t)) out.push({ id: 's:' + l + ':' + pi, name: l, ref: '', text: t }); }));
  (s.groups || []).forEach((g, gi) => { if (!(g.labels || []).includes(el.label) || (g.labels || []).length < 2) return; [3, 0, 1, 2].forEach((pi) => { const t = (g.answers || [])[pi]; if (has(t)) out.push({ id: 'g:' + gi + ':' + pi, name: pairName(g) + (PAIR[pi] ? ' · ' + PAIR[pi] : ''), ref: '', text: t }); }); });
  const parent = (l) => l.trim().split('.')[0];
  Object.keys(s.partPairAnswers || {}).filter((pk) => pk.split(' / ').some((l) => parent(l) === el.label)).forEach((pk) => [3, 0, 1, 2].forEach((pi) => { const t = (s.partPairAnswers[pk] || [])[pi]; if (has(t)) out.push({ id: 'q:' + pk + ':' + pi, name: pk.replace(' / ', ' to ') + (PAIR[pi] ? ' · ' + PAIR[pi] : ''), ref: '', text: t }); }));
  return out;
}

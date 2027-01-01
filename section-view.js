// The Sections step (v8.62.0). The owner could not see what he wrote in A beside A′, and had five boxes for a section where one is written:
// "several commentary boxes that confuse what they are trying to accomplish". So: one section on the screen, his key points beside one
// box; and once both sides of a pair are written, the two side by side with one question: what changed? The boxes are Chapter study's
// own Main point and In one sentence. Whatever he wrote in the other boxes is named, and one tap away. app.js opens and saves (openSections).
import { copyVerse, copyNote } from './copy-button.js';
import { guideHtml } from './box-guide.js';
const has = (t) => !!String(t || '').trim();
export const mainOf = (el) => String((el.answers || [])[0] || '');
export const pairOf = (g) => String((g.answers || [])[3] || '');
const SECT_REST = ['', 'Words', 'Connects', 'Still open', 'What it shows'], PAIR_REST = ['How they correspond', 'Clearer together', 'Toward the center'];

/** The screens in order: each section as the chapter reads, and a pair right after its second side.
 *  s: the outline; labelOf(label) → the element's index or -1. → [{ id, kind: 'el', ei, name } | { id, kind: 'group', gi, eis, name }] */
export function stopsOf(s, indexOf) {
  const pairs = (s.groups || []).map((g, gi) => ({ id: 'g' + gi, kind: 'group', gi, eis: (g.labels || []).map(indexOf).filter((i) => i >= 0), name: (g.labels || []).join(' / ') })).filter((p) => p.eis.length > 1);
  return s.elements.flatMap((el, ei) => [{ id: 'e' + ei, kind: 'el', ei, name: el.label }].concat(pairs.filter((p) => Math.max(...p.eis) === ei)));
}
export const doneOf = (s, st) => has(st.kind === 'el' ? mainOf(s.elements[st.ei]) : pairOf(s.groups[st.gi]));
/** Where to begin: the first section not written, then the first pair not written, then the beginning. */
export const startOf = (s, stops) => stops.find((x) => x.kind === 'el' && !doneOf(s, x)) || stops.find((x) => x.kind === 'group' && !doneOf(s, x)) || stops[0];
/** What is written in boxes this screen does not ask for: [{ name, pi }]. */
export const alsoOf = (s, st) => (st.kind === 'el' ? SECT_REST : PAIR_REST).map((name, pi) => ({ name, pi })).filter((x) => x.name && has(((st.kind === 'el' ? s.elements[st.ei] : s.groups[st.gi]).answers || [])[x.pi]));

/** A first draft from the key points, each with its verse. points: [{ ref: 'Ezra 10:10', text }] */
export const joinPoints = (points) => points.map((p) => {
  const t = p.text.trim().replace(/\s*\n+\s*/g, ' '), named = /\d+:\d+/.test(t);
  if (named) return /[.!?]["”’)]*$/.test(t) ? t : t + '.';
  return t.replace(/[.\s]+$/, '') + ' (' + p.ref + ').';
}).join(' ');

/** o: { title, sub, row, stop, stops: [{ id, name, done, here }], q, value, left, also, prev, next, last, say, back } — left is made by sideHtml or pairHtml */
export function sectionsHtml(o, esc) {
  return '<div class="panel ss-panel ss-three ss-' + o.stop.kind + '" role="dialog" aria-label="' + esc(o.title) + '"><div class="ss-head"><h2>' + esc(o.title) + '</h2>' + o.row +
    '<button type="button" class="close" aria-label="Close">×</button></div>' + (o.sub ? '<p class="ss-sub">' + esc(o.sub) + '</p>' : '') +
    '<div class="ss-body"><div class="ss-left">' + o.left + '</div><div class="ss-right"><div class="ss-q">' + guideHtml(o.guide, 'ss-text', esc) + '</div>' +
    '<textarea class="ss-text" id="ss-text" spellcheck="true" placeholder="Write here">' + esc(o.value) + '</textarea>' +
    '<div class="ss-under"><span class="ss-say" role="status">' + esc(o.say) + '</span></div></div>' + '<div class="fr" role="region" tabindex="-1" aria-label="Repeated names and phrases"></div></div>' +
    (o.also.length ? '<p class="ss-also">You also wrote here: ' + o.also.map((a) => '<button type="button" data-pi="' + a.pi + '">' + esc(a.name) + ' ›</button>').join(' ') + '</p>' : '') +
    '<div class="ss-nav"><button type="button" class="ss-prev"' + (o.prev ? '' : ' disabled') + '>‹ ' + esc(o.prev || 'First') + '</button><div class="ss-stops" role="group" aria-label="Sections and pairs">' +
    o.stops.map((x) => '<button type="button" data-stop="' + x.id + '" class="' + (x.done ? 'is-done' : '') + '"' + (x.here ? ' aria-current="step"' : '') + ' aria-label="' + esc(x.name) + (x.done ? ', written' : ', not written') + '">' + esc(x.name.replace(/ \/ /g, '/')) + '</button>').join('') +
    '</div><button type="button" class="ss-next">' + esc(o.next) + ' ›</button></div></div>';
}
/** v8.85.1: the top line of what he wrote opens it; the words under it are words, to select and copy. The whole was one button, and he could not
 *  take a line of A into A / A′. */
const editHtml = (name, at = '') => '<button type="button" class="ss-edit"' + at + '><b>' + name + '</b><i>Change it</i></button>';
const topHtml = (edit, name) => '<div class="ss-top">' + edit + copyNote(name) + '</div>';
/** Beside a section's box (v8.69.2): each verse, and under it what he wrote about it (tap it to change it). Both at once: he asked for "the scriptures
 *  and my notes for each verse", and had to choose between them. */
export function sideHtml(o, esc) {
  const note = (p) => '<div class="ss-point cp-in" data-key="' + esc(p.key) + '" data-half="' + (p.half || '') + '">' + topHtml(editHtml('Your note')) + '<span class="cp-t">' + esc(p.text) + '</span></div>';
  return '<div class="ss-lh"><h3>Scripture and notes</h3>' + (o.points.length ? '<button type="button" class="ss-join"' + (o.written ? ' hidden' : '') + '>Use my notes ›</button>' : '') + o.listen + '</div><div class="ss-list">' +
    o.rows.map((v) => { const p = o.points.find((x) => x.key === v.key); return '<p class="vn-verse ss-v" data-vkey="' + esc(v.key) + '">' + copyVerse(esc(v.n)) + '<sup>' + esc(v.n) + '</sup> ' + esc(v.text) + '</p>' + (p ? note(p) : ''); }).join('') +
    o.parts.map((p) => '<div class="ss-point ss-part cp-in" data-part="' + esc(p.label) + '">' + topHtml(editHtml(esc(p.label)), esc(p.label)) + '<span class="cp-t">' + esc(p.text) + '</span></div>').join('') + '</div>';
}
/** Beside a pair's box (v8.80.0): what he wrote for each side, both first, then the verses of each. Over the box they had a strip of three lines, and he did not
 *  see that his commentary was there. sides: [{ id, title, text, rows }] */
export const pairHtml = (sides, esc) => '<div class="ss-list">' + sides.map((x) => (has(x.text) ? '<div class="ss-side cp-in">' + topHtml(editHtml(esc(x.title), ' data-stop="' + x.id + '"'), esc(x.title)) + '<span class="cp-t">' + esc(x.text) + '</span></div>'
  : '<button type="button" class="ss-side" data-stop="' + x.id + '"><b>' + esc(x.title) + '</b><span class="ss-none">Not written yet. Write it ›</span></button>')).join('') +
  '<div class="ss-pv">' + sides.map((x) => '<div class="ss-pvs"><h4>Scripture, ' + esc(x.title) + '</h4>' + versesHtml(x.rows, esc) + '</div>').join('') + '</div></div>';
/** The scripture that goes with what he wrote (v8.71.0): "without access to the verses matching the commentary I can't write a commentary". rows: [{ key, n, text }] */
export const versesHtml = (rows, esc) => (rows || []).map((v) => '<p class="vn-verse ss-v" data-vkey="' + esc(v.key) + '">' + copyVerse(esc(v.n)) + '<sup>' + esc(v.n) + '</sup> ' + esc(v.text) + '</p>').join('');

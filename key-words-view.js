// The Key words step (v8.65.0). The old screen opened with fifteen words to decide on for Nehemiah 1, and more under every pair: "a rabbit hole in
// word study with no end or feasible understanding coming from it". So: only words and phrases that return in the chapter AND in what he wrote,
// five at most, one box for the one kept, and none is fine. Nothing here is ever asked for. app.js opens and saves (openKeyWords).
import { versesHtml } from './section-view.js';
import { guide, guideHtml } from './box-guide.js';
import { stem, isCommonWord } from './structure-shape.js';
export const MOST = 5;
const toks = (t) => [...String(t || '').matchAll(/[A-Za-z]+/g)].map((m) => ({ w: m[0], s: m.index, e: m.index + m[0].length, k: stem(m[0]) || m[0].toLowerCase() }));
const SAY = new Set(['said', 'say', 'saying', 'came', 'come', 'went', 'told', 'also', 'even', 'shall', 'unto', 'made', 'make', 'thing', 'things', 'now', 'therefore', 'upon', 'take', 'taken', 'took', 'away', 'leave', 'asked', 'great', 'more', 'many', 'day', 'days', 'man', 'men', 'one', 'first', 'let', 'gave', 'give', 'given']);
const plain = (w) => isCommonWord(w) || SAY.has(w.toLowerCase());

/** The few that might help: they stand in two verses or more, and in what he wrote (a word: in two places of it).
 *  verses: [{ n, text }]; writing: [text, …]; kept: [text, …] → [{ text, verses: [n, …] }], phrases before their own words. */
export function suggest(verses, writing, kept = [], most = MOST) {
  const vs = verses.map((v) => ({ n: Number(v.n), text: v.text, t: toks(v.text) })), mine = writing.map((x) => toks(x).map((y) => y.k)).filter((x) => x.length);
  // A name is written with a capital everywhere it stands, also inside a sentence.
  const low = new Set(), cap = new Set();
  vs.forEach((v) => v.t.forEach((x, i) => { if (/^[a-z]/.test(x.w)) low.add(x.k); else if (i && !/[.?!:]\s*$/.test(v.text.slice(0, x.s))) cap.add(x.k); }));
  const name = (x) => /^(lord|god)$/i.test(x.w) || (cap.has(x.k) && !low.has(x.k));
  const heavy = (x) => !plain(x.w) && !name(x);
  const found = new Map();
  vs.forEach((v) => v.t.forEach((x, i) => {
    for (let n = 1; n <= 8 && i + n <= v.t.length; n++) {
      const g = v.t.slice(i, i + n), last = g[n - 1];
      if (n > 1 && /[.,;:?!]/.test(v.text.slice(v.t[i + n - 2].e, last.s))) break; // never over a stop
      if (plain(x.w) || plain(last.w)) continue;
      if (n === 1 ? !heavy(x) : g.filter((y) => !plain(y.w)).length < 2 || !g.some(heavy)) continue;
      const k = g.map((y) => y.k).join(' '), f = found.get(k) || { k, n, text: v.text.slice(x.s, last.e), verses: new Set() };
      f.verses.add(v.n); found.set(k, f);
    }
  }));
  const holds = (a, b) => (' ' + a.join(' ') + ' ').includes(' ' + b + ' ');
  const had = kept.map((x) => toks(x).filter((y) => !plain(y.w)).map((y) => y.k)), shares = (a, b) => a.some((k) => b.includes(k)); // the word he keeps already, or a piece of it
  const list = [...found.values()].filter((f) => f.verses.size > 1).map((f) => Object.assign(f, { mine: mine.filter((m) => holds(m, f.k)).length })).filter((f) => f.mine >= (f.n > 1 ? 1 : 2) && !had.some((h) => shares(h, f.k.split(' '))));
  // The whole phrase, not a piece of it ("governor on this side the river"); and the phrase, not its word, when most of the word's verses
  // have the phrase: "strange wives", not "wives". He found that "phrases sometimes are best because key words are in them".
  const inner = (a, b) => a !== b && b.n > a.n && holds(b.k.split(' '), a.k) && b.verses.size >= a.verses.size * (a.n > 1 ? 1 : 0.6);
  const whole = list.filter((f) => !list.some((g) => inner(f, g)));
  const score = (f) => f.mine * 2 + f.verses.size + (f.n > 1 ? 5 : 0);
  whole.sort((a, b) => score(b) - score(a) || b.n - a.n || a.k.localeCompare(b.k));
  const out = [];
  whole.forEach((f) => { if (out.length < most && !out.some((o) => holds(o.k.split(' '), f.k) || holds(f.k.split(' '), o.k))) out.push(f); });
  return out.map((f) => ({ text: f.n === 1 ? f.text.toLowerCase() : f.text, verses: [...f.verses].sort((a, b) => a - b) }));
}

/** o: { title, ref: 'Nehemiah 1:', row, kept: [{ id, text, verses, on }], tips: [{ text, verses }], wrote, cur: null | { text, why, others: [{ l, t }] }, undo } */
export function keyWordsHtml(o, esc) {
  const at = (vs) => (vs.length ? esc(o.ref) + vs.join(', ') : ''), n = o.kept.length, room = n < MOST;
  return '<div class="panel ss-panel kw-panel" role="dialog" aria-label="' + esc(o.title) + '"><div class="ss-head"><h2>' + esc(o.title) + '</h2>' + o.row + '<button type="button" class="close" aria-label="Close">×</button></div>' +
    '<div class="ss-body"><div class="ss-left"><div class="kw-list">' +
    (n ? '<h3>Your key words</h3>' + o.kept.map((k) => '<button type="button" class="kw-word' + (k.on ? ' is-on' : '') + '" data-id="' + esc(k.id) + '"' + (k.on ? ' aria-current="true"' : '') + '><b>' + esc(k.text) + '</b><span>' + at(k.verses) + '</span></button>' + (k.on && k.rows ? '<div class="kw-verses">' + versesHtml(k.rows, esc) + '</div>' : '')).join('') : '') +
    (room ? (o.tips.length ? '<h3>These return in what you wrote</h3>' + o.tips.map((t, i) => '<button type="button" class="kw-word kw-tip" data-tip="' + i + '"><b>＋ ' + esc(t.text) + '</b><span>' + at(t.verses) + '</span></button>').join('')
      : '<p class="kw-none">' + (o.wrote ? 'Nothing else stands out in what you wrote. That is fine.' : 'When your key points are written, the few words that return in them are shown here.') + '</p>') +
      '<form class="kw-add"><input type="text" class="kw-in" placeholder="Another word or phrase" aria-label="Another word or phrase from this chapter" autocomplete="off"><button type="submit">Add</button></form>' : '') +
    '</div></div><div class="ss-right">' + (o.cur ? '<div class="ss-q">' + guideHtml(guide.word({ word: o.cur.text }), 'kw-text', esc) + '</div>' +
      '<textarea class="kw-text" id="kw-text" spellcheck="true" placeholder="Write here">' + esc(o.cur.why) + '</textarea><div class="tf-gap"><span class="ss-say" role="status">Saves by itself</span></div>' +
      (o.cur.others.length ? '<div class="kw-others">' + o.cur.others.map((x) => '<p><b>' + esc(x.l) + '</b> ' + esc(x.t) + '</p>').join('') + '<button type="button" class="kw-full">Change these in Word study ›</button></div>' : '') +
      '<div class="kw-acts"><button type="button" class="kw-heb">See the Hebrew or Greek</button><button type="button" class="kw-del">Remove it</button></div>'
      : '<p class="ss-q">Would any word or phrase help a reader?</p><p class="kw-lead">' + (n ? 'Tap one of yours to read or change what you wrote.' : 'Keep one only if it helps you see what the chapter says. If none does, go on.') + '</p>') +
    '</div></div><p class="ss-also">' + (o.undo ? '<button type="button" class="kw-undo">↶ Put “' + esc(o.undo) + '” back</button>' : '') + '<button type="button" class="kw-all">Every repeated word, the long way ›</button></p>' +
    '<div class="ss-nav"><button type="button" class="ss-prev">‹ Sections</button><p class="tf-status" role="status">' + (n > MOST ? 'You kept ' + n + '. They are all here, and none needs more.' : (n ? n + (n === 1 ? ' key word. ' : ' key words. ') : '') + 'Five at most. None is fine too.') + '</p><button type="button" class="ss-next">Check ›</button></div></div>';
}

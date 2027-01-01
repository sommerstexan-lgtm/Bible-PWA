// The Key words step (v8.65.0). The old screen opened with fifteen words to decide on for Nehemiah 1, and more under every pair: "a rabbit hole in
// word study with no end or feasible understanding coming from it". So: only words and phrases that return in the chapter AND in what he wrote,
// five at most, one box for the one kept, and none is fine. Nothing here is ever asked for. app.js opens and saves (openKeyWords).
import { copyVerse } from './copy-button.js';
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

const held = (v, esc) => { let at = 0, h = ''; (v.hits || []).forEach(([a, b]) => { h += esc(v.text.slice(at, a)) + '<b class="kw-hit hl-skip">' + esc(v.text.slice(a, b)) + '</b>'; at = b; }); return h + esc(v.text.slice(at)); };
/** Where a word stands, counted and never judged: "4 verses, in sections A, A′ and B′". */
export const whereSays = (n, labels) => n + (n === 1 ? ' verse' : ' verses') + (labels.length ? ', in section' + (labels.length > 1 ? 's ' : ' ') + labels.join(', ').replace(/, ([^,]*)$/, ' and $1') : '');

/** v8.72.0: two columns, each its own shade, each in sight whole. Left: look a word up, the words kept (gold), the ones he might keep (blue).
 *  Right: where the word stands, seen before anything is kept; then its box.
 *  o: { title, ref: 'Nehemiah 1:', row, kept: [{ id, text, verses, on }], tips: [{ text, verses }], wrote, typed, undo,
 *  look: null | { text, rows: [{ key, n, text, hits }], labels, mine: [n, …] }, cur: null | { text, why, rows, labels, others: [{ l, t }] } } */
export function keyWordsHtml(o, esc) {
  const at = (vs) => (vs.length ? esc(o.ref.replace(/^.* /, '')) + vs.join(', ') : ''), n = o.kept.length, room = n < MOST, w = o.cur || o.look;
  const full = '<button type="button" class="kw-all">Every repeated word, the long way ›</button>';
  const stands = w ? '<div class="kw-verses" tabindex="0" role="region" aria-label="' + esc('The verses with “' + w.text + '”') + '">' + (o.cur && o.cur.others.length ? '<div class="kw-others">' + o.cur.others.map((x) => '<p><b>' + esc(x.l) + '</b> ' + esc(x.t) + '</p>').join('') + '<button type="button" class="kw-full">Change these in Word study ›</button></div>' : '') +
    w.rows.map((v) => '<p class="vn-verse ss-v" data-vkey="' + esc(v.key) + '">' + copyVerse(esc(v.n)) + '<sup>' + esc(v.n) + '</sup> ' + held(v, esc) + '</p>').join('') + '</div>' : '';
  const head = w ? '<p class="kw-where"><b>' + esc(w.text) + '</b> <span>' + esc(w.rows.length ? whereSays(w.rows.length, w.labels) : 'Not in this chapter. Type it as the verse has it.') + '</span></p>' : '';
  return '<div class="panel ss-panel kw-panel" role="dialog" aria-label="' + esc(o.title) + '"><div class="ss-head"><h2>' + esc(o.title) + '</h2>' + o.row + '<button type="button" class="close" aria-label="Close">×</button></div>' +
    '<div class="ss-body"><div class="ss-left kw-list">' +
      '<form class="kw-add"><input type="text" class="kw-in" value="' + esc(o.typed || '') + '" placeholder="Any word or phrase" aria-label="Look up a word or phrase in this chapter" autocomplete="off"><button type="submit">Look up</button></form>' +
      (n ? '<h3>' + (n > MOST ? 'You kept ' + n : 'You kept ' + n + ' of ' + MOST) + '</h3><div class="kw-chips">' + o.kept.map((k) => '<button type="button" class="kw-word' + (k.on ? ' is-on' : '') + '" data-id="' + esc(k.id) + '"' + (k.on ? ' aria-current="true"' : '') + '><b>' + esc(k.text) + '</b><span>' + at(k.verses) + '</span></button>').join('') + '</div>' : '') +
      (room ? (o.tips.length ? '<h3>You might keep</h3><div class="kw-chips">' + o.tips.map((t, i) => '<button type="button" class="kw-word kw-tip' + (o.look && o.look.text === t.text ? ' is-on' : '') + '" data-tip="' + i + '"><b>' + esc(t.text) + '</b><span>' + at(t.verses) + '</span></button>').join('') + '</div>'
        : '<p class="kw-none">' + (o.wrote ? 'Nothing else stands out in what you wrote. That is fine.' : 'When your key points are written, the few words that return in them are shown here.') + '</p>') : '') +
      (o.undo ? '<button type="button" class="kw-undo">↶ Put “' + esc(o.undo) + '” back</button>' : '') +
    '</div><div class="ss-right">' + (o.cur ? '<div class="kw-top">' + head + '<div class="kw-acts"><button type="button" class="kw-heb">Hebrew or Greek</button><button type="button" class="kw-del">Remove it</button></div></div>' + stands +
        '<div class="ss-q">' + guideHtml(guide.word({ word: o.cur.text }), 'kw-text', esc) + '</div>' +
        '<textarea class="kw-text" id="kw-text" spellcheck="true" placeholder="Write here">' + esc(o.cur.why) + '</textarea><div class="tf-gap"><span class="ss-say" role="status">Saves by itself</span></div>'
      : o.look ? head + stands + (o.look.rows.length ? (o.look.mine.length ? '<p class="kw-mine">You wrote it in your notes on ' + at(o.look.mine) + '.</p>' : '') +
          (room ? '' : '<p class="kw-mine">You have kept ' + n + '. To keep this one too, remove one first.</p>') + '<div class="kw-acts">' + (room ? '<button type="button" class="kw-keep">Keep it</button>' : '') + '<button type="button" class="kw-no">' + (room ? 'Not this one' : 'Done') + '</button></div>' : '')
      : '<p class="ss-q">Would any word or phrase help a reader?</p><p class="kw-lead">Tap a word, or look one up, to see its verses here before you decide.' + (n ? ' Tap one you kept to read or change what you wrote.' : ' If none helps, go on.') + '</p><p class="kw-lead">' + full + '</p>') +
    '</div></div>' +
    '<div class="ss-nav"><button type="button" class="ss-prev">‹ Sections</button><p class="tf-status" role="status">' + (n > MOST ? 'You kept ' + n + '. They are all here, and none needs more.' : (n ? n + (n === 1 ? ' key word. ' : ' key words. ') : '') + 'Five at most. None is fine too.') + '</p><button type="button" class="ss-next">Check ›</button></div></div>';
}

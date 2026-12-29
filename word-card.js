// A word tapped while you study (v8.67.0): what it means in this verse first, then its Hebrew or Greek, and all else folded.
// The owner: "it surfaced so many definitions and so many references that you find yourself down a rabbit hole in word study".
import * as il from './interlinear.js';

// The words beside it, each with its Hebrew: at most two either side that have any.
export function strip(text, spec, index, glossOf, esc) {
  const all = il.verseCells(text, spec).map((c, i) => Object.assign({ i, id: il.mainId(c.ids) }, c)).filter((c) => c.id && glossOf(c.id));
  const at = all.findIndex((c) => c.i === index);
  if (at < 0) return '';
  const from = Math.max(0, Math.min(at - 2, all.length - 5));
  return all.slice(from, from + 5).map((c) => { const e = il.cleanEntry(glossOf(c.id)), heb = c.id.startsWith('H');
    return '<span class="wk-cell' + (c.i === index ? ' is-on' : '') + '"><b>' + esc(c.word) + '</b><span lang="' + (heb ? 'he' : 'el') + '"' + (heb ? ' dir="rtl"' : '') + '>' + esc(e.lemma || '') + '</span><small>' + esc(il.shortGloss(e, c.word)) + '</small></span>'; }).join('');
}

/** Where else in this book the KJV has the same word of the original, and how it puts it. hits: [{ key, word }]; refOf(keys). */
export function elsewhere(hits, key, lang, book, refOf) {
  const rest = hits.filter((h) => h.key !== key), n = new Set(rest.map((h) => h.key)).size;
  if (!n) return 'This ' + lang + ' word is in no other verse of ' + book + '.';
  if (n > 8) return 'The same ' + lang + ' word is in ' + n + ' other verses of ' + book + '.';
  return 'The same ' + lang + ' word in ' + book + ': ' + il.renderings(rest).map((r) => '“' + r.word + '” (' + refOf(r.keys) + ')').join('; ') + '.';
}

/** o: { word, ref, old: { text, meaning, often } | null, heb: { lang, lemma, xlit, pron, id, basic } | null, also, strip, box (its short name) or '', kept } */
export function cardHtml(o, esc) {
  const h = o.heb, basic = h && h.basic && h.basic.toLowerCase() !== o.word.toLowerCase() ? h.basic : '';
  // A word that has its old meaning only in some verses: here it has it when the Hebrew says the same (strange: foreign).
  const sure = o.old && (!o.old.often || !!(h && h.basic && o.old.meaning.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 3 && new RegExp('\\b' + w, 'i').test(h.basic))));
  return '<div class="wk"><section><h3>What it means here</h3><p class="wk-here">' +
    (o.old ? '“' + esc(o.old.text) + '” ' + (sure ? 'means' : 'often means') + ' <b>' + esc(o.old.meaning) + '</b>.' : 'The KJV says <b>“' + esc(o.word) + '”</b>. That is its meaning in this verse.') + '</p>' +
    (o.also ? '<p class="wk-also">' + esc(o.also) + '</p>' : '') + '</section>' +
    (h ? '<section><h3>The ' + h.lang + ' word</h3><p class="wk-lemma"><span lang="' + (h.lang === 'Greek' ? 'el' : 'he') + '">' + esc(h.lemma) + '</span> <b>' + esc(h.xlit) + '</b>' + (h.pron && h.pron !== h.xlit ? ' <span class="wk-dim">say ' + esc(h.pron) + '</span>' : '') + ' <span class="wk-dim">Strong’s ' + esc(h.id) + '</span></p>' +
      (basic ? '<p>Its basic meaning: ' + esc(basic) + '.</p>' : '') + '</section>'
      : '<section><h3>The Hebrew or Greek word</h3><p class="wk-dim">None is marked for this word in this verse. The KJV’s English says it.</p></section>') + '</div>' +
    '<div class="gl-heb-bar">' +
    (o.box ? '<button type="button" class="gl-heb-use">✍️ Put it in ' + esc(o.box) + '</button>' : '') +
    '<button type="button" class="wk-keep"' + (o.kept ? ' disabled' : '') + '>' + (o.kept ? '✓ A key word' : '☆ Keep as a key word') + '</button>' +
    '<button type="button" class="gl-heb-back">↩ Back</button></div>' +
    (o.strip ? '<div class="wk-strip" aria-label="The words beside it">' + o.strip + '</div>' : '');
}

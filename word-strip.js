// "Your words in X" (v8.43.0): over a box's verses, the words you studied in Word study that come in
// these verses, each with the Hebrew (Aramaic, Greek) behind it here and a short meaning; tap one for
// your word study on it: the Hebrew in each verse, the meaning you chose, your own notes, and where
// else the chapter uses the same Hebrew word. Pure HTML builders: app.js gathers the data.
//
// An item:
//   { id, word, ck, labels: ['X'], written: { X: true }, surfaces: ['build', 'builded'],
//     heb: [{ id, lemma, xlit, lang, mean, verses: [11, 12], quiet }],
//     meaning: { name, text, own } | null,
//     notes: [{ label: 'X', text }],            // your notes for the sections on screen
//     wider: { label: 'Whole chapter', text } | null,   // the note for the pair or the chapter
//     elsewhere: [{ id, xlit, refs: [{ v: 3, word: 'time' }] }] }

const cut = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).replace(/[,;\s]+\S*$/, '') + '…' : t; };

// The Hebrew words a word stands for here, the little words left out (unless that is all there is).
export function mainHeb(item) {
  const real = (item.heb || []).filter((h) => !h.quiet);
  return real.length ? real : (item.heb || []);
}

export function stripHtml(items, labels, esc, opts = {}) {
  if (!items.length) return '';
  const chip = (it) => {
    const hs = mainHeb(it);
    const h = hs[0];
    const done = it.labels.some((l) => it.written[l]);
    const many = hs.length > 1 && !it.phrase;
    return '<button type="button" class="yw-chip' + (many ? ' yw-chip-two' : '') + (opts.open === it.id ? ' yw-chip-on' : '') + '" data-id="' + esc(it.id) + '" aria-expanded="' + (opts.open === it.id) + '"' +
      ' title="' + esc((done ? 'You wrote about it for ' + it.labels.filter((l) => it.written[l]).join(' and ') : 'No note on it for ' + it.labels.join(' or ') + ' yet') + ' · tap for your word study on it') + '">' +
      '<b>' + esc(it.surfaces.join(' / ')) + '</b>' +
      (h ? ' <i>' + esc(it.phrase ? hs.map((x) => x.xlit || x.id).join(' ') : (h.xlit || h.id)) + '</i>' + (many ? ' <span class="yw-two" title="Different words stand behind it here">+' + (hs.length - 1) + '</span>' : '') +
        (h.mean && !it.phrase ? ' <span class="yw-mean">“' + esc(cut(h.mean, 26)) + '”</span>' : '') : '') +
      (done ? ' <span class="yw-done" aria-label="written">✓</span>' : '') + '</button>';
  };
  return '<details class="yw"' + (opts.folded ? '' : ' open') + '><summary>📖 Your words in ' + esc(labels.join(' and ')) + ' <span class="yw-n">(' + items.length + ')</span>' +
    ' <span class="yw-hint">· tap one, or a green-outlined word, for what it means here</span></summary>' +
    '<div class="yw-chips">' + items.map(chip).join('') + '</div><div class="yw-card-slot"></div></details>';
}

export function cardHtml(it, esc, opts = {}) {
  const hs = mainHeb(it);
  const vs = (a) => (a.length === 1 ? 'v' : 'vv') + ' ' + a.join(', ');
  const hebRow = (h) => '<div class="yw-heb"><span class="yw-orig" lang="' + (h.id[0] === 'G' ? 'el' : 'he') + '"' + (h.id[0] === 'H' ? ' dir="rtl"' : '') + '>' + esc(h.lemma || '') + '</span> ' +
    '<b>' + esc(h.xlit || h.id) + '</b> <span class="yw-dim">' + esc(h.lang + ' · ' + h.id) + '</span> — ' + esc(h.mean || '') + ' <span class="yw-dim">(' + esc(vs(h.verses)) + ')</span></div>';
  let html = '<div class="yw-card" data-id="' + esc(it.id) + '"><div class="yw-card-h"><b>' + esc(it.surfaces.join(' / ')) + '</b> in ' + esc(it.labels.join(' and ')) +
    (opts.back ? '<button type="button" class="yw-back" title="Close this and go back to your box, with the cursor where it was">✍️ Back to my writing</button>' : '') +
    '<button type="button" class="yw-x" aria-label="Close">×</button></div>';
  // v8.43.1: what you wrote about it first: that is what you tap a word to see.
  const notes = (it.notes || []).filter((n) => String(n.text || '').trim());
  const wider = it.wider && String(it.wider.text || '').trim() ? it.wider : null;
  html += '<div class="yw-sec"><div class="yw-lab">Your notes on it</div>' +
    (notes.length || wider ? notes.map((n) => '<div class="yw-note"><span class="yw-dim">In ' + esc(n.label) + ':</span> ' + esc(n.text) + '</div>').join('') +
      (wider ? '<div class="yw-note"><span class="yw-dim">' + esc(wider.label) + ':</span> ' + esc(wider.text) + '</div>' : '')
      : '<div class="yw-dim">Nothing written on it yet' + (it.labels.length ? ' for ' + esc(it.labels.join(' or ')) : '') + '.</div>') + '</div>';
  if (it.meaning && it.meaning.text) html += '<div class="yw-sec"><div class="yw-lab">The meaning you chose</div>' + (it.meaning.name ? '<b>' + esc(it.meaning.name) + '</b> — ' : '') + esc(it.meaning.text) + (it.meaning.own ? ' <span class="yw-dim">(your words)</span>' : '') + '</div>';
  html += '<div class="yw-sec"><div class="yw-lab">Behind it here</div>' + (hs.length ? hs.map(hebRow).join('') : '<div class="yw-dim">No Hebrew or Greek word is tagged under it in these verses.</div>') +
    (hs.length > 1 && !it.phrase ? '<div class="yw-warn">Different words stand behind this one English word here, so they may not mean the same thing.</div>' : '') + '</div>';
  const els = (it.elsewhere || []).filter((x) => x.refs.length);
  if (els.length) html += '<div class="yw-sec"><div class="yw-lab">The same ' + esc(hs[0] ? hs[0].lang : 'Hebrew') + ' word elsewhere in ' + esc(opts.chapterName || 'this chapter') + '</div>' +
    els.map((x) => '<div><b>' + esc(x.xlit) + '</b>: ' + x.refs.map((r) => 'v' + r.v + ' “' + esc(r.word) + '”').join(' · ') + '</div>').join('') + '</div>';
  html += '<div class="yw-btns">' +
    (opts.boxName ? hs.map((h) => '<button type="button" class="yw-add" data-sid="' + esc(h.id) + '">✍️ Add ' + (hs.length > 1 ? esc(h.xlit) + ' ' : '') + 'to ' + esc(opts.boxName) + '</button>').join('') : '') +
    '<button type="button" class="yw-il">🔤 Interlinear</button>' +
    '<button type="button" class="yw-open">📖 Open in Word study</button></div></div>';
  return html;
}

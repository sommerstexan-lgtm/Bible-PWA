// ---------- A Hebrew (or Greek) word's meaning, written into the note it stands over (v8.58.0) ----------
// In Word study "H819 'ashmah" stood beside "In X", right over the X note. A tap on a meaning only kept it with the word, at the top of the window;
// a second button there wrote it in whichever box the cursor was last in, with the word's name ("trespassed") for what the verse says ("trespass").
// Now: tap the word, tap the meaning, and it is in that note. No page in here but the card. Guarded by checks/verse-meaning-browser.js.

/** “trespass” (Hebrew 'ashmah, H819) means here: guilt. */
export function meaningLine({ word, sid, xlit, text, own }) {
  const w = String(word || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  return '“' + w + '”' + (sid ? ' (' + (String(sid)[0] === 'G' ? 'Greek' : 'Hebrew') + ' ' + (xlit ? xlit + ', ' : '') + sid + ')' : '') + ' means here' + (own ? ' (in my words)' : '') + ': ' + String(text).replace(/[.;,\s]+$/, '') + '.';
}
/** Where the line goes in a note: over the line this same word has there already (its meaning is changed, never said twice); else where the
 *  cursor is (after the word it is in); else at the start. Returns { from, to, ins }. */
export function meaningPlace(note, line, sid, caret) {
  const t = String(note || '');
  if (sid) {
    const m = new RegExp('“[^”\\n]*” \\((?:Hebrew|Greek) [^)\\n]*\\b' + sid + '\\) means here(?: \\(in my words\\))?: [^.\\n]*\\.?').exec(t);
    if (m) return { from: m.index, to: m.index + m[0].length, ins: line, changed: true };
  }
  let at = Number.isFinite(caret) ? Math.max(0, Math.min(t.length, caret)) : 0;
  while (at > 0 && at < t.length && /[\w’']/.test(t[at - 1]) && /[\w’']/.test(t[at])) at++;
  return { from: at, to: at, ins: (at && !/\s/.test(t[at - 1]) ? ' ' : '') + line + (at < t.length && !/\s/.test(t[at]) ? ' ' : ''), changed: false };
}
/** o: { sid, g: { lemma, xlit, pron, pos }, senses, word, refs: 'Ezra 10:10', to: 'the X note', has: the meaning the note has now, more: html, esc } */
export function meaningCard(o) {
  const { esc, sid, g, senses, word, refs, to } = o, heb = String(sid)[0] !== 'G';
  return '<div class="ws-ed-lexcard vm-card" data-sid="' + esc(sid) + '"><div class="ws-ed-lex-head">' +
      (g.lemma ? '<span class="ws-ed-lex-lemma" lang="' + (heb ? 'he' : 'el') + '" dir="' + (heb ? 'rtl' : 'ltr') + '">' + esc(g.lemma) + '</span>' : '') +
      '<span class="ws-ed-lex-name"><b>' + esc(g.xlit || sid) + '</b>' + (g.pron ? ' <span class="ws-ed-lex-say">say “' + esc(g.pron) + '”</span>' : '') + '</span>' +
      '<button type="button" class="ws-ed-lex-x" aria-label="Close the definition">×</button></div>' +
    '<p class="vm-h">This is “<b>' + esc(word) + '</b>” in ' + esc(refs) + '. ' + (senses.length ? 'Tap the meaning that fits, and it is written in <b>' + esc(to) + '</b>:' : 'No definition is kept on this device for it. Write it in your own words:') + '</p>' +
    senses.map((t) => '<button type="button" class="vm-add' + (o.has === t ? ' ws-on' : '') + '" data-sid="' + esc(sid) + '" data-sense="' + esc(t) + '"><span class="vm-plus">' + (o.has === t ? '✓ In your note' : '＋ Add') + '</span> ' + esc(t) + '</button>').join('') +
    '<div class="ws-ed-lex-ownrow"><input type="text" class="vm-own" placeholder="Or write the meaning in your own words" aria-label="The meaning in your own words"><button type="button" class="vm-ownok" data-sid="' + esc(sid) + '">＋ Add</button></div>' +
    (o.more || '') + '</div>';
}

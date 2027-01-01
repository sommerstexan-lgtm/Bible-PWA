// The window of a verse's note (v8.59.0). The owner writes one key point per verse from it, and could not see the verse, nor
// the box without scrolling: "so I can stay focused". So: the verse, the question, the box, the verse before and after. All
// else the note can do (range, pictures, linked verses, the chapter's summary, print, copy) is under "More for this note".
// Only the markup is here; openNote in app.js saves and wires it, by the same ids as before.
import { copyVerse, copyNote } from './copy-button.js';
import { guide, guideHtml, POINT_SAY } from './box-guide.js';
export const POINT_Q = POINT_SAY;

// o: { ref: 'Ezra 10:9', key, n, verse, steps, words, covers, listen, prev, next, shared, map, text, range, images, linked, open }
//   verse: the KJV words (your colors are laid over them by the painter: data-vkey); steps: study-plan.js's row; words: it has the Hebrew or Greek
export function verseNoteHtml(o, esc) {
  const go = (v, side) => '<button type="button" class="vn-go" data-vn-go="' + (v || '') + '"' + (v ? '' : ' disabled') + '>' +
    (side === 'prev' ? '‹ ' : '') + (v ? 'Verse ' + v : side === 'prev' ? 'First verse' : 'Last verse') + (side === 'next' && v ? ' ›' : '') + '</button>';
  return `
    <div class="panel vn-panel cp-in">
      <div class="vn-head">
        <h2>${esc(o.ref)}</h2>
        ${o.steps || '<span class="vn-fill"></span>'}
        <button type="button" class="close" aria-label="Close">×</button>
      </div>
      <p id="note-mode" class="vn-mode"${o.shared ? '' : ' hidden'}>Shared note — edits apply to all linked verses.</p>
      ${o.verse ? '<p class="vn-verse' + (o.verse.length > 215 ? ' vn-long' : '') + '" data-vkey="' + esc(o.key) + '">' + copyVerse() + esc(o.verse) + '</p>' : ''}
      ${o.covers ? '<p class="vn-covers">This note covers ' + esc(o.covers) + '.</p>' : ''}
      <div class="vn-colors" hidden></div>
      <div class="vn-qrow"><div class="vn-q">${guideHtml(guide.verse({ ref: o.ref, label: o.label, half: o.half }), 'note-text', esc)}</div>
        ${o.listen || ''}${o.words ? '<button type="button" class="vn-il">🔤 Interlinear</button>' : ''}</div>
      <textarea class="note-input" id="note-text" placeholder="Write here, or leave it empty" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${esc(o.text)}</textarea>
      <div class="vn-gap"><span id="note-autosave" class="note-autosave" aria-live="polite">Saves by itself</span>${copyNote()}${o.other && o.other.text ? '<button type="button" class="vn-other" data-vn-go="' + esc(o.other.stop) + '" title="Go to verse ' + esc(o.other.stop) + '">You wrote in ' + esc(o.other.stop) + ': <b>' + esc(o.other.text.replace(/\s+/g, ' ')) + '</b> ›</button>' : o.words ? '<span class="vn-tip">Tap a word for its meaning. Select words to color.</span>' : ''}</div>
      <div class="vn-rep" hidden></div>
      <div class="vn-nav${o.all ? ' has-all' : ''}">
        ${go(o.prev, 'prev')}
        ${o.all ? '<button type="button" class="vn-all" title="Every verse of the chapter with your note beside it, on one page">☰ All verses</button>' : ''}
        <button type="button" id="save-note">Done</button>
        ${o.steps && !o.next ? '<button type="button" class="vn-go" data-sp="end">Verses done ›</button>' : go(o.next, 'next')}
      </div>
      ${o.map ? '<button type="button" id="note-show-map" class="vn-wide">Show map</button>' : ''}
      <details class="vn-more"${o.open ? ' open' : ''}>
        <summary>More for this note <span>pictures, linked verses, range, print</span></summary>
        <button type="button" class="insert-verses-btn" data-for="note-text">📋 Insert verses</button>
        <label class="vn-lab" for="note-range">Range (optional — blank while researching)</label>
        <input type="text" id="note-range" class="search-box" placeholder="17:1 or 17:1-2" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${esc(o.range)}">
        ${o.images}
        <div class="vn-links">
          <strong>Linked verses</strong>
          <div id="linked-list">${o.linked}</div>
          <label class="vn-lab" for="link-refs">Add verse references (e.g. gen.1.3 or Genesis 1:3 — one per line)</label>
          <textarea id="link-refs" rows="3" placeholder="gen.1.3&#10;Genesis 1:5"></textarea>
          <button type="button" id="add-links" class="vn-wide">Add links</button>
        </div>
        <button type="button" id="note-chapter-summary" class="hop-gold vn-wide">Chapter summary</button>
        <button type="button" id="note-print-chapter" class="vn-wide">Print this chapter’s notes</button>
        <button type="button" id="note-copy-chapter" class="vn-wide">Copy this chapter’s notes</button>
        ${o.shared ? `<button type="button" id="unlink-this" class="vn-wide vn-danger">Unlink this verse from shared note</button>
        <button type="button" id="delete-shared" class="vn-wide vn-danger">Delete shared note entirely</button>` : ''}
      </details>
    </div>
  `;
}

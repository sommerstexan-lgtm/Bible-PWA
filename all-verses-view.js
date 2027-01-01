// The window of every verse and its note on one page (v8.76.0). The owner, going back over Nehemiah 3 one verse at a time: "when many verses
// have to be gone through having to tap one at a time is a pain … There must be a much better method". So: scroll, write in any of them,
// Tab for the next, a number for any verse. The notes are the same ones; openAllVerses in app.js reads and saves them. Guarded by checks/all-verses-browser.js.
import { copyVerse, copyNote } from './copy-button.js';
import { POINT_SAY } from './box-guide.js';

/** o: { title, row, rows: [{ stop: '21' or '11a', n, half, key, label, text, note }] } */
export function allVersesHtml(o, esc) {
  return '<div class="panel ss-panel av-panel" role="dialog" aria-label="' + esc(o.title) + '"><div class="ss-head"><h2>' + esc(o.title) + '</h2>' + o.row + '<button type="button" class="close" aria-label="Close">×</button></div>' +
    '<p class="av-say">' + esc(POINT_SAY.replace('in this verse', 'in each verse')) + '</p>' +
    '<nav class="av-nums" aria-label="Go to a verse">' + o.rows.map((r) => '<button type="button" data-go="' + r.stop + '" class="' + (r.note.trim() ? 'is-done' : '') + '" aria-label="Verse ' + r.stop + (r.note.trim() ? ', written' : ', no note') + '">' + r.stop + '</button>').join('') + '</nav>' +
    '<div class="av-list">' + o.rows.map((r) => '<div class="av-row" data-stop="' + r.stop + '"><div class="av-left"><button type="button" class="av-one" tabindex="-1" title="Open verse ' + r.stop + ' by itself">' + r.stop + '</button><p class="vn-verse" data-vkey="' + esc(r.key) + '">' + copyVerse(r.stop) + esc(r.text) + '</p></div>' +
      '<div class="av-right cp-in"><textarea class="av-text" data-vk="' + esc(r.key) + '" data-half="' + r.half + '" rows="1" spellcheck="true" aria-label="Your note on verse ' + r.stop + (r.label ? ', in section ' + esc(r.label) : '') + '" placeholder="Verse ' + r.stop + ': write here, or leave it empty">' + esc(r.note) + '</textarea><div class="av-gap">' + copyNote('your note on verse ' + r.stop) + '</div></div></div>').join('') + '</div>' +
    '<div class="ss-nav"><button type="button" class="ss-prev">One verse at a time</button><button type="button" class="av-back" hidden></button><p class="tf-status"><span class="ss-say" role="status">Saves by itself</span> <span class="av-tip">· Tab: the next verse. A blank one is fine.</span></p><button type="button" class="ss-next">Verses done ›</button></div></div>';
}

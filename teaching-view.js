// The Teaching point step (v8.64.0): what he found on the left, two boxes on the right. On Ezra 10 he wrote what scripture says, took it for the
// teaching point and never wrote the lesson: "perhaps we really need 2 text boxes to be completed and better messaging". So: 1. What does
// scripture say? 2. What do we learn from it? They are kept as one text (s.teaching.text), the lesson first as in his finished studies, then
// "What scripture says: …", so notes, the story page, Check and backups go on as before. app.js opens and saves (openTeachingBoxes).
import { copyNote } from './copy-button.js';
import { versesHtml } from './section-view.js';
import { guide, guideHtml } from './box-guide.js';
const has = (t) => !!String(t || '').trim();
const MARK = 'What scripture says: ';
/** The one text → the two boxes. A text from before (no mark) is all lesson: nothing of it is moved or guessed at. */
export function splitTeaching(text) {
  const t = String(text || ''), m = /(^|\n)[ \t]*What scripture says:[ \t]*/.exec(t);
  return m ? { learn: t.slice(0, m.index).trim(), says: t.slice(m.index + m[0].length).trim() } : { learn: t, says: '' };
}
export const joinTeaching = ({ says, learn }) => (has(says) ? (has(learn) ? learn.trim() + '\n\n' : '') + MARK + says.trim() : learn);
/** What scripture says is written, and not yet what we learn. */
export const halfTeaching = (text) => { const b = splitTeaching(text); return has(b.says) && !has(b.learn); };
export const sayTeaching = (b) => (has(b.learn) ? (has(b.says) ? 'Both are written.' : /\d+:\d+/.test(b.learn) ? 'The teaching point is written.' : 'The lesson is written. The verses that show it go in the first box.') : has(b.says) ? 'You have what scripture says. Now write what we learn from it.' : 'Start with what scripture says. The lesson comes from it.');

/** The left column, two tabs: Verses (chapter-verses.js fills .cq), and what he found: { tab, pairs: [{ id, name, text }], sections: [{ id, name, text }], all: show every section }. id: the stop in Sections. */
export function foundHtml(f, esc) {
  const item = (x) => '<div class="tf-item' + (x.center ? ' tf-center' : '') + ' cp-in"><p><b>' + esc(x.name) + '</b> <span class="cp-t">' + esc(x.text) + '</span></p><button type="button" class="tf-use" data-id="' + x.id + '">＋ Use it</button><button type="button" class="tf-change" data-id="' + x.id + '">Change it</button>' + copyNote(esc(x.name)) + '<div class="tf-verses">' + (x.scripture || []).map((p) => '<h4>What ' + esc(p.ref) + ' says</h4>' + versesHtml(p.rows, esc)).join('') + '</div></div>';
  const list = f.all ? f.sections : f.pairs.concat(f.sections.filter((x) => x.center));
  const shown = list.filter((x) => has(x.text)), n = f.sections.filter((x) => has(x.text)).length;
  const tab = (id, name) => '<button type="button" role="tab" class="tf-tab" data-tab="' + id + '" aria-selected="' + ((f.tab || 'found') === id) + '">' + name + '</button>';
  const head = '<div class="ss-lh"><div class="tf-tabs" role="tablist">' + tab('found', 'What you found') + tab('verses', 'Verses') + '</div>';
  if (f.tab === 'verses') return head + '</div><div class="tf-list cq"></div>';
  return head + (n ? '<button type="button" class="tf-swap">' + (f.all ? 'Show the pairs' : 'Show every section') + '</button>' : '') + '</div><div class="tf-list">' +
    (shown.length ? shown.map(item).join('') : n ? '<p class="tf-none">No pair is written yet.</p>' : '<p class="tf-none">Nothing is written in Sections yet.</p><button type="button" class="tf-go">Go to Sections ›</button>') + '</div>';
}
/** o: { title, row, found, says, learn, say, prev, point } */
export const teachingHtml = (o, esc) => '<div class="panel ss-panel tf-panel" role="dialog" aria-label="' + esc(o.title) + '"><div class="ss-head"><h2>' + esc(o.title) + '</h2>' + o.row + '<button type="button" class="close" aria-label="Close">×</button></div>' +
  '<div class="ss-body"><div class="ss-left">' + o.found + '</div><div class="ss-right">' +
  '<div class="ss-q">' + guideHtml(guide.says(), 'tf-says', esc) + '</div><textarea class="tf-text tf-says" id="tf-says" data-f="says" spellcheck="true" placeholder="Write here">' + esc(o.says) + '</textarea><div class="tf-gap"></div>' +
  '<div class="ss-q">' + guideHtml(guide.learn(), 'tf-learn', esc) + '</div><textarea class="tf-text tf-learn" id="tf-learn" data-f="learn" spellcheck="true" placeholder="Write here">' + esc(o.learn) + '</textarea><div class="tf-gap"><span class="ss-say" role="status">Saves by itself</span></div></div></div>' +
  '<div class="ss-nav"><button type="button" class="ss-prev">' + esc(o.prev) + '</button><div class="tf-also">' + (o.point ? '<button type="button" class="tf-point">The chapter’s point in 2 sentences ›</button>' : '') + '<button type="button" class="tf-full">Everything you wrote, with the verses ›</button></div><p class="tf-status" role="status">' + esc(o.say) + '</p><button type="button" class="ss-next">Wrap up ›</button></div></div>';

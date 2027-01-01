// Chapter points (v8.84.0): what the owner learned from each chapter, in order, to read before the next one. It read only the older, optional
// "point in 2 sentences", so Nehemiah 1-6, whose lessons are in the Teaching point step, never showed. pointOf takes either one.
// No page in it but the HTML; openChapterPoints in app.js opens it. Guarded by checks/chapter-points-browser.js.
import { splitTeaching } from './teaching-view.js';
const has = (t) => !!String(t || '').trim();

/** What a chapter's study says: { text, kind: 'point' | 'lesson' | '', more, moreName }. The short point he wrote for this list comes first; else the lesson.
 *  Half a teaching point (only what scripture says) is no lesson: text is '' and it stands under "no point yet". */
export function pointOf({ point, teaching }) {
  const b = splitTeaching(teaching), p = String(point || '').trim(), learn = b.learn.trim(), says = b.says.trim();
  if (p) return { text: p, kind: 'point', more: learn && learn !== p ? String(teaching).trim() : says, moreName: learn && learn !== p ? 'Your teaching point' : 'What scripture says' };
  return { text: learn, kind: learn ? 'lesson' : '', more: learn ? says : '', moreName: 'What scripture says' };
}
/** The books that have a point, in the order given: [{ id, name, n }]. */
export function booksOf(list) {
  const out = [];
  list.forEach((x) => { if (!has(x.text)) return; const b = out.find((y) => y.id === x.bookId); if (b) b.n++; else out.push({ id: x.bookId, name: x.book, n: 1 }); });
  return out;
}
/** What to show: o = { book: '' for all, q }. rows have a point; without: outlined chapters with none (never while searching). */
export function pick(list, o) {
  const words = String(o.q || '').trim().toLowerCase().split(/\s+/).filter(Boolean), mine = list.filter((x) => !o.book || x.bookId === o.book);
  return { rows: mine.filter((x) => has(x.text) && words.every((w) => [x.name, x.title, x.text, x.more].join(' ').toLowerCase().includes(w))), without: words.length ? [] : mine.filter((x) => !has(x.text)) };
}
export const pointsHtml = (o, esc) => '<div class="panel ss-panel cpl-panel" role="dialog" aria-label="Chapter points"><div class="ss-head"><h2>📌 Chapter points</h2>' +
  '<input type="search" class="cpl-q" placeholder="Search your points" aria-label="Search your points" value="' + esc(o.q || '') + '"><button type="button" class="close" aria-label="Close">×</button></div>' +
  '<nav class="cpl-books" aria-label="Book"></nav><div class="cpl-list" tabindex="0"></div></div>';
export const booksHtml = (books, at, esc) => (books.length > 1 ? [{ id: '', name: 'All', n: books.reduce((n, b) => n + b.n, 0) }].concat(books) : books)
  .map((b) => '<button type="button" data-book="' + esc(b.id) + '" aria-pressed="' + (b.id === at || books.length === 1) + '">' + esc(b.name) + ' <small>' + b.n + '</small></button>').join('');
export function listHtml(list, o, esc) {
  const { rows, without } = pick(list, o), id = (x) => ' data-b="' + esc(x.bookId) + '" data-c="' + x.chapter + '"';
  let last = '';
  return rows.map((x) => {
    const h = !o.book && x.bookId !== last ? '<h3>' + esc(x.book) + '</h3>' : '';
    last = x.bookId;
    return h + '<section class="cpl-row"' + id(x) + '><div class="cpl-head"><h4>' + esc(x.name) + (x.title ? ' <span>' + esc(x.title) + '</span>' : '') + '</h4>' +
      '<button type="button" class="cpl-edit">Edit</button><button type="button" class="cpl-study">Open the study ›</button></div><p class="cpl-text">' + esc(x.text) + '</p>' +
      (has(x.more) ? '<details class="cpl-more"><summary>' + esc(x.moreName) + '</summary><p>' + esc(x.more) + '</p></details>' : '') + '</section>';
  }).join('') + (rows.length ? '' : '<p class="cpl-none">' + (has(o.q) ? 'None of your points has those words.' : 'No points yet. What you write in step 7, Teaching point, is gathered here.') + '</p>') +
    (without.length ? '<p class="cpl-without">Outlined, with no point yet: ' + without.map((x) => '<button type="button" class="cpl-write"' + id(x) + '>' + esc(x.name) + '</button>').join('') + '</p>' : '');
}

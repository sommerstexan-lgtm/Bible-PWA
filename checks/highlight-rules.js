// Check: the code rules that keep highlighting working.
//
// Each rule here is a mistake that once broke highlighting (or the color tray), written down so it
// cannot come back unnoticed. Run:  node checks/highlight-rules.js   (exit code 1 when a rule breaks)
//
//  1. Highlights are saved only through hlSet(). It saves, then repaints every place the verse is
//     shown (Chapter study, Shape, Word study, clips, search results). A direct
//     storage.setHighlights() saves without repainting, so the colors go missing elsewhere.
//  2. A redraw of the chapter you are on keeps your place. renderChapter(book, chapter) with no
//     options scrolls to verse 1; only startup, imports and opening a new book may do that.
//  3. renderChapter treats preserveScroll: true as "where I am now" (it used to mean the top).
//  4. The status message lets taps through (pointer-events: none) and moves to the top while the
//     color tray is open. It once sat on Keep / Clear / Done and swallowed every tap.
//  5. The painter still covers every place verses are shown, and the main page's own verses.
//  6. Saved word marks and highlights move with corrected KJV wording (kjvFixMoveMarks).
//  7. The verse-number tap still uses all its sources: its own rules, your structure's quoted words
//     (with word forms), and your word study / Shape words.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const kw = fs.readFileSync(path.join(root, 'key-words.js'), 'utf8');
const lines = app.split('\n');
const bad = [];
const fail = (rule, msg) => bad.push('Rule ' + rule + ': ' + msg);

// 1
lines.forEach((l, i) => {
  if (!/storage\.setHighlights\(/.test(l)) return;
  const fn = lines.slice(Math.max(0, i - 3), i).join('\n');
  if (/async function hlSet\(/.test(fn)) return;
  fail(1, 'app.js:' + (i + 1) + ' saves highlights without hlSet(): ' + l.trim().slice(0, 120));
});
if (!/async function hlSet\(key, ranges\)[\s\S]{0,400}hlSchedule\(\)/.test(app)) fail(1, 'hlSet() no longer repaints (hlSchedule).');

// 2: these redraws may go to the top: startup, after imports, after a book is removed or chosen.
const TOP_OK = [/renderShell\(\);/, /startTestamentImport/, /deleteBook\(/, /imported\.length/, /const last = /, /currentChapter = 1;/, /currentChapter = last\.chapter/];
lines.forEach((l, i) => {
  if (!/renderChapter\(currentBookId, currentChapter\)/.test(l)) return;
  const before = lines.slice(Math.max(0, i - 12), i).join('\n');
  if (TOP_OK.some((re) => re.test(before))) return;
  fail(2, 'app.js:' + (i + 1) + ' redraws the chapter without keeping your place (add { preserveScroll: main.scrollTop }).');
});

// 3
if (!/opts\.preserveScroll === true[\s\S]{0,200}preserveScroll: m0 \? m0\.scrollTop : 0/.test(app)) fail(3, 'renderChapter no longer turns preserveScroll: true into the current position.');

// 4
if (!/\.app-status-toast\s*\{\s*pointer-events:\s*none;?\s*\}/.test(css)) fail(4, 'styles.css: .app-status-toast must have pointer-events: none.');
if (!/body\.color-tray-open \.app-status-toast\s*\{[^}]*top:/.test(css)) fail(4, 'styles.css: with the color tray open the status message must sit at the top.');

// 5
const blocks = (app.match(/const HL_BLOCKS = '([^']+)'/) || [])[1] || '';
for (const sel of ['.gfx-v', '.cm-verses', '.gd-verses p', '.rep-text', '.vsc-clip', '.shape-card-text', '[data-vkey]']) {
  if (!blocks.includes(sel)) fail(5, 'HL_BLOCKS lost ' + sel + ' (highlights would stop showing there).');
}
const own = (app.match(/const HL_OWN = '([^']+)'/) || [])[1] || '';
for (const sel of ['#main .verse[data-key] > .verse-text', '.cs-verse-text']) {
  if (!own.includes(sel)) fail(5, 'HL_OWN lost ' + sel + ' (Studied outlines would stop showing there).');
}
if (!/new MutationObserver\([^)]*\)[\s\S]{0,300}document\.body/.test(app.slice(app.indexOf('const HL_BLOCKS')))) fail(5, 'The painter no longer watches the page for new verses.');

// 6
if (!/function kjvFixMoveMarks\(/.test(app) || !/kjvFixMoveMarks\(/.test(app.replace(/function kjvFixMoveMarks\(/, ''))) fail(6, 'kjvFixMoveMarks is gone or never called.');

// 7
const tap = (app.match(/async function openVerseSuggestions\(key\) \{[\s\S]*?\n\}/) || [''])[0];
if (!/analyze\.suggestWordSpans\(/.test(tap)) fail(7, 'the tap no longer uses its own rules (suggestWordSpans).');
if (!/structureKeyWordSpans\(/.test(tap)) fail(7, 'the tap no longer uses your structure words.');
if (!/studiedSpansFor\(/.test(tap)) fail(7, 'the tap no longer lists your word study / Shape words.');
if (!/findInVerse\(v\.text, \{ text: q, forms: true \}\)/.test(kw)) fail(7, 'structure words no longer match other forms (build → building).');
if (!/id="color-tray-finish"/.test(app)) fail(7, 'a verse with only studied words has no Done button.');

if (bad.length) {
  console.log('Highlighting rules broken:');
  bad.forEach((b) => console.log('  ' + b));
  process.exit(1);
}
console.log('ok: highlighting code rules hold (saving, repainting, keeping your place, the tray, all tap sources)');

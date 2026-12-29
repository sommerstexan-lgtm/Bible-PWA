// Check: the study rules that keep your work from going missing or being split.
//
//  1. One word, one entry. Shape, Word study, the key-word finder, the color tray's Studied chip and
//     every other place that keeps a word write to the same word study list. Each must look for the
//     same word (same English stem / phrase / Hebrew number) kept for the same place first, and open
//     that entry instead of adding a second copy with empty notes.
//  2. What still needs writing is shown where you study: Shape's "Your writing here" lists each
//     section's Main point and the pair's In one sentence (the boxes Guided used to remind you of),
//     and opens the box in its place with Back to Shape.
//  3. Still to write (Chapter study and Shape) lists everything not yet written (notes of words
//     you kept, never a place with no key words, Main points, In one sentence, the teaching point), most important first: the
//     center, the whole chapter's words, the outer frame, the pairs inward, then words not yet sorted,
//     the teaching point last. Go opens the box in its place with Back to list.
//
// Run:  node checks/study-rules.js     (exit code 1 when a rule breaks)
const fs = require('fs');
const path = require('path');

const lines = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').split('\n');
const app = lines.join('\n');
const bad = [];

// 1. Every new word study entry has a same-word check in the 20 lines before it.
const SAME = /wsSameMatch\(|seen\.has\(|x\.strong === id|\.strong === id/;
lines.forEach((l, i) => {
  if (!/kind: 'ws'/.test(l) || /filter\(|\.kind === 'ws'|kind !== 'ws'/.test(l)) return;
  const before = lines.slice(Math.max(0, i - 20), i + 1).join('\n');
  if (!SAME.test(before)) bad.push('Rule 1: app.js:' + (i + 1) + ' adds a word to word study without checking it is already kept there.');
});

// 2.
if (!/const shapeWriteStrip = async \(host, labels\)/.test(app)) bad.push('Rule 2: Shape no longer has "Your writing here" (shapeWriteStrip).');
if (!/shapeWriteStrip\(cmp\.querySelector\('\.shape-write'\)/.test(app)) bad.push('Rule 2: Shape no longer shows "Your writing here" for the pair or section on screen.');
const strip = (app.match(/const shapeWriteStrip = async[\s\S]*?\n {2}\};/) || [''])[0];
if (!/'Main point'/.test(strip) || !/'In one sentence'/.test(strip)) bad.push('Rule 2: "Your writing here" must list Main point and In one sentence.');
// v8.42.4: the Chapter study it writes in comes from ensureChapterStudyFor, so it works however Shape was opened.
if (!/const sov = await ensureChapterStudyFor\(book\.id, chapterNum\)/.test(strip) || !/gdcGo\(sov, \{ go: r\.go, back:[\s\S]{0,200}backLabel: '← Back to Shape'/.test(strip)) bad.push('Rule 2: "Your writing here" must open the box (Chapter study from ensureChapterStudyFor) with ← Back to Shape.');

// 3.
const stw = (app.match(/async function stwList\(ctx\)[\s\S]*?\n\}/) || [''])[0];
if (!stw) bad.push('Rule 3: Still to write is gone (stwList).');
else {
  if (!/u\.center\) return \{ tier: 'center', rank: 0 \}/.test(stw) || !/tier: 'chapter', rank: 1/.test(stw) || !/k === 0 \? 'frame' : 'pair', rank: 2 \+/.test(stw))
    bad.push('Rule 3: Still to write must rank the center first, then the whole chapter, the outer frame and the pairs inward.');
  // v8.68.0: a word kept with nothing written is finished as it is (☆ Keep as a key word asks for nothing).
  if (/rows\.push\(\{ kind: 'word'/.test(stw)) bad.push('Rule 3: Still to write must not list a key word: none is ever a thing to do.');
  if (!/kind: 'tp', id: 'tp', tier: 'tp', rank: 1000/.test(stw)) bad.push('Rule 3: the teaching point is listed, last.');
  if (!/STW_STEP\.main/.test(stw) || !/STW_STEP\.sentence/.test(stw)) bad.push('Rule 3: Still to write must list Main points and In one sentence, not only word notes.');
  // v8.65.0: the other way round since Dec 29, 2026: the owner decided that no key word is ever asked for (none is fine).
  if (/kind: 'keep'|none kept yet/.test(stw)) bad.push('Rule 3: Still to write must not ask for key words: a chapter can be finished with none.');
  if (!/a\.rank - b\.rank \|\| a\.step - b\.step \|\| b\.secs - a\.secs \|\| b\.hits - a\.hits/.test(stw)) bad.push('Rule 3: in each place: key words, notes, Main point, In one sentence; words in more sections and used more often first.');
}
if (!/backLabel: '← Back to Still to write'/.test(app) || !/openWordStudyGuide\(overlay, Object\.assign\(\{ id: r\.it\.e\.id, label: lab, why: !lab \}, back\)\)/.test(app) || !/gdcGo\(overlay, Object\.assign\(\{ go: r\.go \}, back\)\)/.test(app))
  bad.push('Rule 3: Go in Still to write must open the box in its place, with ← Back to Still to write.');
if (!/id="cs-stw-btn"|'cs-stw-btn'/.test(app) || !/class="shape-stw"/.test(app)) bad.push('Rule 3: the Still to write button must be in Chapter study and in Shape.');

if (bad.length) {
  console.log('Study rules broken:');
  bad.forEach((b) => console.log('  ' + b));
  process.exit(1);
}
console.log('ok: one word, one word study entry (every way of keeping checks first); Shape shows what still needs writing; Still to write lists all your writing, most important first');

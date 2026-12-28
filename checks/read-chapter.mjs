// Check: a whole chapter goes out in one question, and Claude's answer is read as it is really pasted (v8.56.0, read-chapter.js).
// Run: node checks/read-chapter.mjs. Examples are made up on Ezra 4.
import path from 'path';
import { fileURLToPath } from 'url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { readPrompt, parseAnswer, placeOf, putAt } = await import(path.join(dir, 'read-chapter.js'));
let bad = 0; const check = (ok, m) => { if (!ok) { bad++; console.log('READ: ' + m); } };
const boxes = [
  { where: 'A — Main point', about: 'A (Ezra 4:1–3)', text: 'The adversaries asked to help, and Haggai refused them (Ezra 4:3).' },
  { where: 'Key word “build” — in A', about: 'A (Ezra 4:1–3)', text: 'They said "Let us build with you" (Ezra 4:2). They wanted to to build.' },
  { where: 'Teaching point', about: '', text: 'God’s work was stopped for ever by the king.' }];
// 1. Every box goes out, with its number and its verses
const q = readPrompt({ name: 'Ezra 4', verses: [{ ref: 'Ezra 4:1', text: 'Now when the adversaries' }], boxes });
check(boxes.every((b, i) => q.includes('[BOX ' + (i + 1) + '] ' + b.where) && q.includes(b.text)), '1: a box is not in the question');
check(/about A \(Ezra 4:1–3\)/.test(q) && /Ezra 4:1 Now when/.test(q), '1: the verses are not in the question');
// 2. The answer: from the code block, as formatted text, with Windows line ends; more than one line in a part; quotation marks inside
const A = `READ: Ezra 4

BOX: 1
WRONG: Haggai refused them
RIGHT: Zerubbabel, Jeshua and the chief of the fathers refused them
WHY: Ezra 4:3 names who answered.
VERSES: Ezra 4:3

BOX: 2
WRONG: They said "Let us build with you" (Ezra 4:2). They wanted to to build.
RIGHT: They said "Let us build with you: for we seek your God, as ye do" (Ezra 4:2).
They wanted to build.
WHY: “To” stood there twice.
VERSES:

BOX: 3
WRONG: for ever
RIGHT: DELETE
WHY: It was until the second year of Darius.
VERSES: Ezra 4:24

CORRECTIONS: 3`;
const shapes = { plain: A, block: 'Here it is:\n```text\n' + A + '\n```\nDone.', bold: A.replace(/^([A-Z]+):/gm, '**$1:**'), windows: A.replace(/\n/g, '\r\n'), ruled: A.replace(/\n\nBOX/g, '\n\n---\n\nBOX'), listed: A.replace(/^([A-Z]+):/gm, '- $1:') };
for (const [n, t] of Object.entries(shapes)) {
  const a = parseAnswer(t);
  check(a.name === 'Ezra 4' && a.said === 3 && a.fixes.length === 3 && !a.broken, '2: ' + n + ' is read as ' + JSON.stringify(a).slice(0, 300));
  check(a.fixes[1] && /do" \(Ezra 4:2\)\.\nThey wanted to build\.$/.test(a.fixes[1].text) && a.fixes[1].verses === '', '2: ' + n + ', a part of two lines: ' + JSON.stringify(a.fixes[1]));
  check(a.fixes[2] && a.fixes[2].text === '', '2: ' + n + ', DELETE is not taken as such');
}
check(parseAnswer(q).question, '2: the question itself, pasted back, is not known');
check(parseAnswer('READ: Ezra 4\nCORRECTIONS: 0').said === 0, '2: nothing to correct is not read');
check(parseAnswer('Your note is lovely.').fixes.length === 0 && parseAnswer('Your note is lovely.').said === null, '2: an answer in another form');
const cut = parseAnswer(A.slice(0, A.indexOf('WHY: It was'))); check(cut.said === null, '2: an answer cut short is not noticed');
check(parseAnswer('BOX: 1\nWRONG: Haggai\nWHY: x').broken === 1, '2: a correction with no RIGHT is guessed at');
// 3. Each goes to its one place, and only there
const fixes = parseAnswer(A).fixes.map((f) => Object.assign(f, { where: boxes[f.box - 1].where }));
const put = fixes.map((f) => { const p = placeOf(boxes, f, 'Ezra 4'); return p.span ? putAt(p.b.text, p.span, p.text) : p.why; });
check(put[0] === 'The adversaries asked to help, and Zerubbabel, Jeshua and the chief of the fathers refused them (Ezra 4:3).', '3: ' + put[0]);
check(put[2] === 'God’s work was stopped by the king.', '3: words taken out leave: ' + put[2]);
const P = (find, where, text = 'x') => placeOf(boxes, { find, text, where }, 'Ezra 4');
check(P('build', 'Key word “build” — in A').why === 'many', '3: words that stand there twice are changed anyway');
check(P('nowhere at all', 'A — Main point').why === 'none', '3: words that are not there');
check(P('stopped for ever', 'A — Main point').b === boxes[2], '3: a wrong box number is not put right');
check(P('God\'s work was stopped', 'Teaching point').span, '3: another apostrophe is not seen as the same');
check(P('"Haggai refused them"', 'A — Main point', '"They refused them"').text === 'They refused them', '3: marks Claude put round both are put into the box');
if (bad) { console.log(bad + ' problem(s)'); process.exit(1); }
console.log('ok: every box goes out for reading, an answer is read however it was pasted, and each correction goes to its one place or nowhere');

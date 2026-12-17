// Guided counts must say where they come from. Run: node checks/guided-counts.js
// Rule 1: a section's or part's "Words" question is answered by word notes (qDone). Every status
// that counts qDone must add byWordsNote(...), so a word note never seems to answer a box you
// never wrote in.
// Rule 2: one action per line (GDC_ONE_ACTION), and a step ticked by hand keeps its count
// ("ticked done"), so a ✓ never reads as all written.
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'app.js'), 'utf8').split('\n');
const bad = [];
src.forEach((line, i) => {
  if (!/qDone\(/.test(line) || /const qDone =|byWordsNote/.test(line)) return;
  // the status built from this count must be within the next 6 lines and carry byWordsNote
  const near = src.slice(i, i + 7).join('\n');
  if (/status:|stages\.push\(/.test(near) && !/byWordsNote|note: byWords/.test(near)) bad.push(i + 1);
});
if (!/const GDC_ONE_ACTION = true/.test(src.join('\n'))) bad.push('GDC_ONE_ACTION is off: Guided must keep one action per line');
if (!/ticked done/.test(src.join('\n'))) bad.push('"ticked done" missing: a hand tick must keep its count');
if (bad.length) { console.log('Guided count without its source at app.js lines: ' + bad.join(', ')); process.exit(1); }
console.log('ok: every Guided count says where it comes from');

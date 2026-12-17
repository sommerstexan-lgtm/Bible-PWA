// Check: no word finding or counting on whole verses.
//
// A section can hold half a verse (B′ 5b). sectionVerses() returns whole verses: right for showing
// verses, wrong for finding words, because it counts the other section's half too (spirit, in 5a,
// was asked for in 5b). Word finding and counting must use sectionVersesExact().
//
// This flags any sectionVerses( call that has a word-finding function within a few lines of it.
// Run:  node checks/half-verses.js     (exit code 1 when something is flagged)
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'app.js');
const lines = fs.readFileSync(file, 'utf8').split('\n');
const WORDS = /\b(wsFind|echoWords|repeatedWords|sharedPhrases|wshIdsIn|strongsHitsIn|markEchoWord|markEchoPhrase|markStrongsIn|wsWhere)\s*\(/;
const AROUND = 3;
const bad = [];
lines.forEach((line, i) => {
  if (!/\bsectionVerses\(/.test(line) || /function sectionVerses\(/.test(line)) return;
  // The one place sectionVersesExact itself reads whole verses.
  if (/const vs = sectionVerses\(book, chapterNum, range\);/.test(line)) return;
  // One verse by its number, to show it in full (Word study's "▸ v. 5"): whole is right.
  if (/sectionVerses\([^)]*String\(n\)\)/.test(line)) return;
  const near = lines.slice(Math.max(0, i - AROUND), i + AROUND + 1).join('\n');
  if (WORDS.test(near)) bad.push((i + 1) + ': ' + line.trim().slice(0, 140));
});
if (bad.length) {
  console.log('Whole verses used near word finding (use sectionVersesExact):');
  bad.forEach((b) => console.log('  app.js:' + b));
  process.exit(1);
}
console.log('ok: no word finding on whole verses');

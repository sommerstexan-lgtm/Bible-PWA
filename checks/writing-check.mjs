// Check your writing, on real writing. Run: node checks/writing-check.mjs
// 1. A whole study as it was written (checks/fixtures/ezra-1-note.txt, corrected): nothing may be
//    reported as a mistake. A false alarm here is a bug, not a matter of taste.
// 2. Planted mistakes (checks/fixtures/mistakes.txt): each must be found, as what it is.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rc = await import(path.join(dir, 'ref-check.js'));
const bible = await import(path.join(dir, 'bible.js'));
const map = new Map();
const lower = new Map(), freq = new Map();
for (const f of ['kjv-ot.json', 'kjv-nt.json']) for (const b of JSON.parse(fs.readFileSync(path.join(dir, f))).books) for (const c of b.chapters) for (const v of c.verses) {
  map.set(b.id + '.' + c.number + '.' + v.number, v.text);
  for (const w of (v.text.match(/[A-Za-z][A-Za-z']*[A-Za-z]|[A-Za-z]/g) || [])) { const k = w.toLowerCase(); if (!lower.has(k) || w === k) lower.set(k, w); freq.set(k, (freq.get(k) || 0) + 1); }
}
const all = [...map.entries()];
const ctx = { books: bible.CANONICAL_BOOKS, bookId: 'ezr', bookName: 'Ezra', chapter: 1, getText: async (k) => map.get(k) ?? null,
  allVerses: async () => all, numberHits: bible.kjvNumberHits, vocab: { lower, freq }, ok: new Set(),
  english: new Set(fs.readFileSync(path.join(dir, 'english-words.txt'), 'utf8').split('\n').filter(Boolean)) };
let bad = 0;
// 1. no false alarms, box by box (each line is one box, as Guided writes them) and as one note
const note = fs.readFileSync(path.join(dir, 'checks/fixtures/ezra-1-note.txt'), 'utf8');
for (const [name, texts] of [['each line', note.split('\n')], ['whole note', [note]]]) {
  for (const t of texts) {
    const res = await rc.checkAll(t, ctx);
    for (const i of res.issues.filter((x) => x.severity === 'error' && !(name === 'whole note' && x.kind === 'unfinished'))) {
      bad++; console.log('FALSE ALARM (' + name + '): ' + i.kind + ': ' + i.msg + '\n    in: ' + t.slice(Math.max(0, i.at - 60), i.at + 60).replace(/\n/g, ' ⏎ '));
    }
  }
}
// 2. every planted mistake found
for (const line of fs.readFileSync(path.join(dir, 'checks/fixtures/mistakes.txt'), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [kind, ...rest] = line.split(' | ');
  const t = rest.join(' | ');
  const res = await rc.checkAll(t, ctx);
  if (!res.issues.some((x) => x.severity === 'error' && x.kind === kind.trim())) { bad++; console.log('MISSED ' + kind + ': ' + t + '\n    found: ' + (res.issues.map((x) => x.kind + ': ' + x.msg).join(' | ') || 'nothing')); }
}
if (bad) { console.log(bad + ' problem(s)'); process.exit(1); }
console.log('ok: no false alarms on a whole study, and every planted mistake found');

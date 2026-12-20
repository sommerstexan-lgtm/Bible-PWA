// Check: the verse-number tap's suggestions, over every verse of the KJV.
//
//  - Every suggested span sits inside its verse, starts and ends on whole words, overlaps no other
//    span, and has a reason (the tray shows it).
//  - Structure words find their other forms ("build" finds building, builded) and never part of a
//    word ("king" never paints "kingdom").
//  - The suggestions match the saved snapshot (checks/fixtures/highlight-golden.json). Any change
//    is listed verse by verse. When a change is meant (a new rule, a corrected verse), look at the
//    list, then save the new snapshot:  node checks/highlight-engine.mjs --update
//
// Run:  node checks/highlight-engine.mjs     (exit code 1 when something is wrong)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const analyze = await import(path.join(root, 'analyze.js'));
const kw = await import(path.join(root, 'key-words.js'));
const goldenFile = path.join(here, 'fixtures', 'highlight-golden.json');
const update = process.argv.includes('--update');

const bad = [];
const now = {};
const isW = (c) => /[A-Za-z']/.test(c || '');
let verses = 0, spans = 0;
for (const f of ['kjv-ot.json', 'kjv-nt.json']) {
  const d = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
  for (const bk of (d.books || d)) for (const ch of bk.chapters) for (const v of ch.verses) {
    const n = v.number ?? v.verse;
    const key = bk.id + '.' + ch.number + '.' + n;
    const t = v.text;
    verses++;
    const sp = analyze.suggestWordSpans(t, { bookId: bk.id, chapter: ch.number, verse: n });
    let last = -1;
    for (const s of sp) {
      spans++;
      const where = key + ' "' + t.slice(s.start, s.end) + '"';
      if (!(s.start >= 0 && s.end <= t.length && s.end > s.start)) bad.push('outside its verse: ' + where);
      if (isW(t[s.start - 1]) || isW(t[s.end]) || !isW(t[s.start]) || !isW(t[s.end - 1])) bad.push('not on whole words: ' + where + ' in "' + t.slice(Math.max(0, s.start - 10), s.end + 10) + '"');
      if (s.start < last) bad.push('overlaps another span: ' + where);
      if (!s.reason || !s.colorId) bad.push('no reason or color: ' + where);
      last = Math.max(last, s.end);
    }
    if (sp.length) now[key] = sp.map((s) => s.start + '-' + s.end + ':' + s.colorId).join(',');
  }
}

// Structure words: word forms, whole words only.
const vs = [
  { number: 1, text: 'and troubled them in building, and builded the walls' },
  { number: 2, text: 'the kingdom of the king and the kings of Persia' }
];
const found = (q) => (kw.structurePhrases('note: "' + q + '"', vs)[0] || { places: [] }).places.map((p) => vs[p.v - 1].text.slice(p.start, p.end));
const b = found('build');
if (!(b.includes('building') && b.includes('builded'))) bad.push('structure word "build" no longer finds building and builded (found: ' + b.join(', ') + ')');
const k = found('king');
if (k.some((w) => /kingdom/i.test(w)) || !k.includes('king') || !k.includes('kings')) bad.push('structure word "king" should find king and kings, never kingdom (found: ' + k.join(', ') + ')');

if (update) {
  fs.writeFileSync(goldenFile, JSON.stringify(now));
  console.log('saved snapshot: ' + Object.keys(now).length + ' verses with suggestions');
} else if (!fs.existsSync(goldenFile)) {
  bad.push('no snapshot yet: run  node checks/highlight-engine.mjs --update');
} else {
  const was = JSON.parse(fs.readFileSync(goldenFile, 'utf8'));
  const diff = [];
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
    if ((was[key] || '') !== (now[key] || '')) diff.push(key + ': was [' + (was[key] || 'nothing') + '] now [' + (now[key] || 'nothing') + ']');
  }
  if (diff.length) {
    bad.push(diff.length + ' verses suggest differently from the snapshot (if meant, run with --update):');
    diff.slice(0, 40).forEach((d) => bad.push('  ' + d));
    if (diff.length > 40) bad.push('  … and ' + (diff.length - 40) + ' more');
  }
}

if (bad.length) {
  console.log('Verse-number tap suggestions:');
  bad.slice(0, 80).forEach((x) => console.log('  ' + x));
  process.exit(1);
}
console.log('ok: ' + spans + ' suggestions in ' + verses + ' verses: on whole words, no overlaps, same as the snapshot; structure words find their forms');

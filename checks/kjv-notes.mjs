// Check: verses in his notes that are not the KJV are found, with the KJV beside them, and his own writing is not (v8.87.0, kjv-notes.js).
// Run:  node checks/kjv-notes.mjs   (exit code 1 when wrong)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { notKjvFinder, findAll } = await import(path.join(dir, 'kjv-notes.js'));
const books = ['kjv-ot.json', 'kjv-nt.json'].flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).books), web = JSON.parse(fs.readFileSync(path.join(dir, 'not-kjv-7.json'), 'utf8')), F = notKjvFinder(books, web);
let bad = 0; const no = (m) => { bad++; console.log('  ' + m); };
const T = (k) => { const [b, c, v] = k.split('.'); return books.find((x) => x.id === b).chapters.find((x) => +x.number === +c).verses.find((x) => +x.number === +v).text.replace(/[.,;:]$/, ''); };
// another translation's words → the verse they are
const EX = 'You shall put in the breastplate of judgment the Urim and the Thummim; and they shall be on Aaron’s heart, when he goes in before Yahweh. Aaron shall bear the judgment of the children of Israel on his heart before Yahweh continually.';
const LV = 'He placed the breastplate on him. He put the Urim and Thummim in the breastplate.';
for (const [t, own, want, ref] of [
  ['"' + EX + '" Exodus 28:30', '', T('exo.28.30') + '.', 'Exodus 28:30'], ['"' + LV + '" Leviticus 8:8.', '', T('lev.8.8') + '.', 'Leviticus 8:8'],
  ['Exodus 28:30 ' + EX, '', T('exo.28.30') + '.', 'Exodus 28:30'], [EX, '', T('exo.28.30') + '.', 'Exodus 28:30'], ['See here: "' + LV + '"', '', T('lev.8.8') + '.', 'Leviticus 8:8'],
  ['He made all things: "In the beginning, God created the heavens and the earth" (Genesis 1:1).', '', 'In the beginning God created the heaven and the earth', 'Genesis 1:1'],
  ['It says "the righteous will live by his faith".', 'hab.2.4', 'the just shall live by his faith', 'Habakkuk 2:4'],
  ['We read "when he goes in before Yahweh" (Exodus 28:30).', '', 'when he goeth in before the Lord', 'Exodus 28:30']]) {
  const r = F.look(t, own); if (r.length !== 1 || r[0].right !== want || r[0].ref !== ref) no('not found right: ' + t.slice(0, 70) + ' → ' + JSON.stringify(r));
  else if (F.look(t.replace(r[0].wrong, r[0].right), own).length) no('found again once it is the KJV: ' + t.slice(0, 70));
}
// every 40th verse of the other translation is found as itself; nothing of the KJV's is
{ let n = 0, miss = 0, off = 0, k = 0; for (const b of books) for (const c of b.chapters) for (const v of c.verses) { if (k++ % 40) continue; if (F.look('"' + v.text + '"', '').length) no('the KJV is called wrong: ' + b.name + ' ' + c.number + ':' + v.number); const o = (web[b.id] || [])[c.number - 1]; if (!o || !o[v.number - 1]) continue; const t = o[v.number - 1].replace(/"/g, ''), ref = b.name + ' ' + c.number + ':' + v.number, r = F.look('"' + t + '" (' + ref + ')', ''); n++; if (!r.length) miss++; else if (r[0].ref !== ref || r[0].right.replace(/[.?!,;:]+$/, '') !== v.text.replace(/[.?!,;:]+$/, '')) { off++; if (process.env.SHOW) console.log(ref, r[0]); } }
  console.log('  ' + n + ' verses: ' + miss + ' not found (short, or the same in the KJV), ' + off + ' otherwise'); if (miss > n * 0.12 || off > n * 0.03) no('too many are missed or not as the KJV has them'); }
// right writing, and the finished studies: nothing is said
for (const t of ['"' + T('exo.28.30') + '" (Exodus 28:30).', '"and they shall be upon Aaron’s heart" (Exodus 28:30)', 'God tells Aaron to carry the judgment of Israel on his heart whenever he goes in (Exodus 28:30).', 'Abraham believed God, and God counted it to him as righteousness (Genesis 15:6).', '"The just shall live by faith" (Romans 1:17).', 'The Lord said to Moses that he should speak to the people.', '"Go and tell Rehoboam, the house of Judah and the tribe of Benjamin" (1 Kings 12:23)', 'Go and tell Rehoboam, the house of Judah and the tribe of Benjamin']) { const r = F.look(t, ''); if (r.length) no('right writing is called wrong: ' + t + ' → ' + JSON.stringify(r)); }
const N = path.join(dir, 'studies', 'notes');
for (const f of fs.readdirSync(N)) { const r = F.look(fs.readFileSync(path.join(N, f), 'utf8'), ''); if (r.length) no(f + ': ' + JSON.stringify(r.slice(0, 3))); }
{ const r = findAll([{ rec: { key: 'x', text: '"' + LV + '"' }, place: 'A' }, { rec: { structure: { elements: [{ answers: ['', 'So "' + LV + '" it is'] }] } }, place: 'B' }], F); if (r.length !== 1 || r[0].where.join() !== 'A,B') no('the same words in two places: ' + JSON.stringify(r)); }
if (bad) { console.log(bad + ' problem(s)'); process.exit(1); }
console.log('ok: verses that are not the KJV are found in notes, with the KJV beside them, and his own writing is left alone');

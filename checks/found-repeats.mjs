// Check: the names and phrases a section shares with its partner, repeats, or shares with the chapter (v8.77.0, found-repeats.js).
//  The owner's own list for Nehemiah 1-3 and Ezra 10, line for line, then what must never be listed. Run: node checks/found-repeats.mjs
import { repeatsOf, whereSay } from '../verse-repeats.js';
import fs from 'fs';
import { findRepeats, sharedWords, whereOf, searchVerses, namesOf, fold, DIFFERENT, NOT_BOTH } from '../found-repeats.js';
const R = new URL('../', import.meta.url), bad = [], check = (ok, m) => { if (!ok) bad.push(m); };
const books = ['kjv-ot.json', 'kjv-nt.json'].flatMap((f) => JSON.parse(fs.readFileSync(new URL(f, R))).books), small = new Map(), count = new Map();
books.forEach((b) => b.chapters.forEach((c) => c.verses.forEach((v) => (v.text.match(/[A-Za-z][A-Za-z']*[A-Za-z]|[A-Za-z]/g) || []).forEach((w) => { const k = w.toLowerCase(), f = fold(w); if (!small.has(k) || w === k) small.set(k, w); count.set(f, (count.get(f) || 0) + 1); }))));
const rare = (k) => count.get(k) || 0;
/** ranges: 'A 1-2, B 3-12 …' (whole verses) */
const chapter = (id, c, ranges) => {
  const S = ranges.split(', ').map((r) => { const m = /^(\S+) (\d+)(?:-(\d+))?$/.exec(r); return { l: m[1], a: +m[2], b: +(m[3] || m[2]) }; });
  const verses = books.find((b) => b.id === id).chapters[c - 1].verses.map((v) => ({ number: +v.number, text: v.text, stop: String(v.number), at: (S.find((s) => +v.number >= s.a && +v.number <= s.b) || {}).l || '' }));
  const base = { isName: namesOf(verses, small), rare, chapter: verses }, of = (l) => verses.filter((v) => v.at === l);
  const both = (a, b) => findRepeats({ mine: of(a), other: of(b), ...base });
  const words = (a, b) => sharedWords({ mine: of(a), other: of(b), ...base }, both(a, b));
  return { verses, both, words, inside: (l) => findRepeats({ mine: of(l), ...base }), elsewhere: (l, p) => findRepeats({ mine: of(l), other: verses.filter((v) => v.at !== l), skip: new Set(p ? both(l, p).map((x) => x.key) : []), ...base }) };
};
const line = (x, l) => x.text + ' · ' + whereOf(x.hits, l).map((w) => w.at + ' ' + w.stops.map((s) => 'v' + s).join(', ')).join(' · ') + (x.check ? ' · ' + x.check : '');
const has = (what, list, l, wanted) => wanted.forEach((w) => check(list.some((x) => line(x, l) === w), what + ': not there: ' + w + '\n      there: ' + list.map((x) => line(x, l)).join('\n             ')));

const n3 = chapter('neh', 3, 'A 1-2, B 3-12, X 13-15, B′ 16-31, A′ 32'), bb = n3.both('B', 'B′');
has('Nehemiah 3, B and B′', bb, 'B', ['Meremoth the son of Urijah · B v4 · B′ v21', 'Meshullam the son of Berechiah · B v4 · B′ v30', 'the Tekoites · B v5 · B′ v27', 'the ruler of the half part of · B v9, v12 · B′ v16, v17, v18',
  'over against his house · B v10 · B′ v28, v29', 'the other piece / another piece · B v11 · B′ v19, v20, v21, v24, v27, v30', "goldsmiths / goldsmith's · B v8 · B′ v31", 'Zadok · B v4 · B′ v29 · ' + DIFFERENT, 'Hashub · B v11 · B′ v23 · ' + NOT_BOTH]);
check(bb.every((x, i) => !x.check || bb.slice(i).every((y) => y.check)), 'a name to check stands before a clear match');
check(bb.findIndex((x) => x.kind === 'phrase') > bb.findIndex((x) => x.text === 'the Tekoites'), 'a phrase stands before the names');
has('Nehemiah 3, B′ and B', n3.both('B′', 'B'), 'B′', ['Meremoth the son of Urijah · B′ v21 · B v4', 'another piece / the other piece · B′ v19, v20, v21, v24, v27, v30 · B v11']);
has('Nehemiah 3, A and A′', n3.both('A', 'A′'), 'A', ['the sheep gate · A v1 · A′ v32']);
has('Nehemiah 3, inside B', n3.inside('B'), 'B', ['next unto them repaired · B v4, v7, v9, v10']);
has('Nehemiah 3, X elsewhere', n3.elsewhere('X'), 'X', ['set up the doors thereof, the locks thereof, and the bars thereof · X v13, v14, v15 · B v3, v6']);
check(!n3.elsewhere('B', 'B′').some((x) => bb.some((y) => y.key === x.key)), 'elsewhere repeats what "Found in both" has');
// What must not be listed
const every = ['A', 'B', 'X', 'B′', 'A′'].flatMap((l) => n3.inside(l).concat(n3.elsewhere(l))).concat(bb).map((x) => x.text.toLowerCase());
['and the tower', 'the tower', 'and next', 'next unto him', 'next unto them', 'over against', 'the son of', 'gate repaired', 'repaired another', 'urijah', 'half part', 'the wall'].forEach((w) => check(!every.includes(w), 'a weak phrase is listed: ' + w));
check(!every.some((w) => /same person|echo|contrast|inclusion|clarity|framing/.test(w)), 'it explains');
const at = (t) => searchVerses(n3.verses, t).map((h) => h.v.at + h.v.number).join();
check(at('sheep gate') === 'A1,A′32', 'search “sheep gate”: ' + at('sheep gate')); check(at('the goldsmith') === 'B8,B′31,A′32', 'search “the goldsmith”: ' + at('the goldsmith')); check(at('another piece') === 'B11,B′19,B′20,B′21,B′24,B′27,B′30', 'search “another piece”: ' + at('another piece')); check(at('camel') === '' && at('...') === '', 'search finds what is not there');

has('Nehemiah 1, X elsewhere', chapter('neh', 1, 'A 1-4, B 5-6, C 7, X 8-9, C′ 10, B′ 11').elsewhere('X'), 'X', ['thou commandedst thy servant Moses · X v8 · C v7']);
has('Nehemiah 2, X elsewhere', chapter('neh', 2, 'A 1-8, B 9-10, X 11-16, A′ 17-18, B′ 19-20').elsewhere('X'), 'X', ['consumed with fire · X v13 · A v3']);
const wives = chapter('ezr', 10, 'A 1-4, B 5-8, C 9, X 10-12, C′ 13-14, B′ 15-17, A′ 18-44').elsewhere('X').find((x) => x.text === 'taken strange wives');
check(wives && wives.hits.map((h) => h.v.number).join() === '2,10,14,17,18,44', 'Ezra 10, X elsewhere: “taken strange wives” ' + (wives ? wives.hits.map((h) => h.v.number) : 'is not there'));
// v8.79.0: Nehemiah 4, B and B′ said "none", though both have "our God" and "fight". The single words are a list of their own, without everyday words, names, or what is listed already.
const n4 = chapter('neh', 4, 'A 1-6, B 7-9, C 10-13, X 14, C′ 15-18, B′ 19-20, A′ 21-23');
has('Nehemiah 4, B and B′', n4.both('B', 'B′'), 'B', ['our God · B v9 · B′ v20']);
has('Nehemiah 4, words in B and B′', n4.words('B', 'B′'), 'B', ['fight · B v8 · B′ v20', 'walls / wall · B v7 · B′ v19']); has('Nehemiah 4, words in B′ and B', n4.words('B′', 'B'), 'B′', ['fight · B′ v20 · B v8']);
const w3 = n3.words('B', 'B′').map((x) => x.key); ['said', 'day', 'son', 'next', 'goldsmith', 'zadok', 'tekoite', 'other', 'piece'].forEach((w) => check(!w3.includes(w), 'Nehemiah 3: listed among the words: ' + w)); check(w3[w3.length - 1] === 'repaired', 'Nehemiah 3: “repaired”, in most of its verses, is not last: ' + w3);
// A verse whose halves could not be told apart stands in two sections: it is not found in both for that. Half verses keep to their half.
const v6 = { number: 6, text: 'confess the sins of the children of Israel', stop: '6' }, o = { isName: namesOf([v6], small), rare, chapter: [v6] };
check(!findRepeats({ mine: [{ ...v6, at: 'B' }], other: [{ ...v6, at: 'C' }], ...o }).length && !sharedWords({ mine: [{ ...v6, at: 'B' }], other: [{ ...v6, at: 'C' }], ...o }, []).length, 'one verse in two sections is counted as a repeat');
// Every chapter of these books, any two halves: no error, no name with a father shown as sure when the fathers differ, and quick.
const t0 = Date.now(); let slow = 0;
['neh', 'ezr', 'gen', 'mat', 'psa'].forEach((id) => books.find((b) => b.id === id).chapters.forEach((c) => {
  const n = c.verses.length, h = Math.max(1, Math.floor(n / 2)), t = Date.now(), x = chapter(id, c.number, 'A 1-' + h + ', A′ ' + Math.min(n, h + 1) + '-' + n), l = x.both('A', 'A′');
  slow = Math.max(slow, Date.now() - t);
  l.forEach((y) => { if (y.kind === 'person' && new Set(y.hits.map((q) => fold(q.r.text.slice(q.s, q.e).match(/(\w+)$/)[1]))).size > 1) bad.push(id + ' ' + c.number + ': two fathers in one line: ' + line(y, 'A')); if (y.hits.some((q) => !q.r.text.slice(q.s, q.e).trim())) bad.push(id + ' ' + c.number + ': an empty match'); });
}));
check(slow < 1500, 'slow: ' + slow + ' ms for one chapter');
// v8.82.0: the line under a verse's note (verse-repeats.js): Nehemiah 5
const line5 = (n, half = '', cut = 0, vs = books.find((b) => b.id === 'neh').chapters[4].verses) => repeatsOf({ verses: vs, n, half, cut, isName: namesOf(vs, small), rare }).map((x) => x.text + ' ' + whereSay(x.hits, 5));
const l1 = line5(1); ['cry 5:6', 'brethren 5:5, 7, 8, 10, 14'].forEach((w) => check(l1.includes(w), 'under Nehemiah 5:1: not there: ' + w + ' (' + l1.join('; ') + ')')); check(!l1.some((x) => /^(great|people) /.test(x)), 'under Nehemiah 5:1: an everyday word: ' + l1.join('; '));
check(line5(9).includes('fear 5:15') && line5(14)[0] === 'the bread of the governor 5:18' && line5(18).includes('bondage 5:5') && !line5(5).some((x) => /^daughters /.test(x)), 'under Nehemiah 5:5, 9, 14, 18: ' + [5, 9, 14, 18].map((n) => line5(n).join('; ')).join(' | '));
const t5 = books.find((b) => b.id === 'neh').chapters[4].verses[8].text, cut5 = t5.indexOf('ought'); check(!line5(9, 'a', cut5).some((x) => /fear/.test(x)) && line5(9, 'b', cut5).includes('fear 5:15') && !line5(9, 'b', cut5).some((x) => /^good/.test(x)), 'half of a verse has the other half’s words');
check(repeatsOf({ verses: books.find((b) => b.id === 'neh').chapters[4].verses, n: 9, half: 'b', cut: cut5, isName: () => false, rare }).every((x) => x.here.length && x.here.every(([a, b]) => a >= cut5 && /^[A-Za-z]/.test(t5.slice(a, b)))), 'the word’s place in his own verse is wrong');
const h5 = repeatsOf({ verses: books.find((b) => b.id === 'neh').chapters[4].verses, n: 1, half: '', cut: 0, isName: () => false, rare }); check(h5.every((x) => x.hits.every((h) => h.n !== 1 && h.spans.every(([a, b]) => /^[A-Za-z]/.test(books.find((q) => q.id === 'neh').chapters[4].verses[h.n - 1].text.slice(a, b))))), 'a verse is listed under itself, or a place is wrong');
if (bad.length) { console.log('Found repeats:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
console.log('ok: every line the owner listed is found with its verses, weak phrases are not, and no two fathers are one');

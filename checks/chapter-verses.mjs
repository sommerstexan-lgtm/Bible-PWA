// Check: the chapter's verses beside the teaching point (v8.81.0, chapter-verses.js): which have his words, which he has already, and how one is put in. Run: node checks/chapter-verses.mjs
import fs from 'fs';
import { inBox, withWords, chosen, quoteAt } from '../chapter-verses.js';
const bad = [], check = (ok, m) => { if (!ok) bad.push(m); };
const rowsOf = (id, c) => JSON.parse(fs.readFileSync(new URL('../kjv-ot.json', import.meta.url))).books.find((b) => b.id === id).chapters[c - 1].verses.map((v) => ({ v: Number(v.number), text: v.text }));
const rows = rowsOf('neh', 4), t = (n) => rows[n - 1].text, nums = (w, skip) => withWords(w, rows, skip).map((x) => x.row.v);
// a point like his of Dec 31: enemies, conspire, remember, guard
const own = 'Enemies will conspire against us. When we remember the Lord he will help, and guard us.', got = nums(own);
[8, 11, 14, 15, 22].forEach((n) => check(got.includes(n), 'not offered for his words: 4:' + n + ' (' + got + ')')); check(!got.includes(3) && got.length < 12, 'too many: ' + got);
const v14 = withWords(own, rows).find((x) => x.row.v === 14); check(v14.spans.some(([a, b]) => t(14).slice(a, b) === 'remember'), 'the word is not marked');
check(!nums('').length && !nums('We are the and of it.').length && !nums('Camels.').length, 'offered for nothing');
check(!nums('"Be not ye afraid of them: remember the Lord" (Nehemiah 4:14).').length, 'what he quotes is taken for his own words');
// what is in the box already
const has = (w) => [...inBox(w, 4, rows)].sort((a, b) => a - b).join();
check(has('See (Nehemiah 4:8; 4:19-20) and Nehemiah 3:5.') === '8,19,20', 'named: ' + has('See (Nehemiah 4:8; 4:19-20) and Nehemiah 3:5.'));
check(has('"And conspired all of them together to come and to fight against Jerusalem, and to hinder it", " And I looked, and rose up"') === '8,14', 'quoted with no verse: ' + has('"And conspired all of them together to come and to fight against Jerusalem, and to hinder it", " And I looked, and rose up"')); check(has('"the wall"') === '', 'two words are taken for a verse'); check(!nums(own, inBox('(Nehemiah 4:14)', 4, rows)).includes(14), 'offered again');
// the words he chose: whole words, as the verse has them
check(chosen(t(14), 'emember the Lord, which is great and terr') === 'remember the Lord, which is great and terrible' && chosen(t(14), '14 And I looked') === 'And I looked' && chosen(t(14), 'not in it') === '' && chosen(t(14), '') === '', 'the words he chose');
// put in
const q = (value, at, text) => { const x = quoteAt(value, at, text, 'Nehemiah 4:14'); return x.value.slice(0, x.at) + '|' + x.value.slice(x.at); };
check(q('', 0, 'remember the Lord,') === '"remember the Lord" (Nehemiah 4:14).|', 'empty box: ' + q('', 0, 'remember the Lord,'));
check(q('He said', 7, t(9)) === 'He said "Nevertheless we made our prayer unto our God, and set a watch against them day and night, because of them" (Nehemiah 4:14).|', 'at the end: ' + q('He said', 7, t(9)));
check(q('He said and they built.', 7, 'fear not') === 'He said "fear not" (Nehemiah 4:14)| and they built.', 'in a sentence: ' + q('He said and they built.', 7, 'fear not'));
check(q('One. Two.', 4, 'fear not') === 'One. "fear not" (Nehemiah 4:14).| Two.', 'between two: ' + q('One. Two.', 4, 'fear not')); check(/“fear not”/.test(q('“A” ', 4, 'fear not')), 'his curly marks are not kept'); check(/will they revive the stones|burned\?"/.test(q('', 0, t(2))), 'a question loses its mark');
if (bad.length) { console.log('The chapter’s verses:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
console.log('ok: the chapter’s verses with his words are found, those he has are known, and a quotation goes in with its verse');

// Check: what is underlined as his question in a note, and what never is (v8.90.0, question-lines.js).
// Run:  node checks/question-lines.mjs   (exit code 1 when wrong)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { questionsOf } from '../question-lines.js';
let bad = 0;
const is = (text, want) => { const got = questionsOf(text).map(([a, b]) => text.slice(a, b)); if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log('  ' + text + '\n     underlined ' + JSON.stringify(got) + '\n     not        ' + JSON.stringify(want)); } };
// His way of writing, from what he showed (Nehemiah 8)
is('who makes up this congregation? "all the congregation of them that were come again out of the captivity" (Nehemiah 8:17) what did they do "made booths, and sat under the booths" (Nehemiah 8:17) how long since the last time this was done? "for since the days of Jeshua the son of Nun unto that day" (Nehemiah 8:17) how did this make the people feel? "there was very great gladness" (Nehemiah 8:17) The people who had returned from captivity made booths for themselves, something not done for a very long time and they were very happy because of it.',
  ['who makes up this congregation?', 'what did they do', 'how long since the last time this was done?', 'how did this make the people feel?']);
is('Who is doing what "Ezra the priest brought the law before the congregation" why did he do that "all that could hear with understanding," when did he do that "upon the first day of the seventh month" why is that day important?', ['Who is doing what', 'why did he do that', 'when did he do that', 'why is that day important?']);
is('Who is doing what? the people "the people went forth, and brought them" What are the people doing? "made themselves booths" what is a booth? It\'s a shelter made from tree branches (booths (Nehemiah 8:16): Hebrew cukkah (סֻכָּה, sook-kaw\', Strong\'s H5521), ‘thicket, covert, booth’.) where did they setup their booths "upon the roof of his house" why is it important to know about the building of booths?',
  ['Who is doing what?', 'What are the people doing?', 'what is a booth?', 'where did they setup their booths', 'why is it important to know about the building of booths?']);
is('Who is talking "all the people gathered themselves together as one man" (Nehemiah 8:1) where "into the street that was before the water gate;" (Nehemiah 8:1) to who "Ezra the scribe" about what "the book of the law of Moses" (Nehemiah 8:1)', ['Who is talking', 'where', 'to who', 'about what']);
// each on its own line; still typing the quotation; curly marks
is('Who spoke?\n"Ezra" (Nehemiah 8:2)\nwhat did he bring\n"the law"', ['Who spoke?']); is('what did they do "made boo', ['what did they do']); is('what did they do “made booths” (Nehemiah 8:17)', ['what did they do']);
is('The people made booths why is that important?', ['why is that important?']); is('Still open — Will Cyrus go to Jerusalem?', ['Will Cyrus go to Jerusalem?']); is('They wept. Did they obey? Yes.', ['Did they obey?']); is('Who came (Nehemiah 8:13)? "the chief of the fathers"', []);
// never: Scripture that asks, and what only begins like a question
is('God asked him "Where art thou?" (Genesis 3:9) and he hid.', []); is('He said, "Who told thee that thou wast naked?" (Genesis 3:11)', []);
is('When the people heard the law "all the people wept" (Nehemiah 8:9).', []); is('What God had commanded "they found written" (Nehemiah 8:14).', []); is('Ezra, who read the law, "opened the book" (Nehemiah 8:5).', []); is('How the people answered: "Amen, Amen" (Nehemiah 8:6).', []);
is('the enemies (Ezra 6:11) who try to "destroy this house of God".', []); is('the remnant "to escape" (Ezra 9:8) who "have not separated themselves"', []); is('the king, to which "Zerubbabel" answered', []);
is('When they were asked who commanded them, they answered, "We are the servants"', []); is('Who brought the law "Ezra the priest"', ['Who brought the law']);
is('This is what they did. They made booths.', []); is('', []); is('?', []);
// Whole studies, written as statements: nothing in them that has no "?" is a question
let n = 0;
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'studies');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((f) => { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(json|txt|md)$/.test(f.name)) { const texts = []; if (/json$/.test(f.name)) JSON.stringify(JSON.parse(fs.readFileSync(p, 'utf8')), (k, v) => { if (typeof v === 'string' && v.length > 40) texts.push(v); return v; }); else texts.push(fs.readFileSync(p, 'utf8'));
  texts.forEach((t) => questionsOf(t).forEach(([a, b]) => { n++; if (!/\?$/.test(t.slice(a, b))) { bad++; console.log('  ' + f.name + ': ' + t.slice(a, b + 30)); } else if (process.env.LOG) console.log(f.name, t.slice(a, b)); })); } });
walk(dir);
if (bad) { console.log('questions in notes: ' + bad + ' wrong'); process.exit(1); }
console.log('ok: his questions are found, with "?" and without; Scripture that asks, and statements, never (' + n + ' with "?" in the whole studies)');

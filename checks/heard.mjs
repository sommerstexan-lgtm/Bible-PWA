// Check: “Is it so?” compares what was heard with what is written (heard.js, v8.73.0). Run: node checks/heard.mjs
// It must find the verse, say truly what is the same, different or left out, and never find a verse for what is not in the KJV.
import fs from 'fs';
import { hearing, refsOf } from '../heard.js';
import { CANONICAL_BOOKS } from '../bible.js';
const vs = [];
for (const f of ['kjv-ot.json', 'kjv-nt.json']) JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url))).books.forEach((b) => b.chapters.forEach((c) => c.verses.forEach((v) => vs.push([b.id + '.' + c.number + '.' + v.number, v.text]))));
const H = hearing(vs), T = new Map(vs), bad = [], NAMES = CANONICAL_BOOKS.map((b) => b.name);
const show = (t, r) => '“' + t + '”: ' + (r.pieces.map((p) => p.say + ' ' + p.verses.map((v) => v.key)).join(' + ') || 'not found');
const want = (n, t, ...say) => { const r = H.check(t), got = r.pieces.map((p) => p.say + ' ' + p.verses[0].key); if (got.join(' + ') !== say.join(' + ')) bad.push(n + ' ' + show(t, r) + ', not ' + say.join(' + ')); return r; };
const out = (p) => p.verses.flatMap((v) => v.marks.filter((m) => m[2] === 'out').map((m) => T.get(v.key).slice(m[0], m[1])));
const not = (t, p) => p.heard.filter((m) => m[2] === 'not').map((m) => t.slice(m[0], m[1]));
// 1. What people say, and what is written.
let r = want(1, 'money is the root of all evil', 'cut 1ti.6.10'); if (out(r.pieces[0]).join() !== 'the love of') bad.push('1 left out of 1 Timothy 6:10: ' + out(r.pieces[0]));
r = want(1, 'all things work together for good', 'cut rom.8.28'); if (!out(r.pieces[0]).includes('to them that love God')) bad.push('1 left out of Romans 8:28: ' + out(r.pieces[0]));
r = want(1, 'the truth shall set you free', 'close jhn.8.32'); if (out(r.pieces[0]).join() !== 'make' || not('the truth shall set you free', r.pieces[0]).join() !== 'set') bad.push('1 John 8:32: ' + JSON.stringify(r.pieces[0]));
for (const [t, ...s] of [
  ['the love of money is the root of all evil', 'same 1ti.6.10'], ['God so loved the world that he gave his only begotten Son', 'same jhn.3.16'], ['Jesus wept', 'same jhn.11.35'], ['judge not', 'same mat.7.1'], ['Judge not lest you be judged', 'close mat.7.1'],
  ['For God so loved the world that he gave his one and only Son, that whoever believes in him shall not perish but have eternal life', 'close jhn.3.16'], ['pride goes before a fall', 'close pro.16.18'], ['be still and know that I am God', 'same psa.46.10'],
  ['I can do all things through Christ who strengthens me', 'newer php.4.13'], ['no weapon formed against you shall prosper', 'close isa.54.17'], ['the Lord is my shepherd I shall not want', 'same psa.23.1'], ['by grace are ye saved', 'cut eph.2.8'], ['I am that I am', 'same exo.3.14'],
  ['there is no God', 'same psa.14.1'], ['trust in the Lord with all your heart and lean not on your own understanding', 'close pro.3.5'], ['without vision the people perish', 'close pro.29.18'], ['a soft answer turns away wrath', 'newer pro.15.1'], ['God loves a cheerful giver', 'newer 2co.9.7'],
  ['the joy of the Lord is my strength', 'close neh.8.10'], ['If God is for us, who can be against us?', 'close rom.8.31'], ['let he who is without sin cast the first stone', 'close jhn.8.7'], ['the spirit is willing but the flesh is weak', 'close mat.26.41'], ['draw near to God and he will draw near to you', 'close jas.4.8'],
  ['by his stripes we are healed', 'close isa.53.5'], ['confess your sins one to another', 'close jas.5.16'], ['the Lord giveth and the Lord taketh away', 'close job.1.21'], ['vengeance is mine says the Lord', 'close rom.12.19'], ['The Bible says that God loves a cheerful giver', 'newer 2co.9.7'],
  ['I heard someone say "the wages of sin is death"', 'same rom.6.23'], ['all have sinned and come short of the glory of God, for the wages of sin is death', 'same rom.3.23', 'same rom.6.23'], ['In the beginning God created the heaven and the earth. In the beginning was the Word', 'same gen.1.1', 'same jhn.1.1'],
  ['women should keep silent in the churches', 'close 1co.14.34'], ['wives submit to your husbands', 'close eph.5.22'], ['the prayer of a righteous man is powerful and effective', 'close jas.5.16'], ['study to show yourself approved', 'cut 2ti.2.15'], ['Paul said to the centurion and to the soldiers, Except these abide in the ship, ye cannot be saved.', 'same act.27.31'],
  ['The Lord will never leave you nor forsake you', 'close heb.13.5'], ['Cast your cares upon him because he cares for you', 'close 1pe.5.7'], ['God is not a man that he should lie', 'same num.23.19'],
  ['Remember, I beseech thee, the word that thou commandedst thy servant Moses', 'same neh.1.8']
]) want(1, t, ...s);
r = want(1, 'he is like a tree growing by the rivers of water', 'close psa.1.3'); if (not('he is like a tree growing by the rivers of water', r.pieces[0]).join() !== 'is,growing' || out(r.pieces[0]).join() !== 'shall be,planted') bad.push('1 Psalm 1:3: ' + JSON.stringify(r.pieces[0]));
// 2. Not in the KJV: no verse is found for it.
for (const t of ['God helps those who help themselves', 'cleanliness is next to godliness', 'this too shall pass', 'God works in mysterious ways', 'spare the rod, spoil the child', 'the lion shall lie down with the lamb', 'God will not give you more than you can handle', 'to thine own self be true', 'hate the sin, love the sinner',
  'money can’t buy happiness', 'charity begins at home', 'honesty is the best policy', 'God never forgets his children in trouble', 'prayer for people you do not know', 'kindness to strangers', 'follow your heart', 'the eyes are the window to the soul', 'blood is thicker than water', 'God wants you to be happy',
  'only God can judge me', 'come as you are', 'when God closes a door he opens a window', 'an idle mind is the devil’s workshop', 'everything happens for a reason', 'good things come to those who wait', 'let go and let God', 'the road to hell is paved with good intentions', 'God is good all the time', 'patience is a virtue',
  'time heals all wounds', 'God told me that you should give to this ministry', 'love means never having to say you are sorry', 'you can’t take it with you when you go', 'actions speak louder than words', 'Jesus was a carpenter who never owned a house', 'the early bird catches the worm', 'the tithe belongs to the Lord', 'touch not the anointed of God', 'and the of', '', '?!', '12']) { const x = H.check(t); if (x.pieces.length) bad.push('2 ' + show(t, x)); }
// 3. Hundreds of verses from the whole Bible, as they are, in newer words, with a word left out, a word changed, and two put together.
let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const NEW = [[/\bthou shalt\b/gi, 'you shall'], [/\bthee\b/g, 'you'], [/\bthou\b/g, 'you'], [/\bye\b/g, 'you'], [/\bthy\b/g, 'your'], [/\bunto\b/g, 'to'], [/\bhath\b/g, 'has'], [/\bsaith\b/g, 'says'], [/\bcometh\b/g, 'comes'], [/\bgiveth\b/g, 'gives'], [/\bdoth\b/g, 'does'], [/\bspake\b/g, 'spoke']];
const norm = (t) => t.toLowerCase().replace(/[^a-z]+/g, ' ').trim(), texts = new Map(); vs.forEach(([k, t]) => { const n = norm(t); texts.set(n, (texts.get(n) || []).concat(k)); });
let n = 0;
for (let i = 0; i < 300; i++) {
  const [k, t] = vs[rnd(vs.length)], words = t.split(/\s+/);
  if (words.length < 8 || words.length > 45 || texts.get(norm(t)).length > 1) continue;
  n++;
  let x = H.check(t); if (x.pieces.length !== 1 || x.pieces[0].say !== 'same' || x.pieces[0].verses[0].key !== k || !x.pieces[0].whole) bad.push('3 as it is, ' + k + ': ' + show(t, x));
  const m = NEW.reduce((a, [re, b]) => a.replace(re, b), t); if (m !== t) { x = H.check(m); if (x.pieces.length !== 1 || !/^(newer|same)$/.test(x.pieces[0].say) || x.pieces[0].verses[0].key !== k) bad.push('3 newer words, ' + k + ': ' + show(m, x)); }
  const at = 2 + rnd(words.length - 4), w = words[at].replace(/[^A-Za-z’']/g, '');
  if (w.length > 3 && !words.some((y, j) => j !== at && y.toLowerCase().includes(w.toLowerCase()))) {
    const less = words.filter((_, j) => j !== at).join(' '); x = H.check(less); if (!x.pieces.some((p) => p.verses.some((v) => v.key === k)) || !x.pieces.some((p) => out(p).join(' ').includes(w))) bad.push('3 “' + w + '” left out of ' + k + ' is not said: ' + show(less, x));
    const other = words.map((y, j) => (j === at ? 'elephant' : y)).join(' '); x = H.check(other); if (!x.pieces.some((p) => p.verses.some((v) => v.key === k)) || !x.pieces.some((p) => not(other, p).includes('elephant'))) bad.push('3 a word put in for “' + w + '” in ' + k + ' is not said: ' + show(other, x));
  }
}
if (n < 180) bad.push('3 too few verses were tried: ' + n);
let two = 0;
for (let i = 0; i < 90; i++) { const a = vs[rnd(vs.length)], b = vs[rnd(vs.length)]; if ([a, b].some(([, t]) => t.split(' ').length < 9 || t.split(' ').length > 30 || texts.get(norm(t)).length > 1) || a[0].split('.')[0] === b[0].split('.')[0]) continue; two++; const x = H.check(a[1] + ' ' + b[1]), got = x.pieces.map((p) => p.verses[0].key); if (got[0] !== a[0] || got[got.length - 1] !== b[0]) bad.push('3 put together, ' + a[0] + ' and ' + b[0] + ': ' + got); }
if (two < 25) bad.push('3 too few pairs: ' + two);
// 4. The verse he was told: read from what he typed, and said when the words are elsewhere.
for (const [t, ref] of [['John 3:16 says God so loved the world', 'John 3:16'], ['first corinthians 13:4 love is patient', '1 corinthians 13:4'], ['in Psalm 23 verse 1', 'Psalm 23:1'], ['Ezra chapter 9', 'Ezra 9'], ['the book of Romans chapter 8 verses 28 to 30', 'Romans 8:28-30'], ['2 Timothy 3:16', '2 Timothy 3:16'], ['Song of Solomon 2:1', 'Song of Solomon 2:1'], ['the love of money', '']]) { const g = refsOf(t, NAMES); if (g.refs.join('; ').toLowerCase() !== ref.toLowerCase() || g.rest.length !== t.length) bad.push('4 “' + t + '”: ' + g.refs.join('; ')); }
let x = H.check('Jesus wept', { claimed: ['luk.2.1'] }); if (x.pieces[0].named !== false) bad.push('4 the words are not in the verse named, and it is not said'); x = H.check('fear not', { claimed: ['luk.2.10'] }); if (x.pieces[0].verses[0].key !== 'luk.2.10') bad.push('4 of many places, not the one he named: ' + x.pieces[0].verses[0].key);
if (bad.length) { console.log('Is it so? (' + bad.length + ')'); bad.slice(0, 40).forEach((b) => console.log('  ' + b)); process.exit(1); }
console.log('ok: “Is it so?” finds the verse and says what differs in ' + n + ' verses heard five ways and ' + two + ' put together, and finds none for ' + 'sayings that are not in the KJV');

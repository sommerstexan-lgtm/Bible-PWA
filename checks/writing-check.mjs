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
// 3. v8.43.2: a word note in a section's box speaks only of that section's verses.
{
  const c5 = Object.assign({}, ctx, { chapter: 5 });
  const sc = Object.assign({}, c5, { scope: { label: 'B′ (Ezra 5:14–17)', nums: new Set([14, 15, 16, 17]) } });
  const old = 'building (Ezra 5:16): Aramaic bna\' (בְּנָא, ben-aw\', Strong\'s H1124), “to build”. In Ezra 5 the KJV renders it “build” (v2, v3, v9, v11, v13, v17); “builded” (v8, v11, v15); “building” (v16); “make” (v4). My own thought.';
  let r = await rc.checkAll(old, sc);
  const sco = r.issues.find((x) => x.kind === 'scope');
  if (!sco) { bad++; console.log('MISSED scope: a whole-chapter renderings sentence in B′\'s box\n    found: ' + r.issues.map((x) => x.kind + ': ' + x.msg).join(' | ')); }
  if (r.issues.some((x) => x.kind === 'quote')) { bad++; console.log('FALSE ALARM: the meaning after Strong\'s H1124 was read as a quotation'); }
  if (r.issues.some((x) => x.kind === 'short')) { bad++; console.log('FALSE ALARM: "v2" tips inside the sentence the scope fix replaces'); }
  if (sco) {
    const fixed = rc.applyFix(old, sco.fixes[0]);
    if (/renders it/.test(fixed) || !/My own thought\.$/.test(fixed) || /\.\s{2,}M|\.M/.test(fixed)) { bad++; console.log('BAD FIX: ' + fixed); }
    r = await rc.checkAll(fixed, sc);
    if (r.issues.some((x) => x.severity === 'error')) { bad++; console.log('AFTER FIX still: ' + r.issues.map((x) => x.msg).join(' | ')); }
  }
  // different words in B′: the sentence is kept, with only B′'s verses, written out
  const two = 'In Ezra 5 the KJV renders it “build” (v2, v17); “made” (v8, v14). Then more.';
  r = await rc.checkAll(two, sc);
  const s2 = r.issues.find((x) => x.kind === 'scope');
  const f2 = s2 ? rc.applyFix(two, s2.fixes[0]) : '';
  if (f2 !== 'In B′ (Ezra 5:14–17) the KJV renders it “build” (Ezra 5:17); “made” (Ezra 5:14). Then more.') { bad++; console.log('BAD SCOPE FIX: ' + f2); }
  // a box about the whole chapter, and a sentence already inside B′: nothing to say
  if ((await rc.checkAll(old, c5)).issues.some((x) => x.kind === 'scope')) { bad++; console.log('FALSE ALARM: scope with no section'); }
  if ((await rc.checkAll(f2, sc)).issues.some((x) => x.severity === 'error')) { bad++; console.log('FALSE ALARM on a sentence inside B′: ' + f2); }
}
// 4. v8.43.9: shortened book names, and entries added from Easton's.
{
  const c6 = Object.assign({}, ctx, { chapter: 6 });
  const errs = async (t) => (await rc.checkAll(t, c6)).issues.filter((x) => x.severity === 'error').map((x) => x.msg);
  const E = JSON.parse(fs.readFileSync(path.join(dir, 'easton.json'), 'utf8')).entries;
  const added = ([label, text]) => label + ' (Easton’s Bible Dictionary): ' + text.replace(/\n+/g, ' ') + '\n';
  const every = Object.values(E).flat();
  for (const e of [...E.year, ...every.filter((_, i) => i % 60 === 0)]) {
    const got = await errs(added(e));
    if (got.length) { bad++; console.log('FALSE ALARM in Easton\'s “' + e[0] + '”: ' + got.join(' | ')); }
  }
  // your own words around it are still checked
  for (const t of ['See Ezra 1:14.\n' + added(E.year[0]), added(E.year[0]) + 'See 1:14 for this.']) {
    if (!(await errs(t)).some((m) => /no Ezra 1:14/.test(m))) { bad++; console.log('MISSED: your own Ezra 1:14 beside an Easton\'s entry'); }
  }
  // each shortened name is its own book
  const want = { 'Gen. 1:14; 5:3': 'Genesis 1:14; 5:3', 'Ex. 3:2': 'Exodus 3:2', '1 Chr. 3:19': '1 Chronicles 3:19', '2 Kings 3:4': '2 Kings 3:4', 'Joel 1:2': 'Joel 1:2',
    'Nah. 3:13': 'Nahum 3:13', 'Ps 23:1': 'Psalms 23:1', 'Matt. 5:3': 'Matthew 5:3', '1 John 1:9': '1 John 1:9', 'John 3:16': 'John 3:16', 'Phil. 4:13': 'Philippians 4:13',
    'Cant. 2:1': 'Song of Solomon 2:1', 'Judg. 4:4': 'Judges 4:4', 'Jude 1:3': 'Jude 1:3', '1:5': 'Ezra 1:5', 'Ezra 1:4, 1 Kings 2:3': 'Ezra 1:4 + 1 Kings 2:3', '1 Macc. 2:4': '', 'Enoch 1:9': '' };
  for (const [t, w] of Object.entries(want)) {
    const got = rc.findRefs('It is so (' + t + ').', c6).map((r) => r.label).join(' + ');
    if (got !== w) { bad++; console.log('READ WRONG: ' + t + ' as “' + got + '”, not “' + w + '”'); }
  }
  // v8.43.11: the verse as the device has it differs from the app's KJV: never "not in 1 Samuel 1:9. It is in … 1 Samuel 1:9".
  const other = Object.assign({}, c6, { getText: async (k) => (k === '1sa.1.9' ? 'Now Eli sat by a post of the L ord\'s house.' : k === 'ezr.1.11' ? 'All the vessels.' : map.get(k) ?? null) });
  for (const [t, want] of [['It is called “the temple of the Lord” (1 Sam. 1:9).', 0], ['There were 5,400 (Ezra 1:11).', 0], ['It is called “the temple of the Lord” (1 Sam. 1:8).', 1]]) {
    const got = (await rc.checkText(t, other)).issues.map((x) => x.msg);
    if (got.length !== want) { bad++; console.log('WRONG with another wording on the device: ' + t + ' → ' + (got.join(' | ') || 'nothing')); }
  }
  if (!(await errs('See Gen. 1:99.')).some((m) => /no Genesis 1:99/.test(m))) { bad++; console.log('MISSED: Gen. 1:99 is not there'); }
}
// 4. v8.44.0: quotation marks, and a point with no scripture quoted (quote-check.js), in Ezra 6.
{
  const { quoteSlips, unsupported, bibleFinder } = await import(path.join(dir, 'quote-check.js'));
  const verses = all.filter(([k]) => k.startsWith('ezr.6.')).map(([k, text]) => ({ number: Number(k.split('.')[2]), text }));
  const o = { verses, chapter: 6, ref: (n) => 'Ezra 6:' + n };
  const find = (t, more) => { const p = Object.assign({}, o, more); return quoteSlips(t, p).concat(unsupported(t, p)); };
  const want = [
    ['Darius said "Let the work of this house of God alone and left it.', /never closed/, 'house of God alone"'],
    ['He said "stop the work and go.', /never closed/, null],
    ['brought again" unto the temple.', /no opening/, null],
    ['Then they builded, and finished it, according to the commandment of God.', /without quotation/, 'according to the commandment"'],
    ['"let it be given them day by day without fail" shows care.', /no verse is named/, '(Ezra 6:9)'],
    ['The king of Assyria felt in his heart that they needed his help to go on working on the house.', /No scripture/, 'turned the heart of the king of Assyria unto them'],
    ['I think this is a very good lesson for all of us to remember today.', /No scripture/, null]
  ];
  for (const [t, why, to] of want) {
    const got = find(t);
    if (got.length !== 1 || !why.test(got[0].why) || (to == null ? got[0].to !== null : !String(got[0].to).includes(to))) { bad++; console.log('QUOTES: ' + t + '\n    found: ' + JSON.stringify(got)); }
    else if (got[0].to != null) {
      const f = t.slice(0, got[0].start) + got[0].to + t.slice(got[0].end);
      if (t.slice(got[0].start, got[0].end) !== got[0].from || find(f).some((x) => why.test(x.why))) { bad++; console.log('QUOTES: the fix does not settle it: ' + f); }
    }
  }
  if (quoteSlips('Haggai the prophet and Zechariah the son of Iddo spoke.', o).length) { bad++; console.log('QUOTES, FALSE ALARM: names taken for a quotation'); }
  for (const t of ['Darius made a decree "Let the work of this house of God alone" (Ezra 6:7).', 'Joy came from God.', '## The chapter at a glance',
    'Believe his prophets: “believe his prophets, so shall ye prosper” (2 Chronicles 20:20) was said long before this day.']) {
    if (find(t).length) { bad++; console.log('QUOTES, FALSE ALARM: ' + t + '\n    ' + JSON.stringify(find(t))); }
  }
  // v8.47.0: the false alarms a whole study raised: the app's own labels and sentences, a meaning in quotation marks,
  // a verse named inside a quotation, a space after an opening mark (one slip, not three), a document asked in every line
  {
    const c3 = Object.assign({}, ctx, { chapter: 3 }), c4 = Object.assign({}, ctx, { chapter: 4 });
    const at = (n) => ({ verses: all.filter(([k]) => k.startsWith('ezr.' + n + '.')).map(([k, text]) => ({ number: Number(k.split('.')[2]), text })), chapter: n, ref: (v) => 'Ezra ' + n + ':' + v });
    const errs = async (t, c) => (await rc.checkAll(t, c)).issues.filter((x) => x.severity === 'error').map((x) => x.msg);
    for (const [t, c] of [['• “light / day (yowm)” (Ezra 3:4, 6) — A label the app writes.', c3], ['They wrote a letter (H104 אִגְּרָה \'iggerah, “an epistle”) to him (Ezra 4:8).', c4],
      ['• cities (Ezra 4:10, 12) — "Cities and city" are both named.', c4],
      ['"Then wrote Rehum the chancellor, and Shimshai the scribe, and the rest of their companions (Ezra 4:9), And the rest of the nations whom the great and noble Asnapper brought over" (Ezra 4:10).', c4]]) {
      const f = await errs(t, c); if (f.length) { bad++; console.log('FALSE ALARM: ' + t + '\n    ' + f.join(' | ')); }
    }
    if (!(await errs('It says "the fountains of the deep" and "the noise of the weeping of the people" (Ezra 3:4).', c3)).some((m) => /It is in Ezra 3:13/.test(m))) { bad++; console.log('MISSED: words of Ezra 3:13 given as 3:4'); }
    if (!(await errs('He wrote "the great and noble Asnapper carried them over" (Ezra 4:10).', c4)).length) { bad++; console.log('MISSED: words that are not in the verse'); }
    const sp = 'We read that " the work of the house of God" (Ezra 4:24) stood still.', f = quoteSlips(sp, at(4));
    if (f.length !== 1 || !/space after/.test(f[0].why) || sp.slice(0, f[0].start) + f[0].to + sp.slice(f[0].end) !== sp.replace('" the', '"the')) { bad++; console.log('QUOTES: a space after the opening mark: ' + JSON.stringify(f)); }
    if (quoteSlips('"letter (H104 \'iggerah, “an epistle”) is a word borrowed from Persia"', at(4)).length) { bad++; console.log('QUOTES, FALSE ALARM: a pair within a pair'); }
    if (quoteSlips('Ezra 4:4 — Then the people of the land weakened the hands of the people of Judah, and troubled them in building,', at(4)).length) { bad++; console.log('QUOTES, FALSE ALARM: a verse written out after its reference'); }
    const own = 'I think that this whole section is about people who would not give up at all.';
    const doc = '## How Ezra 4 was studied\nEzra 4 was first listened to and read through several times. Then it was divided.\n\nThe shape of Ezra 4: A B C X C′ B′ A′. The sections lead in to the center, X, and back out.\n\n## A\n' + own + '\n' + own + '\n\n## B\n' + own + '\n"the people of the land weakened the hands" (Ezra 4:4).\n\n## Key words\n• land (Ezra 4:4) — ' + own;
    const u = unsupported(doc, at(4));
    if (u.length !== 1 || doc.slice(0, u[0].start).split('## ').length !== 3) { bad++; console.log('QUOTES: a document is asked once in a section with nothing quoted: ' + JSON.stringify(u)); }
    const out4 = 'Matthew 6:18\nThat thou appear not unto men to fast, but unto thy Father which is in secret: and thy Father shall reward thee openly.\n\nEsther 4:3\nAnd in every province there was great mourning among the Jews, and fasting, and weeping, and wailing.';
    if (unsupported(out4, at(4)).length) { bad++; console.log('QUOTES: a verse written out under its reference is asked for scripture'); }
    if (unsupported(own, at(4)).length !== 1) { bad++; console.log('QUOTES, MISSED: a box with nothing quoted'); }
    if (unsupported('Still open — When will the people of the land leave them alone to build this house?', at(4)).length) { bad++; console.log('QUOTES, FALSE ALARM: a question left open'); }
  }
  // v8.46.4: a closing mark after a ' ("A'") is not an opening one, in every check of the box; a missing one is still found
  {
    const v7 = all.filter(([k]) => k.startsWith('ezr.7.')).map(([k, text]) => ({ number: Number(k.split('.')[2]), text }));
    const o7 = { verses: v7, chapter: 7, ref: (n) => 'Ezra 7:' + n }, c7 = Object.assign({}, ctx, { chapter: 7 });
    const mine = '"A" is the result of "A\'", God "hath extended mercy unto me before the king" (Ezra 7:28), "I was strengthened as the hand of the LORD my God" (Ezra 7:28).';
    for (const t of [mine, mine.replace("A'", 'A′'), mine.replace("A'", 'A’'), '"A\'" and "B\'" are read together.', '("A\'") answers "A".', 'He said \'"Let the work of this house of God alone" and go\'.', 'Here "\'Let it be\'" stands.']) {
      const f = quoteSlips(t, o7).filter((x) => /quotation mark/i.test(x.why)).map((x) => x.why).concat(t.startsWith('"A" is') ? (await rc.checkAll(t, c7)).issues.filter((x) => x.severity === 'error').map((x) => x.msg) : []);
      if (f.length) { bad++; console.log('QUOTES, FALSE ALARM: ' + t + '\n    ' + f.join(' | ')); }
    }
    for (const t of ['"A\' answers "A" here.', 'God "hath extended mercy, says "A\'".']) if (!quoteSlips(t, o7).some((x) => /never closed|no opening/.test(x.why))) { bad++; console.log('QUOTES, MISSED: ' + t); }
  }
  // v8.46.2: each quotation of a line by itself: a verse named for one does not cover the next
  {
    const v7 = all.filter(([k]) => k.startsWith('ezr.7.')).map(([k, text]) => ({ number: Number(k.split('.')[2]), text }));
    const at7 = (t) => quoteSlips(t, { verses: v7, chapter: 7, ref: (n) => 'Ezra 7:' + n }).filter((x) => /no verse is named/.test(x.why)).map((x) => x.to.match(/\(([^)]*)\)$/)[1]).join();
    const a = '"there went up some of the children of Israel"', b = '"priests, and the Levites, and the singers, and the porters, and the Nethinims,"', c = '"And he came to Jerusalem in the fifth month"';
    for (const [t, w] of [[a + ' (Ezra 7:7) and ' + b, 'Ezra 7:7'], [a + ', (Ezra 7:7) and ' + b + ' unto Jerusalem.', 'Ezra 7:7'], [a + ' (Ezra 7:7). ' + c, 'Ezra 7:8'], [a + ' and ' + b, 'Ezra 7:7,Ezra 7:7'],
      [a + ' and ' + b + ' (Ezra 7:7).', ''], ['Ezra 7:7 says ' + a + ' and ' + b, ''], ['(Ezra 7:7) ' + a, ''], ['In vv. 1-10 ' + a, ''], [a + ' (7) and ' + c + ' (8)', ''], [a + ' (Ezra 7:7) and ' + b + ' (Ezra 7:7)', '']]) {
      if (at7(t) !== w) { bad++; console.log('QUOTES: ' + t + '\n    verses offered: ' + (at7(t) || 'none') + ', not ' + (w || 'none')); }
    }
  }
  // v8.49.3: words that stand in several verses: the box's own, else a choice; a verse named for any of them settles it
  {
    const v7 = all.filter(([k]) => k.startsWith('ezr.7.')).map(([k, text]) => ({ number: Number(k.split('.')[2]), text }));
    const at7 = (t, m) => quoteSlips(t, Object.assign({ verses: v7, chapter: 7, ref: (n) => 'Ezra 7:' + n }, m)).filter((x) => /no verse is named/.test(x.why)).map((x) => (x.or ? x.or.map((o) => o.to) : [x.to]).map((y) => y.match(/\(([^)]*)\)$/)[1]).join('|')).join();
    const q = '"Ezra the priest, the scribe" ', B = new Set([11, 12, 13, 14]), B2 = new Set([25, 26]);
    for (const [t, m, w] of [[q, { nums: B }, 'Ezra 7:11'], [q, { near: new Set([11, 12]) }, 'Ezra 7:11'], [q, {}, 'Ezra 7:11|Ezra 7:21'], [q, { nums: B2 }, 'Ezra 7:11|Ezra 7:21'],
      [q + '(Ezra 7:11)', {}, ''], [q + '(Ezra 7:21)', { nums: B }, ''], ['Ezra 7:21 says ' + q, {}, ''], ['He was "a ready scribe" ', {}, 'Ezra 7:6'], ['"of the LORD" ', {}, '']]) {
      if (at7(t, m) !== w) { bad++; console.log('QUOTES: ' + t + '\n    verses offered: ' + (at7(t, m) || 'none') + ', not ' + (w || 'none')); }
    }
  }
  // v8.49.5: a space before the closing mark; a thought between two quotations, each needs its own verse
  {
    const v7 = all.filter(([k]) => k.startsWith('ezr.7.')).map(([k, text]) => ({ number: Number(k.split('.')[2]), text }));
    const at7 = (t) => quoteSlips(t, { verses: v7, chapter: 7, ref: (n) => 'Ezra 7:' + n }).map((x) => x.why.split(':')[0] + '|' + t.slice(0, x.start) + x.to + t.slice(x.end));
    const sp = 'The silver is released by the king "have freely offered " (Ezra 7:15) and carried back.';
    if (at7(sp).join() !== 'A space before the closing quotation mark|' + sp.replace('offered "', 'offered"')) { bad++; console.log('QUOTES: a space before the closing mark: ' + at7(sp)); }
    const own = 'Use it as you see fit "And whatsoever shall seem good to thee" and however God wills its use "that do after the will of your God" (Ezra 7:18).';
    if (at7(own).join() !== 'Quoted, but no verse is named|' + own.replace('to thee"', 'to thee" (Ezra 7:18)')) { bad++; console.log('QUOTES: a thought between two quotations: ' + at7(own)); }
  }
  // v8.49.6: THE RULE, letter by letter as it is typed: a quotation once found without a verse stays found until it is given one,
  // whatever is written after it. Only "and", "or" or a comma lets it share the next one's verse. Every fix settles its finding.
  {
    const books = [];
    all.forEach(([k, text]) => { const [id, c, v] = k.split('.'); let b = books.find((x) => x.id === id); if (!b) books.push(b = { id, name: id, chapters: [] }); let ch = b.chapters.find((x) => x.number === +c); if (!ch) b.chapters.push(ch = { number: +c, verses: [] }); ch.verses.push({ number: +v, text }); });
    const elsewhere = bibleFinder(books);
    const of = (id, c) => ({ verses: books.find((b) => b.id === id).chapters.find((x) => x.number === c).verses, chapter: c, ref: (n) => id + ' ' + c + ':' + n, elsewhere });
    const open = (t, o) => quoteSlips(t, o).filter((x) => /no verse is named/.test(x.why));
    const clip = (v, k) => { const w = v.text.replace(/["“”]/g, '').split(/\s+/); return '"' + w.slice(k, k + 7).join(' ').replace(/[,;:.?!]+$/, '') + '"'; };
    let tried = 0;
    for (const [id, c] of [['ezr', 7], ['ezr', 1], ['psa', 119], ['rom', 8], ['gen', 1]]) {
      const o = of(id, c), vs = o.verses.filter((v) => v.text.split(/\s+/).length > 12);
      for (let i = 0; i + 1 < Math.min(vs.length, 14); i++) {
        const q1 = clip(vs[i], 1), q2 = clip(vs[i + 1], 2), r2 = '(' + o.ref(vs[i + 1].number) + ')';
        if (!open(q1, o).length || !open(q2, o).length) continue; // a phrase used all through the chapter
        for (const own of [' any money from ', ' so ', ' and he says ', ', which shows it. Then ', ' and however God wills its use ']) {
          const t = 'We read ' + q1 + own + q2 + ' ' + r2 + '. That is all.', from = t.indexOf(q1) + q1.length;
          tried++;
          for (let n = from; n <= t.length; n++) if (!open(t.slice(0, n), o).some((x) => x.from === q1)) { bad++; console.log('QUOTES: the fix goes away while typing: ' + t.slice(0, n)); break; }
          const f = open(t, o).find((x) => x.from === q1);
          if (f && open(t.slice(0, f.start) + f.to + t.slice(f.end), o).some((x) => x.from === q1)) { bad++; console.log('QUOTES: the fix does not settle it: ' + t); }
        }
        const both = q1 + ' and ' + q2 + ' ' + r2.replace(':' + vs[i + 1].number, ':' + vs[i].number + '–' + vs[i + 1].number);
        if (open(both, o).length) { bad++; console.log('QUOTES, FALSE ALARM: one verse for two joined by and: ' + both); }
      }
    }
    // v8.51.1: nor because of a verse written BEFORE it, for something else: the owner's own note on “forth”, and every quotation after
    // its own verse in brackets, in an earlier sentence, or beside a word. From the closing mark on, letter by letter.
    {
      const isa = of('isa', 54), mine = '"more are the children of the desolate than the children of the married wife" (Isaiah 54:1). (v2) forth (H5186 נָטָה natah, ‘to stretch out, extend, spread out’). Increase the size of your house "Enlarge the place of thy tent" and make room for all of them.';
      const q = '"Enlarge the place of thy tent"';
      for (let n = mine.indexOf(q) + q.length; n <= mine.length; n++) if (open(mine.slice(0, n), isa).map((x) => x.to).join() !== q + ' (isa 54:2)') { bad++; console.log('QUOTES: the fix goes away, a verse written before it: ' + mine.slice(0, n)); break; }
      for (const [id, c] of [['isa', 54], ['isa', 53], ['ezr', 7], ['rom', 8], ['psa', 119]]) {
        const o = of(id, c);
        o.verses.filter((v) => v.text.split(/\s+/).length > 12).slice(0, 14).forEach((v) => {
          const q1 = clip(v, 1), r = o.ref(v.number);
          if (!open(q1, o).length) return;
          for (const before of ['(v' + v.number + ') forth (H5186 natah, ‘to stretch out’). Make room ', 'The word is in ' + r + '. God says to them ', 'He spoke (' + r + ') to his people of old and says ', 'See ' + r + ' for the word. Then we read ', '(' + r + ') His people heard him say it. They wrote ']) {
            const t = before + q1 + ' and it stands to this day.';
            tried++;
            for (let n = before.length + q1.length; n <= t.length; n++) if (!open(t.slice(0, n), o).some((x) => x.from === q1)) { bad++; console.log('QUOTES: the fix goes away, a verse written before it: ' + t.slice(0, n)); break; }
            const f = open(t, o)[0];
            if (f && open(t.slice(0, f.start) + f.to + t.slice(f.end), o).length) { bad++; console.log('QUOTES: the fix does not settle it: ' + t); }
          }
          for (const t of [r + ' says ' + q1, 'In ' + r + ' God tells his people "the" words ' + q1, '(' + r + ') ' + q1, r + '. ' + q1, '(' + r + ') God said ' + q1, '• grief (' + r + ') — God said it. He wrote ' + q1])
            if (open(t, o).length) { bad++; console.log('QUOTES, FALSE ALARM: its verse is right before it: ' + t); }
        });
      }
    }
    if (tried < 150) { bad++; console.log('QUOTES: only ' + tried + ' quotations were tried'); }
    const e7 = of('ezr', 7), to = (t) => open(t, e7).map((x) => (x.or ? x.or.map((y) => y.label).join('|') : x.to.match(/\(([^)]*)\)$/)[1]) + (/close/.test(x.why) ? ' close' : '')).join();
    for (const [t, w] of [['We will not collect "we certify you, that touching" any money from "priests and Levites, singers, porters, Nethinims, or ministers of this house of God" (Ezra 7:24).', 'ezr 7:24'],
      ['"that know them not. And whosoever will not do the law of thy God"', 'ezr 7:25–26'], ['"set magistrates and judges… all such as know the laws of thy God"', 'ezr 7:25'],
      ['"unto the great river, the river Euphrates"', 'gen 15:18|deu 1:7|jos 1:4'], ['"set magistrates and judges, who may judge all the people"', 'ezr 7:25 close'],
      ['I would call this "a very good lesson for us all to learn today" and no more.', ''], ['The words "house of God" and "law" are used.', ''], ['He was "a ready scribe" there.', 'ezr 7:6']]) {
      if (to(t) !== w) { bad++; console.log('QUOTES: ' + t + '\n    verses offered: ' + (to(t) || 'none') + ', not ' + (w || 'none')); }
    }
  }
  // only the box's own verses are offered
  const s = unsupported('The king of Assyria felt in his heart that they needed his help to go on working on the house.', Object.assign({}, o, { nums: new Set([1, 2, 3]) }))[0];
  if (!s || /6:22/.test(s.to || '')) { bad++; console.log('QUOTES: a verse outside the box was offered: ' + JSON.stringify(s)); }
}
// 5. v8.45.2: several quotations after one verse: each fix keeps the ones before it, and all end right; the
//    verse named and the verse with the words are given, the words marked in it.
{
  const { spansIn } = await import(path.join(dir, 'verse-proof.js'));
  const c6 = Object.assign({}, ctx, { chapter: 6 });
  let t = 'Darius made a decree; "Let the work of this house of God alone" (Ezra 6:9), "expenses be given", provide "burnt offerings... let it be given them day by day without fail".';
  for (let n = 0; n < 5; n++) {
    const q = (await rc.checkText(t, c6)).issues.filter((x) => x.kind === 'quote');
    if (!q.length) break;
    q.forEach((x) => { if (!x.named.length || !x.keys.every((k) => spansIn(map.get(k), x, bible.kjvNumberHits).length)) { bad++; console.log('VERSES: not both given, or the words not marked: ' + x.msg); } });
    t = rc.applyFix(t, q[0].fixes[q[0].fixes.length - 1]);
  }
  if (!/alone" \(Ezra 6:7\), "expenses be given" \(Ezra 6:8\), .*fail" \(Ezra 6:9\)\.$/.test(t)) { bad++; console.log('VERSES: one fix undid another: ' + t); }
}
// 6. v8.53.3: quotations one after another, each with its own verse, in every way of writing them: a right one is never called wrong,
//    a wrong one always is. The owner's Ezra 8:35–36: the second was read against the verse of the first.
{
  const c8 = Object.assign({}, ctx, { chapter: 8 });
  const wrong = async (t) => (await rc.checkText(t, c8)).issues.filter((x) => x.kind === 'quote').map((x) => x.msg);
  const say = (m) => { bad++; console.log('IN A ROW: ' + m); };
  const own = '"come out of the captivity, offered burnt offerings unto the God of Israel, twelve bullocks for all Israel," (Ezra 8:35) "they delivered the king\'s commissions unto the king\'s lieutenants" (Ezra 8:36), and "to the governors on this side the river:", "they furthered the people, and the house of God" (Ezra 8:36)';
  if ((await wrong(own)).length) say('a right quotation called wrong: ' + await wrong(own));
  const vs = all.filter(([k]) => k.startsWith('ezr.8.')).map(([k, tx]) => ['Ezra ' + k.split('.').slice(1).join(':'), tx.split(' ').slice(0, 9).join(' ').replace(/[,;:.]$/, '')]);
  const gaps = [' ', ', ', '; ', ' and ', '. ', ' because God heard them ', '\n'], ways = [(q, r) => '"' + q + '" (' + r + ')', (q, r) => '"' + q + '," (' + r + ')', (q, r) => '"' + q + '." (' + r + ')', (q, r) => '“' + q + '” (' + r + ')', (q, r) => '"' + q + '", ' + r, (q, r) => r + ' "' + q + '"', (q, r) => '(' + r + ') "' + q + '"'];
  let n = 0;
  for (const [w, way] of ways.entries()) for (const g of gaps) for (let i = 0; i + 2 < vs.length; i += 3) {
    const [a, b, c] = vs.slice(i, i + 3), text = (r) => 'He wrote ' + way(a[1], a[0]) + g + way(b[1], r) + g + way(c[1], c[0]) + '.';
    let m = await wrong(text(b[0])); n++;
    if (m.length) say('way ' + w + ', “' + g + '”: a right quotation called wrong: ' + m[0] + '\n    ' + text(b[0]).slice(0, 220));
    if (w < 4) { m = await wrong(text('Ezra 8:33')); if (!m.some((x) => x.includes(b[1].slice(0, 12))) && !vs.slice(i, i + 3).some((x) => x[0] === 'Ezra 8:33')) say('way ' + w + ', “' + g + '”: a wrong verse not found: ' + text('Ezra 8:33').slice(0, 220)); }
  }
  if (n < 300) say('too few tried: ' + n);
  // a verse number copied along, with its fix; the meaning of a Hebrew word; the same verse quoted in two boxes
  const c7 = Object.assign({}, ctx, { chapter: 7 }), num = 'I give you "2 Unto an hundred talents of silver, and to an hundred measures of wheat" (Ezra 7:22).';
  const x = (await rc.checkText(num, c7)).issues;
  if (x.length !== 1 || !/verse number/.test(x[0].msg) || rc.applyFix(num, x[0].fixes[0]) !== num.replace('2 Unto', 'Unto')) say('a verse number inside a quotation: ' + JSON.stringify(x));
  if ((await rc.checkText('“workmen” (Ezra 3:9) is a Hebrew word, `asah (H6213), “to do”.', Object.assign({}, ctx, { chapter: 3 }))).issues.some((i) => i.severity === 'error')) say('a Hebrew word’s meaning read as a quotation');
  // v8.53.4 (examples made up): a name of the dictionaries, a verse written out under its reference, the same verse named three times, your own words in marks
  const c8b = (tx) => rc.checkAll(tx, Object.assign({}, c8, { english: new Set(fs.readFileSync(path.join(dir, 'english-words.txt'), 'utf8').split('\n').filter(Boolean)), ok: new Set() })).then((r) => r.issues);
  if ((await c8b('The road ran through Babylonia and north.')).length) say('Babylonia called no name');
  if (!(await c8b('It was read to Nebuchadnezer that day.')).some((i) => i.kind === 'name')) say('a misspelled name is no longer found');
  const three = 'They "delivered the king\'s commissions unto the king\'s lieutenants" (Ezra 8:36) (Ezra 8:36) (Ezra 8:36), and went.', t3 = (await c8b(three)).filter((i) => /named twice/.test(i.msg));
  if (t3.length !== 1 || rc.applyFix(three, t3[0].fixes[0]) !== three.replace(' (Ezra 8:36) (Ezra 8:36)', '')) say('the same verse named three times: ' + JSON.stringify(t3));
  const vto = 'They left "Thenn we departed from the river of Ahava," (Ezra 8:31).', v1 = (await c8b(vto)).filter((i) => i.kind === 'quote');
  if (v1.length !== 1 || !/“Thenn” is “Then”/.test(v1[0].msg) || rc.applyFix(vto, v1[0].fixes[0]) !== vto.replace('Thenn', 'Then')) say('one word off: ' + JSON.stringify(v1));
  // "It is right", said before v8.53.4, is kept: the key the answer was saved under
  if (v1[0].of !== '“Thenn we departed from the river of…” is not in Ezra 8:31. These words are not in the KJV as written: check the quote.') say('a warning settled before comes back: ' + v1[0].of);
  const mine = 'The rulers "were glad to see them come home at last." (Ezra 8:36)', m1 = (await c8b(mine)).filter((i) => i.kind === 'quote');
  if (m1.length !== 1 || !/take the marks off/.test(m1[0].fixes[0].label) || rc.applyFix(mine, m1[0].fixes[0]).includes('"')) say('your own words in quotation marks: ' + JSON.stringify(m1));
  // v8.59.1: the app's own line for a word's meaning, in every section's note, is no copy; the owner's words beside it still count
  for (const l of ["“taken” (Hebrew yashab, H3427) means here: to dwell, remain, sit, abide.", "“away” (Hebrew yatsa', H3318) means here: to go out, come out, exit, go forth.", "“congregation” (Hebrew qahal, H6951) means here: company (of returning exiles).", "“days” (Hebrew yowm, H3117) means here (in my words): the days as defined by evening and morning in Genesis 1."])
    if (rc.ownWords(l) > 0 || rc.ownWords(l + ' The men who had married foreigners were named one by one.') < 9) say('the app’s own line for a meaning is taken for a copied sentence: ' + l);
  if (rc.ownWords('"In the first year of Cyrus the king" (Ezra 6:3).') > 4 || rc.ownWords('God moved the king to help his people build "the house" (Ezra 6:3).') < 5) say('your own words miscounted');
}
// 7. v8.54.0: what must be found while writing (examples made up), each with its near neighbour that is right and must raise nothing.
{
  const { quoteSlips, bibleFinder } = await import(path.join(dir, 'quote-check.js'));
  const { replaceSafe } = await import(path.join(dir, 'replace-safe.js'));
  const say = (m) => { bad++; console.log('WHILE WRITING: ' + m); };
  const byBook = new Map();
  all.forEach(([k, tx]) => { const [b, c, v] = k.split('.'); const B = byBook.get(b) || byBook.set(b, new Map()).get(b); (B.get(c) || B.set(c, []).get(c)).push({ number: +v, text: tx }); });
  const far = bibleFinder([...byBook].map(([id, cs]) => ({ id, name: bible.CANONICAL_BOOKS.find((b) => b.id === id).name, chapters: [...cs].map(([n, verses]) => ({ number: +n, verses })) })));
  const c8 = Object.assign({}, ctx, { chapter: 8, ok: new Set(), english: new Set(fs.readFileSync(path.join(dir, 'english-words.txt'), 'utf8').split('\n').filter(Boolean)) });
  const o = { verses: byBook.get('ezr').get('8'), ref: (n) => 'Ezra 8:' + n, chapter: 8, elsewhere: far };
  const look = async (t) => (await rc.checkAll(t, c8)).issues.map((x) => ({ why: x.msg, to: x.fixes[0] ? rc.applyFix(t, x.fixes[0]) : null }))
    .concat(quoteSlips(t, o).map((x) => ({ why: x.why, to: x.to == null ? null : t.slice(0, x.start) + x.to + t.slice(x.end) })));
  const CASES = [ // [wrong, what is said, the text after the fix (null: his to write), right]
    ['They saw "the gold and the vessels (Ezra 8:25) weighed in the house of our God" (Ezra 8:33).', /inside this quotation/, 'They saw "the gold and the vessels weighed in the house of our God" (Ezra 8:33).', 'They saw "the gold and the vessels" (Ezra 8:33), "weighed in the house of our God" (Ezra 8:33).'],
    ['They saw "the gold and the vessels (Ezra 8:33) weighed in the house of our God".', /inside this quotation/, 'They saw "the gold and the vessels weighed in the house of our God" (Ezra 8:33).', null],
    ['He was known because "his courage in the camp turned many hearts that day" and they kept his name.', /not the KJV’s words/, 'He was known because his courage in the camp turned many hearts that day and they kept his name.', 'Easton says "his courage in the camp turned many hearts that day" and they kept his name.'],
    ['Seek him and do what has asked of you.', /word is missing/, null, 'Seek him and do what he has asked of you, and see what has happened.'],
    ['Look again when we the words of the king.', /word is missing/, null, 'Look again when we read the words of the king, that he the king wrote.'],
    ['They carried a large of amount of silver.', /too many/, 'They carried a large amount of silver.', 'They carried a large amount of silver, the greatest of numbers.'],
    ['God gave them more then the king gave.', /more than/, 'God gave them more than the king gave.', 'God gave them more, then the king gave.'],
    ['He wrote that their is no other road.', /not “their”/, 'He wrote that there is no other road.', 'He wrote that their road is long.'],
    ['We hear that Era told the people to fast.', /did you mean Ezra/, 'We hear that Ezra told the people to fast.', 'We hear that Ezra told the people to fast in that era.'],
    ['He came to the river "that runneth to Ahava" (Ezra 8:15). and rested there.', /Capital/, 'He came to the river "that runneth to Ahava" (Ezra 8:15). And rested there.', 'He came to the river "that runneth to Ahava" (Ezra 8:15) and rested there.'],
    ['The people kept a fast beside the river. They went on. The people kept a fast beside the river.', /same sentence twice/i, null, 'The people kept a fast beside the river. They went on. The people kept watch beside the river.'],
    ['We read of the reign of "Artaxerxes the king."', /no verse is named/, 'We read of the reign of "Artaxerxes the king." (Ezra 8:1)', 'We read of the reign of "Artaxerxes the king." (Ezra 8:1)']
  ];
  for (const [wrong, why, after, right] of CASES) {
    const f = (await look(wrong)).filter((x) => why.test(x.why));
    if (f.length !== 1) say('found ' + f.length + ' times, not once: ' + wrong + ' | ' + (await look(wrong)).map((x) => x.why).join(' / '));
    else if (after && f[0].to !== after) say('the fix makes: ' + f[0].to);
    if (right) { const n = await look(right); if (n.length) say('right, but called wrong: ' + right + ' | ' + n.map((x) => x.why).join(' / ')); }
  }
  // the sentence still being written waits; once finished, or you have stopped, it is said
  const res = { issues: [{ severity: 'tip', kind: 'marks', at: 0 }, { severity: 'tip', kind: 'marks', at: 33 }] }, tx = '"a quotation of the first line"\n"and one more" ';
  if (rc.liveIssues(res, tx).issues.length !== 1 || rc.liveIssues(res, tx, true).issues.length !== 2) say('the sentence still being written is not told from the finished ones');
  // Replace never puts a verse's name among the KJV's words
  const r = replaceSafe('He said "the gold and the vessels weighed in the house" and "the vessels" here: the vessels.', /the vessels/g, () => 'the vessels (Ezra 8:25)');
  if (r.left !== 1 && r.left !== 2 || /vessels \(Ezra 8:25\) weighed/.test(r.text) || !/here: the vessels \(Ezra 8:25\)/.test(r.text)) say('Replace: ' + JSON.stringify(r));
  if (replaceSafe('"the river of Ahavah"', /Ahavah/g, () => 'Ahava').text !== '"the river of Ahava"') say('Replace no longer changes a word in a quotation');
}
// 8. v8.54.1: what Wrap up adds to a note is never put inside a quotation, and is the right verse. Every quotation of 9 to 30 words that a
//    writer could take from Ezra 1–10, with its verse and without. It had put (Ezra 8:25, 30) in the middle of the owner's words from 8:33.
{
  const { citeQuotes } = await import(path.join(dir, 'wrap-cite.js'));
  const say = (m) => { if (++bad < 12) console.log('WRAP UP: ' + m); };
  let n = 0;
  for (let ch = 1; ch <= 10; ch++) {
    const vs = all.filter(([k]) => k.startsWith('ezr.' + ch + '.')).map(([k, text]) => ({ number: +k.split('.')[2], text }));
    for (const v of vs) {
      const w = v.text.split(' ');
      for (const L of [9, 14, 22, 30]) for (let i = 0; i + L <= w.length; i += 4) {
        const q = w.slice(i, i + L).join(' ').replace(/[,;:.]$/, ''), ref = 'Ezra ' + ch + ':' + v.number;
        const told = 'Here is what they did "' + q + '" (' + ref + '). So it was.', bare = 'Here is what they did "' + q + '" and so it was.';
        n++;
        if (citeQuotes(told, 'Ezra', ch, vs) !== told) say('changed a quotation that has its verse: ' + citeQuotes(told, 'Ezra', ch, vs).slice(0, 260));
        const out = citeQuotes(bare, 'Ezra', ch, vs), m = out.match(/^Here is what they did "([^"]*)" \(Ezra \d+:([\d, ]+)\) and so it was\.$/);
        if (!m || m[1] !== q || !m[2].split(', ').includes(String(v.number))) say('without its verse, ' + ref + ' becomes: ' + out.slice(0, 260));
      }
    }
  }
  if (n < 1000) say('too few tried: ' + n);
}
// 9. v8.55.1: a sentence the teaching point uses stays in its own section and pair too; one said twice among the boxes is said once.
{
  const { wrapDedupe } = await import(path.join(dir, 'wrap-dedupe.js'));
  const one = 'The builders laid the foundation and the people praised God together (Ezra 3:10).', two = 'He then tells how the old men wept with a loud voice (Ezra 3:12).';
  const out = wrapDedupe([{ heading: 'The teaching point', body: one }, { heading: 'C · Ezra 3:10', body: one + ' ' + two }, { heading: 'C / C′ together', body: 'In one sentence — ' + two }]);
  if (out[1].body !== one + ' ' + two) { bad++; console.log('WRAP UP: the teaching point took a sentence out of its section: ' + out[1].body); }
  if (!/quoted above/.test(out[2].body)) { bad++; console.log('WRAP UP: a sentence of two boxes is said twice: ' + out[2].body); }
}
// 10. v8.57.0: what Ezra 9 got past every check. Each is found; and in the ten finished studies nothing new is said, line by line.
{
  const { sectionSlip } = await import(path.join(dir, 'section-check.js'));
  const { quoteSlips, bibleFinder } = await import(path.join(dir, 'quote-check.js'));
  const miss = (m) => { bad++; console.log('SECTION: ' + m); };
  const nine = { ...ctx, chapter: 9 };
  for (const [t, re] of [['We see here what Ezzra does in the evening.', /Ezzra.*Ezra/], ['The words are used twice a for significance here.', /stray “a”/], ['There is a way to escape to escape bondage.', /same words twice/i], ['The phrase is repeated twice in this section.', /Repeated twice/]])
    if (!(await rc.checkAll(t, nine)).issues.some((x) => re.test(x.msg))) miss('not found: ' + t);
  const books = ['kjv-ot.json', 'kjv-nt.json'].flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f))).books), elsewhere = bibleFinder(books);
  const qs = (t) => quoteSlips(t, { verses: all.filter(([k]) => k.startsWith('ezr.9.')).map(([k, text]) => ({ number: +k.split('.')[2], text })), ref: (n) => 'Ezra 9:' + n, elsewhere }).filter((x) => /from Psalms 141:2/.test(x.why));
  const P = 'Let my prayer be set forth before thee as incense; and the lifting up of my hands as the evening sacrifice.';
  if (qs('He prays at evening. ' + P).length !== 1) miss('a psalm with no quotation marks');
  if (qs('He prays: "' + P + '" (Psalms 141:2)').length || qs('Psalms 141:2\n' + P).length || qs('Psalms 141:2 ' + P).length) miss('a psalm with its marks, or under its name, is flagged');
  const S = (a, b) => new Set(Array.from({ length: b - a + 1 }, (_, i) => a + i));
  const B = { book: 'Ezra', chapter: 9, label: 'B', nums: S(3, 5), partner: new Set(), beside: [{ label: 'A', nums: S(1, 2) }, { label: 'C', nums: S(6, 7) }] };
  const C1 = { book: 'Ezra', chapter: 9, label: 'C′', nums: S(13, 13), partner: S(6, 7), beside: [{ label: 'A′', nums: S(10, 12) }, { label: 'D′', nums: S(14, 15) }] };
  const say = (t, o) => (sectionSlip(t, o) || {}).msg || '';
  if (!/begins with Ezra 9:1–2, which is A, and never names Ezra 9:5\.$/.test(say('The princes tell him (Ezra 9:1). They took wives (Ezra 9:2). He tears his garment (Ezra 9:3) and sits (Ezra 9:4).', B))) miss('B that tells A: ' + say('The princes tell him (Ezra 9:1). They took wives (Ezra 9:2). He tears his garment (Ezra 9:3) and sits (Ezra 9:4).', B));
  if (!/names none of its own/.test(say('He asks, should we again? (Ezra 9:14)', C1))) miss('C′ that speaks only of D′');
  for (const [t, o] of [['Less than they deserved (Ezra 9:13), and what he asks next rests on it (Ezra 9:14).', C1], ['As in the confession (Ezra 9:6-7), so here (Ezra 9:13).', C1], ['He tears his garment. No verse is named.', B], ['David says so (Psalm 9:1), and Ezra sits (Ezra 9:3).', B], ['The wives are told of (Ezra 9:2), so he tears his garment (Ezra 9:3) and sits (Ezra 9:4).', B], ['Moses wrote it (Deuteronomy 9:1). Ezra sits (Ezra 9:3).', B]]) if (say(t, o)) miss('right writing is flagged: ' + t + ' → ' + say(t, o));
  // the finished studies: their sections, by their own headings
  const NEW = /stray “|same words twice|Repeated twice|from [1-3A-Z][A-Za-z ]+ \d+:\d+$/i;
  for (const f of fs.readdirSync(path.join(dir, 'studies/notes'))) {
    const [, bk, chs] = /^([a-z]+)-(\d+)/.exec(f), name = bk[0].toUpperCase() + bk.slice(1), ch = Number(chs), id = books.find((b) => b.name === name).id, t = fs.readFileSync(path.join(dir, 'studies/notes', f), 'utf8');
    const vs = all.filter(([k]) => k.startsWith(id + '.' + ch + '.')).map(([k, text]) => ({ number: +k.split('.')[2], text }));
    for (const l of t.split('\n')) {
      for (const x of quoteSlips(l, { verses: vs, ref: (n) => name + ' ' + ch + ':' + n, elsewhere })) if (NEW.test(x.why)) miss(f + ': ' + x.why + ': ' + l.slice(0, 90));
      for (const x of (await rc.checkAll(l, { ...ctx, bookId: id, bookName: name, chapter: ch })).issues) if (NEW.test(x.msg)) miss(f + ': ' + x.msg);
    }
    const secs = [...t.matchAll(/^## ([A-GX][′″]?) · [A-Za-z]+ \d+:([\d–,a-d -]+?)(?: —.*)?$/gm)].map((m) => ({ label: m[1], nums: new Set(m[2].split(',').flatMap((x) => { const [a, b] = x.split('–').map((y) => parseInt(y, 10)); return [...S(a, b || a)]; })), body: t.slice(m.index + m[0].length).split('\n## ')[0] }));
    if (secs.length < 5) miss(f + ': its sections could not be read');
    secs.forEach((s, i) => s.body.split('\n').forEach((l) => {
      if (/^(Words|Connects|Still open|What it shows|Shows) — /.test(l)) return;
      const m = say(l, { book: name, chapter: ch, label: s.label, nums: s.nums, partner: new Set(secs.filter((x) => x !== s && x.label[0] === s.label[0]).flatMap((x) => [...x.nums])), beside: [secs[i - 1], secs[i + 1]].filter(Boolean) });
      if (m) miss(f + ': ' + m);
    }));
  }
}
// 11. v8.84.1: two verses of one sentence (Nehemiah 7:71 and 72), and no fix that undoes another: whatever is tapped, it comes to an end.
{
  const { quoteSlips } = await import(path.join(dir, 'quote-check.js'));
  const seven = { ...ctx, bookId: 'neh', bookName: 'Nehemiah', chapter: 7 }, miss = (m) => { bad++; console.log('TWO VERSES: ' + m); };
  const A = '"And some of the chief of the fathers gave to the treasure"', B = '"And that which the rest of the people gave"';
  const vs = all.filter(([k]) => k.startsWith('neh.7.')).map(([k, text]) => ({ number: +k.split('.')[2], text }));
  const asks = async (t) => (await rc.checkText(t, seven)).issues.filter((x) => x.kind === 'quote' || x.kind === 'missing');
  for (const r of ['Nehemiah 7:71 and 72', 'Nehemiah 7:71 & 72', '7:71 and 72', 'verses 71 and 72', 'Nehemiah 7:70, 71, and 72']) {
    const t = 'He uses ' + r + ' to compare ' + A + ' versus ' + B + '.';
    if ((await asks(t)).length || (!/verses/.test(r) && quoteSlips(t, { verses: vs, ref: (n) => 'Nehemiah 7:' + n }).length)) miss('right writing is flagged: ' + t);
  }
  for (const [t, n] of [['Ezra 2:3 and 12 priests', 1], ['Nehemiah 7:1 and 2 Kings 3:4', 1], ['Nehemiah 7:71 and 1,254 men', 1], ['Nehemiah 7:71 and 72 show', 2]]) if (rc.findRefs(t, seven)[0].parts.length !== n) miss('read wrongly: ' + t);
  if ((await asks('He names Nehemiah 7:71 and 90 in all.')).length) miss('a number after "and" is called a verse that is not there');
  for (const t of ['He uses Nehemiah 7:71 to compare ' + A + ' versus ' + B, 'He uses Nehemiah 7:72 to compare ' + A + ' versus ' + B, A + ' and ' + B + ' (Nehemiah 7:71)', 'Nehemiah 7:72 — ' + A + ' versus ' + B, A + ' (Nehemiah 7:72) ' + B]) {
    for (const last of [false, true]) {
      let x = t, n = 0;
      for (; n < 8; n++) { const q = (await asks(x)).filter((i) => i.fixes.length); if (!q.length) break; const i = last ? q[q.length - 1] : q[0]; x = rc.applyFix(x, i.fixes[0]); }
      if (n > 4) miss('the fixes never end: ' + t + ' → ' + x);
    }
  }
}
// 12. v8.84.2: a verse named in words, however it is written, is the verse meant; a slip of the keys in "verse" is said, and one tap writes the verse out.
{
  const { quoteSlips } = await import(path.join(dir, 'quote-check.js'));
  const seven = { ...ctx, bookId: 'neh', bookName: 'Nehemiah', chapter: 7 }, miss = (m) => { bad++; console.log('VERSE IN WORDS: ' + m); };
  const N = 'Nehemiah 7:';
  for (const [t, want] of [['verese 62 and 63 as', N + '62, 63'], ['vereses 62 show', N + '62'], ['vesre 62 shows', N + '62'], ['verses 62 to 64 show', N + '62–64'], ['verses 62 through 64', N + '62–64'], ['verses 62, 63, and 64', N + '62, 63, 64'],
    ['vs. 62 shows', N + '62'], ['vs 62 and 63', N + '62, 63'], ['ver. 62 shows', N + '62'], ['verse number 62', N + '62'], ['verse 62 or 63', N + '62, 63'], ['Nehemiah 7 verse 62', N + '62'], ['Nehemiah chapter 7, verses 62 and 63', N + '62, 63'],
    ['chapter 6 verses 2-4', 'Nehemiah 6:2–4'], ['Ezra 2 verse 5 shows', 'Ezra 2:5'], ['Hebrews, chapter 11, verse 17', 'Hebrews 11:17'], ['Nehemiah 7:62 through 64', N + '62–64'],
    ['versus 62 men', ''], ['48 vs 62', ''], ['Ezra vs 62 men', ''], ['very 62', ''], ['verse 3 to 10 men', N + '3']]) {
    const got = rc.findRefs('He writes ' + t, seven).map((r) => r.label).join('; ');
    if (got !== want) miss(t + ' → ' + (got || 'nothing') + ', not ' + (want || 'nothing'));
  }
  const his = 'These are identified by name in verese 62 and 63 as being "among those that were reckoned by genealogy" (Nehemiah 7:64) but "it was not found" (Nehemiah 7:64).';
  const r = rc.liveIssues(await rc.checkAll(his, seven), his, false).issues;
  if (r.length !== 1 || !/verese/.test(r[0].msg)) miss('the slip is not said once, while writing: ' + r.map((x) => x.msg).join(' | '));
  else { const t = rc.applyFix(his, r[0].fixes[0]); if (!/in Nehemiah 7:62, 63 as/.test(t) || (await rc.checkAll(t, seven)).issues.length) miss('one tap does not put it right: ' + t); }
  for (const t of ['In verse 64 he says "it was not found".', 'In verses 62 to 64 he says "it was not found".']) if (quoteSlips(t, { verses: all.filter(([x]) => x.startsWith('neh.7.')).map(([x, text]) => ({ number: +x.split('.')[2], text })), ref: (n) => N + n }).length) miss('its verse is named: ' + t);
  for (const [t, to] of [['The peoople came to the city.', 'people'], ['This chaptter is a list.', 'chapter'], ['We have various callings and plans.', '']]) { const x = (await rc.checkAll(t, seven)).issues.filter((i) => /Spelling/.test(i.msg)).map((i) => i.fixes[0].with).join(); if (x !== to) miss(t + ' → ' + x); }
}
if (bad) { console.log(bad + ' problem(s)'); process.exit(1); }
console.log('ok: no false alarms on a whole study, every planted mistake found, and a word note in a section box speaks only of that section; shortened book names are read, and Easton\'s entries raise no alarms');

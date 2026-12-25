// Check: 🔎 Find verses finds the scripture for real commentary (find-verses.js, v8.50.0). Run: node checks/find-verses.mjs
import fs from 'fs';
import { thoughts, verseFinder, topicsFor } from '../find-verses.js';
import { parseRefs } from '../subject-lists.js';
const R = new URL('../', import.meta.url), load = (f) => JSON.parse(fs.readFileSync(new URL(f, R)));
const vs = [];
for (const f of ['kjv-ot.json', 'kjv-nt.json']) load(f).books.forEach((b) => b.chapters.forEach((c) => c.verses.forEach((v) => vs.push([b.id + '.' + c.number + '.' + v.number, v.text]))));
const T = load('crossrefs-kjv-tsk.json').verses, F = verseFinder(vs), bad = [];
const chapter = (ch) => {
  const here = new Set(vs.map((x) => x[0]).filter((k) => k.startsWith(ch + '.'))), tied = new Map();
  here.forEach((k) => (T[k] || []).forEach((e) => e.r.forEach((r) => parseRefs(r).forEach((x) => { if (x.c1 === x.c2 && x.v2 - x.v1 <= 30) for (let v = x.v1; v <= x.v2; v++) { const q = x.book + '.' + x.c1 + '.' + v; if (!tied.has(q)) tied.set(q, k); } }))));
  return { here, tied };
};
const wants = (what, got, keys) => keys.forEach((k) => { if (!got.includes(k)) bad.push(what + ': ' + k + ' is not found (' + got.slice(0, 12).join(', ') + ')'); });
// 1. Where the rest of Scripture quotes a chapter: known quotations, by its words, by saying so, or reworded.
for (const [ch, keys] of Object.entries({
  'isa.53': ['jhn.12.38', 'rom.10.16', 'act.8.32', 'act.8.33', 'mat.8.17', 'luk.22.37', 'mrk.15.28', '1pe.2.24'],
  'psa.22': ['mat.27.46', 'mrk.15.34', 'mat.27.35', 'jhn.19.24', 'heb.2.12'],
  'isa.40': ['mat.3.3', 'mrk.1.3', 'luk.3.4', 'jhn.1.23', '1pe.1.24'],
  'jer.31': ['heb.8.8', 'heb.8.10', 'heb.10.16', 'mat.2.18'],
  'ezr.1': ['2ch.36.22', '2ch.36.23'], 'ezr.2': ['neh.7.6']
})) { const c = chapter(ch); wants('1 ' + ch, F.quotedElsewhere([...c.here], c.tied).slice(0, 30).map((x) => x.key), keys); }
// 2. Commentary in a person's own words, each thought by itself.
const finds = (ch, text) => { const c = chapter(ch); return thoughts(text).flatMap((t) => F.find(t, { ...c, limit: 6 }).map((x) => x.key)); };
wants('2 isa.53', finds('isa.53', 'he was burdened with all of the sins of his people as they turned away from him and ignored his words, resulting in him being a sin offering for them and those that believe in him.'),
  ['isa.53.3', 'isa.53.10', 'isa.53.11', '1pe.2.24', 'heb.9.28', 'rom.3.25', '1jn.2.2']);
wants('2 ezr.1', finds('ezr.1', 'God moved the heart of a foreign king to send them home.'), ['ezr.7.27', 'pro.21.1']);
wants('2 modern words', finds('psa.23', 'Do not worry about tomorrow because God will take care of you'), ['1pe.5.7']);
// 2b. A subject asked in plain words: the verses near the top, and its topics. "I pray thee" is not prayer.
const first = (q, n) => thoughts(q).flatMap((t) => F.find(t, { limit: n }).map((x) => x.key));
for (const q of ["prayer for those you don't know", 'prayer for those you don’t know', 'prayer for strangers', 'pray for people we have never met']) wants('2b ' + q, first(q, 7), ['1ti.2.1', 'eph.6.18', 'jhn.17.20']);
if (first('praying for others', 7).some((k) => ['act.8.34', '2ki.5.17'].includes(k))) bad.push('2b: “I pray thee” is taken for prayer');
wants('2b worry', first('worry about money', 7).length ? ['ok'] : [], ['ok']);
const topics = load('topics-torrey.json').topics;
for (const [q, name] of [["prayer for those you don't know", 'Prayer, Intercessory'], ['kindness to strangers', 'Hospitality'], ['worry about money', 'Care, Overmuch'], ['helping the poor', 'Poor, the'], ['being thankful', 'Thanksgiving'], ['This is Isaiah’s prophecy about Jesus', 'Prophecies Respecting Christ']])
  if ((topicsFor(q, topics)[0] || {}).name !== name) bad.push('2b: “' + q + '” is not under ' + name + ': ' + topicsFor(q, topics).map((t) => t.name));
// 3. Nothing to go on: nothing found, and no error.
for (const t of ['', '  ', '?!', 'and the of', '(Isaiah 53:5)']) if (finds('isa.53', t).length) bad.push('3: found something for “' + t + '”');
if (bad.length) { console.log('Find verses:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
console.log('ok: Find verses finds the known quotations of six chapters, and the verses for commentary and for subjects in plain words');

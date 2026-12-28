// ---------- Read the whole chapter for meaning (v8.56.0): the question, and reading Claude's answer ----------
// The checks in this app compare words. Ezra 9 had passed them, and a reader found 20 mistakes, 16 in the word notes, which nobody had read.
// Every box goes out in one copy, the answer comes back in one paste, and each correction is accepted or refused by the owner.
// No page in here (read-chapter-view.js is the window). Guarded by checks/read-chapter.mjs and checks/read-chapter-browser.js.
import { finder } from './corrections.js';

/** some: only the boxes not read yet are sent. name: "Ezra 9"; verses: [{ ref, text }], the chapter; boxes: [{ where, text, about }], about: "A (Ezra 9:1–2)" or ''. */
export function readPrompt({ name, verses, boxes, some }) {
  return 'I am studying ' + name + ' in the King James Bible. Below are the chapter and ' + (some ? 'the boxes I wrote or changed since you last read it' : 'everything I wrote about it, box by box') + '. Read every box for meaning, the key word notes as carefully as the rest, and find what is wrong. Use only the KJV.\n\n' +
    'WHAT IS WRONG\n' +
    '1. It says what the verses do not say, says the opposite, or goes further than they do.\n' +
    '2. A wrong person, number, place, time or order of events; the wrong one speaking.\n' +
    '3. A box about one section that tells the verses of another section, or never says what its own verses say.\n' +
    '4. A word that means something other than what I plainly meant, a misspelled name, a word left out or put in twice, a quotation that does not fit its sentence, a sentence that cannot be followed.\n' +
    '5. The KJV’s words without quotation marks, not word for word, or with the wrong verse.\n' +
    'Leave alone what is only a matter of opinion or style, and the lines a dictionary gave me (“word” (Hebrew …, H1234) means here: …). Do not praise anything and do not add thoughts of your own. If you are not sure that something is wrong, leave it out.\n\n' +
    'HOW TO ANSWER\n' +
    'My app reads your answer, so keep exactly to this form, all of it in one code block, with nothing before or after it:\n\n' +
    'READ: ' + name + '\n\n' +
    'BOX: the number of the box\nWRONG: my words that are wrong, copied exactly as they stand, from one box, long enough to stand there only once\n' +
    'RIGHT: what takes their place, keeping my own words wherever they are right (DELETE if they should simply go)\n' +
    'WHY: the reason, short and plain\nVERSES: the verses that show it, written in full, like ' + name + ':1; leave it empty if no verse is needed\n\n' +
    '(the next one the same way, beginning again with BOX)\n\nCORRECTIONS: how many you gave\n\n' +
    'One correction for each mistake, never two over the same words. WRONG and RIGHT must fit into the sentence around them. Quote the KJV exactly, in double quotation marks, each quotation with its verse after it, like (' + name + ':1). If nothing is wrong, answer only READ and CORRECTIONS: 0.\n\n' +
    name.toUpperCase() + ' (KJV)\n' + verses.map((v) => v.ref + ' ' + v.text).join('\n') + '\n\n' +
    'WHAT I WROTE\n' + boxes.map((b, i) => '\n[BOX ' + (i + 1) + '] ' + b.where + (b.about && !b.where.startsWith(b.about) ? ' · about ' + b.about : '') + '\n' + String(b.text).trim()).join('\n') + '\n';
}

const LABEL = /^[\s>*_#•-]*(READ|BOX|WRONG|RIGHT|WHY|VERSES|CORRECTIONS)[\s*_]*:[\s*_]*(.*)$/;
/** What was pasted: { name, said (the number Claude gave, or null), fixes: [{ box, find, text, why, verses }], broken, question: his own copy came back }. */
export function parseAnswer(raw) {
  const s = String(raw || '').replace(/\r/g, '').replace(/\u00a0/g, ' ');
  const out = { name: '', said: null, fixes: [], broken: 0, question: /^HOW TO ANSWER$/m.test(s) && /^WHAT I WROTE$/m.test(s) };
  if (out.question) return out;
  let cur = null, at = '';
  const all = [];
  s.split('\n').forEach((line) => {
    if (/^\s*(```.*|[-=—_*]{3,})\s*$/.test(line)) return;
    const m = LABEL.exec(line);
    if (!m) { if (cur && at) cur[at] += '\n' + line; return; }
    const v = m[2].replace(/\s*\*\*\s*$/, '');
    if (m[1] === 'READ') { out.name = v.trim(); at = ''; } else if (m[1] === 'CORRECTIONS') { const n = /\d+/.exec(v); out.said = n ? Number(n[0]) : null; at = ''; } else if (m[1] === 'BOX') { cur = { BOX: v }; all.push(cur); at = 'BOX'; } else if (cur) { at = m[1]; cur[at] = v; }
  });
  all.forEach((x) => {
    const t = (k) => (x[k] == null ? null : x[k].trim());
    const n = /\d+/.exec(x.BOX), find = t('WRONG');
    let text = t('RIGHT');
    if (!find || !text) { out.broken++; return; } // a line left empty: not known what was meant
    if (/^\W*DELETE\W*$/.test(text)) text = '';
    if (find === text) return; // nothing changes
    out.fixes.push({ box: n ? Number(n[0]) : 0, find, text, why: t('WHY') || '', verses: (t('VERSES') || '').replace(/^(none|empty|-|—|n\/a)\.?$/i, '') });
  });
  return out;
}

/** Every place the words stand in a text: [[start, end], …]; as copied, or with other quotation marks, spaces, or a verse the app wrote in. */
export function spansOf(text, find, label) {
  const t = String(text || ''), f = String(find || '');
  if (!f.trim()) return [];
  const out = [];
  for (let i = t.indexOf(f); i >= 0; i = t.indexOf(f, i + f.length)) out.push([i, i + f.length]);
  return out.length ? out : [...t.matchAll(finder(f, label))].filter((m) => m[0]).map((m) => [m.index, m.index + m[0].length]);
}
const unwrap = (s) => { const m = /^["“]([\s\S]*)["”]$/.exec(s); return m ? m[1] : null; };
/** Where a correction goes: { b, span, find, text } when there is exactly one place for it, else { why: 'none' | 'many', b }. The box Claude named
 *  is looked in first; then the others, in case the boxes have changed since. */
export function placeOf(boxes, fix, label) {
  const ways = [[fix.find, fix.text]];
  const a = unwrap(fix.find), z = unwrap(fix.text); // Claude put marks of its own around both
  if (a && z != null) ways.push([a, z]);
  const own = boxes.find((b) => b.where === fix.where);
  for (const [find, text] of ways) {
    const inOwn = own ? spansOf(own.text, find, label) : [];
    if (inOwn.length === 1) return { b: own, span: inOwn[0], text };
    if (inOwn.length > 1) return { why: 'many', b: own };
    const others = boxes.filter((b) => b !== own).flatMap((b) => spansOf(b.text, find, label).map((span) => ({ b, span, text })));
    if (others.length === 1) return others[0];
    if (others.length > 1) return { why: 'many', b: others[0].b };
  }
  return { why: 'none', b: own || null };
}
/** The text with the words changed there. Words taken out leave no double space behind. */
export function putAt(text, [a, z], now) {
  let before = text.slice(0, a), after = text.slice(z);
  if (!now) { if (/\s$/.test(before) || !before) after = after.replace(/^[ \t]+/, ''); if (/^[.,;:!?)]/.test(after)) before = before.replace(/[ \t]+$/, ''); }
  return before + now + after;
}

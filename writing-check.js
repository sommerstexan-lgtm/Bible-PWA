// ✓ Check writing: slips a reader would trip on (v8.11.6; its own file from v8.13.2, so it can be
// tested: checks/writing-check.mjs). Not every grammar rule, only ones that are nearly always
// right, each with its one-tap fix. opts: { vocab: { lower, freq } from the KJV, ok: words you said are fine }.
// v8.11.8: a typing slip, not a word the KJV lacks (map is not "man"): a key beside the right one
// (Gpd → God), two letters swapped (Lrod → Lord), or a letter left out (Lrd → Lord).
const WC_KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const WC_TWO = new Set('to of in is it he we me be by my so no do go up us an as at or on if am ye'.split(' '));
function wcNextKeys(a, b) {
  const at = (c) => { for (let r = 0; r < 3; r++) { const x = WC_KEYS[r].indexOf(c); if (x >= 0) return [r, x]; } return null; };
  const p = at(a), q = at(b);
  return !!(p && q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1 && !(p[0] === q[0] && p[1] === q[1]));
}
export function wcTypingSlip(typed, word) {
  if (typed.length === word.length) {
    const d = [];
    for (let i = 0; i < typed.length; i++) if (typed[i] !== word[i]) d.push(i);
    if (d.length === 1) return wcNextKeys(typed[d[0]], word[d[0]]);
    return d.length === 2 && d[1] === d[0] + 1 && typed[d[0]] === word[d[1]] && typed[d[1]] === word[d[0]];
  }
  if (typed.length + 1 === word.length && typed.length >= 3) {
    for (let i = 0; i < word.length; i++) if (word.slice(0, i) + word.slice(i + 1) === typed) return true;
  }
  return false;
}
// v8.84.2: a letter too many (peoople → people), in a word of 5 letters or more with no capital; an ending is none (callings). And the words of a study the KJV does not use.
const wcExtraLetter = (typed, word) => typed.length === word.length + 1 && typed.length >= 5 && typed[0] === word[0] && !(typed.startsWith(word) && /[sdrny]$/.test(typed)) && [...typed].some((c, i) => typed.slice(0, i) + typed.slice(i + 1) === word);
const WC_STUDY = ['verse', 'verses', 'chapter', 'chapters', 'section', 'sections', 'context', 'meaning', 'scripture', 'describes', 'repeated', 'because', 'writer', 'narrative'];
const WC_COMMON = { untill: 'until', recieve: 'receive', recieved: 'received', beleive: 'believe', beleived: 'believed', seperate: 'separate', seperated: 'separated',
  occured: 'occurred', definately: 'definitely', thier: 'their', truely: 'truly', begining: 'beginning', publically: 'publicly', priviledge: 'privilege',
  accross: 'across', tommorow: 'tomorrow', wich: 'which', becuase: 'because', beleif: 'belief', diciple: 'disciple', diciples: 'disciples', prophecied: 'prophesied',
  sacrafice: 'sacrifice', sacrafices: 'sacrifices', geneology: 'genealogy', geneologies: 'genealogies', annointed: 'anointed', annoint: 'anoint', comming: 'coming',
  writen: 'written', occassion: 'occasion', neccessary: 'necessary', untill_: 'until' };
// Words that are already more than one (these people, those cattle).
const WC_ONE_MANY = new Set(['people', 'cattle', 'sheep', 'deer', 'fish', 'folk', 'offspring', 'seed', 'kindred', 'clergy', 'swine', 'kine', 'police', 'youth', 'heathen', 'mankind', 'fowl', 'game', 'same', 'alone', 'only', 'all', 'both', 'two', 'three', 'four', 'five', 'six', 'seven', 'ten', 'twelve', 'few', 'many', 'other', 'last', 'first', 'very']);
export function writingCheck(text, opts) {
  const t = String(text || '');
  const out = [];
  const add = (start, end, to, why, word) => out.push({ start, end, from: t.slice(start, end), to, why, word: word || '' });
  const skip = [];
  // Quoted words are Scripture as written ("an house"): never "fixed". So are pictures and links.
  for (const mm of t.matchAll(/\[picture:[^\]]*\]|https?:\/\/\S+|"[^"\n]*"|“[^”\n]*”/g)) skip.push([mm.index, mm.index + mm[0].length]);
  let mm;
  // Spelling: a word the KJV does not have, one letter from a common KJV word (Gpd → God).
  const v = (opts && opts.vocab) || { lower: new Map(), freq: new Map() };
  const ok = (opts && opts.ok) || new Set();
  // v8.13.2: an English word is not a slip because the KJV does not use it (test, goes, min).
  const english = (opts && opts.english) || new Set();
  for (mm of t.matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)?/g)) {
    const w = mm[0], bare = w.replace(/['’]s$/i, ''), k = bare.toLowerCase();
    // v8.20.0: misspellings common enough to be in the English word list (untill, recieve).
    if (WC_COMMON[k] && !ok.has(k) && !v.lower.has(k)) { const c = WC_COMMON[k]; add(mm.index, mm.index + bare.length, /^[A-Z]/.test(bare) ? c.charAt(0).toUpperCase() + c.slice(1) : c, 'Spelling?', k); continue; }
    if (k.length < 2 || v.lower.has(k) || ok.has(k) || english.has(k)) continue;
    // v8.13.0: a two-letter slip (ro → to) only for the small words, and not KJV, NT and the like
    if (k.length === 2 && (/^[A-Z]{2}$/.test(bare) || !/^[a-z]/.test(k))) continue;
    let best = null, bf = 0;
    v.lower.forEach((kw, l) => {
      const f = v.freq.get(l) || 0;
      if (k.length === 2 && !WC_TWO.has(l)) return;
      // v8.66.0: a long word needs not be so common (stramge → strange)
      if (f >= (k.length >= 7 ? 20 : 150) && f > bf && wcTypingSlip(k, l)) { best = kw; bf = f; }
    });
    const low = /^[a-z]/.test(bare);
    if (!best && low) v.lower.forEach((kw, l) => { const f = v.freq.get(l) || 0; if (f >= (k.length >= 7 ? 20 : 150) && f > bf && wcExtraLetter(k, l)) { best = kw; bf = f; } });
    if (!best && k.length >= 4) best = WC_STUDY.find((l) => wcTypingSlip(k, l) || wcExtraLetter(k, l)) || null;
    // v8.13.0: an e kept before -ing (makeing → making, comeing → coming)
    if (!best && /eing$/.test(k) && v.lower.has(k.replace(/eing$/, 'ing'))) best = v.lower.get(k.replace(/eing$/, 'ing'));
    if (!best) continue;
    const cap = /^[A-Z]/.test(bare) ? best.charAt(0).toUpperCase() + best.slice(1) : best;
    add(mm.index, mm.index + bare.length, cap, 'Spelling?', k);
  }
  // The same word twice: "the the".
  for (mm of t.matchAll(/\b([A-Za-z]+)(\s+)\1\b/gi)) {
    if (/^(that|had)$/i.test(mm[1])) continue;
    add(mm.index, mm.index + mm[0].length, mm[1], 'Word twice');
  }
  // v8.53.4: the same verse named twice in a row: (Ezra 8:36) (Ezra 8:36).
  for (mm of t.matchAll(/(\((?:[1-3] )?[A-Z][A-Za-z ]*\d+:[\d, –-]+[a-d]?\))(?:[ \t]*\1)+/g)) add(mm.index, mm.index + mm[0].length, mm[1], 'The same verse named twice');
  // i on its own is I.
  for (mm of t.matchAll(/(?<![A-Za-z0-9’'.])i(?=[\s’',.!?;:]|$)/g)) add(mm.index, mm.index + 1, 'I', 'Capital I');
  // A sentence starts with a capital (not after v. vv. ch. e.g. i.e. cf. etc.).
  for (mm of t.matchAll(/(^|[^A-Za-z])([A-Za-z.]+)([.!?])(["”’)]*)([ \t]+)([a-z])/g)) {
    if (/^(vv?|ch|chs|e\.g|i\.e|cf|etc|ff|ca|vs|p|pp|no)$/i.test(mm[2]) || /\.\.$/.test(mm[2] + mm[3])) continue;
    const at = mm.index + mm[0].length - 1;
    if (/^vv?\.?\s?\d/.test(t.slice(at, at + 6))) continue; // "v3" is a verse
    add(at, at + 1, mm[6].toUpperCase(), 'Capital to start a sentence');
  }
  // A space after a full stop or comma: "result.Still" → "result. Still".
  for (mm of t.matchAll(/([a-z]{2,})([.,;!?])([A-Za-z]{2,})/g)) {
    if (mm[2] === '.' && /^(com|org|net|g|e)$/i.test(mm[3])) continue;
    const at = mm.index + mm[1].length;
    add(at, at + 1, mm[2] + ' ', 'Space after ' + (mm[2] === ',' ? 'a comma' : 'punctuation'));
  }
  // v8.20.0: a verse reference run into the next word: "Ezra 2:62.is" → "Ezra 2:62 is" (a full stop
  // there, before a small letter, was meant as a space); "2:62.The" → "2:62. The".
  for (mm of t.matchAll(/(\d)([.,;])([A-Za-z]{2,})/g)) {
    const at = mm.index + 1;
    if (/^[a-z]/.test(mm[3]) && mm[2] === '.') add(at, at + 1, ' ', 'Space after the reference');
    else add(at, at + 1, mm[2] + ' ', 'Space after ' + (mm[2] === ',' ? 'a comma' : 'punctuation'));
  }
  // v8.20.0: "these" or "those" before one of a thing: "these priest should" → "these priests".
  for (mm of t.matchAll(/\b(these|those)\s+([a-z]{3,})(?=\s+(?:should|shall|were|are|had|have|did|could|would|will|must|may|might|said|came|went|which|that|who|whom)\b|\s*[.,;:!?"“”]|$)/gi)) {
    const w = mm[2];
    if (/(s|ss|us|is)$/.test(w) || /(men|ren)$/.test(w) || WC_ONE_MANY.has(w.toLowerCase())) continue;
    const pl = /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(sh|ch|x|z)$/.test(w) ? w + 'es' : /man$/.test(w) ? w.slice(0, -3) + 'men' : w + 's';
    if (!(v.lower.has(pl) || english.has(pl)) || v.lower.has(w) && !(v.lower.has(pl))) continue;
    const at = mm.index + mm[0].length - w.length;
    add(at, at + w.length, pl, '“' + mm[1].toLowerCase() + '” goes with more than one');
  }
  // No space before punctuation: "word ," → "word,".
  for (mm of t.matchAll(/([A-Za-z])([ \t]+)([,.;!?])(?=\s|$)/g)) add(mm.index + 1, mm.index + 1 + mm[2].length + 1, mm[3], 'No space before ' + mm[3]);
  // Two spaces between words.
  for (mm of t.matchAll(/(\S)( {2,})(?=\S)/g)) if (!/^\s*\|/.test(t.slice(t.lastIndexOf('\n', mm.index) + 1))) add(mm.index + 1, mm.index + 1 + mm[2].length, ' ', 'Two spaces');
  // a / an.
  for (mm of t.matchAll(/\b([Aa])\s+([A-Za-z]+)/g)) {
    if (/^[aeiou]/i.test(mm[2]) && !/^(one|once|uni|use|usu|uti|ur|eu|ewe)/i.test(mm[2]) && mm[2].length > 1) add(mm.index, mm.index + 1, mm[1] === 'A' ? 'An' : 'an', '“an” before a vowel sound');
  }
  for (mm of t.matchAll(/\b([Aa]n)\s+([A-Za-z]+)/g)) {
    if (/^[b-df-hj-np-tv-z]/i.test(mm[2]) && !/^(hour|honest|hono|heir|herb)/i.test(mm[2]) && !/^[A-Z]+$/.test(mm[2])) add(mm.index, mm.index + 2, mm[1] === 'An' ? 'A' : 'a', '“a” before a consonant sound');
  }
  // Common slips.
  for (mm of t.matchAll(/\b(should|could|would|must|might)\s+of\b/gi)) add(mm.index, mm.index + mm[0].length, mm[1] + ' have', '“' + mm[1].toLowerCase() + ' have”');
  for (mm of t.matchAll(/\balot\b/gi)) add(mm.index, mm.index + 4, mm[0][0] === 'A' ? 'A lot' : 'a lot', '“a lot” is two words');
  for (mm of t.matchAll(/\b(Gods)\s+(house|word|words|people|law|will|name|spirit|hand|glory|plan|work|kingdom|temple|love|grace|promise|servant|servants)\b/g)) add(mm.index, mm.index + 4, 'God’s', 'God’s (belonging to God)');
  // v8.54.0: words left out or changed about, that a reader stops at. Each is nearly always wrong wherever it stands. to: null: only you know the word.
  const gap = (mm, to, why) => { add(mm.index, mm.index + mm[0].length, to, why); out[out.length - 1].guess = true; };
  for (mm of t.matchAll(/\b(?:do|does|did|doing|obey|obeys|obeyed|keep|keeps|follow|followed|finish|finished) what (?:has|had|have) (?:demanded|commanded|asked|instructed|ordered|required|promised|told|said|spoken)\b/gi)) gap(mm, null, 'A word is missing after “what”: who?');
  for (mm of t.matchAll(/\b(?:when|where|if|because|while|until) (?:we|they|he|she) (?:the|a|an)\b(?! (?:people|chosen|lord|king|faithful|redeemed)\b)/gi)) gap(mm, null, 'A word is missing: what is done here?');
  for (mm of t.matchAll(/\b(large|great|small|huge|vast|good) of (amount|number|quantity|deal|sum|portion)s?\b/gi)) gap(mm, mm[0].replace(/ of /i, ' '), 'An “of” too many');
  for (mm of t.matchAll(/\b(more|less|better|greater|rather|other|larger|smaller|stronger|higher|fewer) then (?=(?:the|a|an|any|all|his|her|their|our|my|your|him|them|us|he|we|they|God)\b)/gi)) { const at = mm.index + mm[1].length + 1; add(at, at + 4, 'than', '“' + mm[1].toLowerCase() + ' than”'); out[out.length - 1].guess = true; }
  // v8.57.0: "used twice a for significance"; "a way to escape to escape bondage"; "repeated twice" for a thing that stands there two times.
  for (mm of t.matchAll(/(?<=[a-z,] )an? (?=(?:for|of|to|with|from|by|and|or|is|was|are|were|the|because|than)\b)/g)) gap(mm, '', 'A stray “' + mm[0].trim() + '”');
  for (mm of t.matchAll(/\b([a-z]+ [a-z]+(?: [a-z]+)?) \1\b/gi)) if (!/^(?:and|by|for|upon|over|on|day|again)\b/i.test(mm[1])) gap(mm, mm[1], 'The same words twice');
  for (mm of t.matchAll(/\brepeated (twice|two times)\b/gi)) gap(mm, 'used ' + mm[1], 'Repeated twice is three times in all. If it stands there two times');
  for (mm of t.matchAll(/\btheir (?=(?:is|are|was|were)\b)/gi)) { add(mm.index, mm.index + 5, mm[0][0] === 'T' ? 'There' : 'there', '“there”, not “their”'); out[out.length - 1].guess = true; }
  for (mm of t.matchAll(/\b(we|they) was\b/gi)) gap(mm, mm[1] + ' were', '“' + mm[1].toLowerCase() + ' were”');
  // A sentence that begins after a quotation and its verse: … (Ezra 8:36). and improved
  for (mm of t.matchAll(/\d[a-d]?\)[.!?]([ \t]+)([a-z])/g)) {
    const at = mm.index + mm[0].length - 1;
    if (!/^vv?\.?\s?\d/.test(t.slice(at, at + 6))) add(at, at + 1, mm[2].toUpperCase(), 'Capital to start a sentence');
  }
  // The same sentence of your own twice in one box. A whole document repeats its boxes, and is not asked.
  if (!/^## /m.test(t)) {
    const had = new Set();
    for (mm of t.matchAll(/[^.!?\n]+[.!?]+["”’)]*/g)) {
      const s = mm[0].trim(), k = s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (/["“”]/.test(s) || k.split(' ').length < 7) continue;
      if (had.has(k)) gap(mm, '', 'The same sentence twice'); else had.add(k);
    }
  }
  // One finding per place, in note order.
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept = [];
  let last = -1;
  out.forEach((x) => { if (x.start >= last && !skip.some(([s, e]) => x.start < e && x.end > s)) { kept.push(x); last = x.end; } });
  return kept;
}

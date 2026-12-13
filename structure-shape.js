/* structure-shape.js – KJV Study PWA v7.1.1
   The shape of a literary-structure outline: how deep each section sits in the ladder,
   which sections pair, what is missing (balance check), the words two paired sections
   share, and the AI prompts for a chapter outline and a whole-book outline.
   Pure functions only (no DOM), so every outline already saved can be drawn as it is.
*/

// ---------- Outline text vs. study notes ----------
// An AI answer (or your own typing) may add study notes after the outline, below a line of
// three dashes. Only the lines above that line are outline sections.
const NOTES_MARK_RE = /^\s*(?:-{3,}|—{2,}|–{3,}|_{3,}|study notes\s*:?)\s*$/i;

// v7.7.1: an answer copied from a chat page often loses its --- line (the page draws it as a
// divider, which does not copy). Then the notes start at their first labelled line. None of
// these can be an outline line, which always has a label and then verses.
const NOTES_START_RE = /^\s*(?:[-*•]\s*)?(?:\*\*)?(?:pair\s+[^:\n]{1,20}:|(?:center|centre|confidence|balance)\s*:|sub-?sections\s*:|sub\s+\S+?\.\d+\s|inner(?:\s+shape)?\s+[^:\n]{1,12}:)/i;

export function splitOutlineNotes(text) {
  const lines = String(text || '').split(/\n/);
  const i = lines.findIndex((l) => NOTES_MARK_RE.test(l));
  if (i < 0) {
    const j = lines.findIndex((l) => NOTES_START_RE.test(l));
    if (j < 0) return { outline: lines.join('\n'), notes: '', markLine: -1 };
    return { outline: lines.slice(0, j).join('\n'), notes: lines.slice(j).join('\n').trim(), markLine: j };
  }
  return {
    outline: lines.slice(0, i).join('\n'),
    notes: lines.slice(i + 1).join('\n').trim(),
    markLine: i
  };
}

// Study notes as data: "Pair A/A′: …", "Center: …", "Confidence: …", "Balance: …".
// v7.7.0: subsections inside a section — "Subsections:", "Sub D.1  23  note", "Inner D: triad | …".
// Anything else is kept as plain lines.
const SUB_PATTERNS = ['chiasm', 'parallel', 'triad', 'inclusio'];
const SUB_RANGE = '(?:\\d+\\s*:\\s*)?\\d+[a-d]?(?:\\s*[-–—]\\s*(?:\\d+\\s*:\\s*)?\\d+[a-d]?)?';
const SUB_LINE_RE = new RegExp('^sub\\s+(\\S+?)\\s*\\.\\s*(\\d+)\\s*[:.)]?\\s+(' + SUB_RANGE + ')(?=\\s|$|[—–-])\\s*(?:[—–-]\\s*)?(.*)$', 'i');
// The section a subsection belongs to, as a key: "d′" → "D′".
export function subParentKey(label) {
  return fixPrimes(String(label || '').trim()).toUpperCase();
}
export function parseStudyNotes(notesText) {
  const out = { pairs: {}, center: '', confidence: '', balance: '', other: [], subs: {} };
  let last = null;
  const subOf = (key) => {
    if (!out.subs[key]) out.subs[key] = { items: [], pattern: '', inner: '' };
    return out.subs[key];
  };
  String(notesText || '').split(/\n/).forEach((raw) => {
    const line = raw.trim().replace(/^[-*•]\s*/, '').replace(/\*\*/g, '');
    if (!line) { last = null; return; }
    if (/^study notes\s*:?$/i.test(line)) return;
    // "Subsections:" / "Subsections: none" only opens the block; it is not shown as a note.
    if (/^sub-?sections\s*:?\s*(?:none\.?)?\s*$/i.test(line)) { last = null; return; }
    let s = line.match(SUB_LINE_RE);
    if (s) {
      const key = subParentKey(s[1]);
      const item = { label: key + '.' + s[2], range: s[3].replace(/\s+/g, '').replace(/[–—]/g, '-'), note: s[4].trim() };
      const g = subOf(key);
      // v7.16.1: an answer that lists the Subsections twice (an AI restating PART 3, or the block
      // pasted twice) used to show every part twice: in the sidebar, Chapter study, Shape and the
      // Narrator. One label is one part: the first line wins, a repeat is noted, not added.
      const prev = g.items.find((it) => it.label === item.label);
      if (prev) {
        if (prev.range !== item.range) (g.dupes || (g.dupes = [])).push(item);
        else if (!prev.note && item.note) prev.note = item.note;
        last = { kind: 'skip' };
        return;
      }
      g.items.push(item);
      last = { kind: 'sub', item };
      return;
    }
    s = line.match(/^inner(?:\s+shape)?\s+([^:]+?)\s*:\s*(.*)$/i);
    if (s) {
      const g = subOf(subParentKey(s[1]));
      g.inner = s[2].trim();
      const first = g.inner.split('|')[0].trim().toLowerCase();
      g.pattern = SUB_PATTERNS.find((p) => first.startsWith(p)) || '';
      last = { kind: 'inner', g };
      return;
    }
    let m = line.match(/^pair\s+([^:]+?)\s*:\s*(.*)$/i);
    if (m) {
      const key = pairKey(m[1].split(/\s*(?:\/|↔|<->|-|–|—|&|and)\s*/i)[0]);
      if (key) { out.pairs[key] = m[2]; last = { kind: 'pair', key }; return; }
    }
    m = line.match(/^(center|centre|confidence|balance)\s*:\s*(.*)$/i);
    if (m) {
      const k = m[1].toLowerCase() === 'centre' ? 'center' : m[1].toLowerCase();
      out[k] = m[2];
      last = { kind: k };
      return;
    }
    // A wrapped line continues the item above it.
    if (last && last.kind === 'pair') out.pairs[last.key] += ' ' + line;
    else if (last && last.kind === 'sub') last.item.note += (last.item.note ? ' ' : '') + line;
    else if (last && last.kind === 'inner') last.g.inner += ' ' + line;
    else if (last && last.kind === 'skip') { /* wrapped line of a repeated Sub line */ }
    else if (last) out[last.kind] += ' ' + line;
    else out.other.push(line);
  });
  return out;
}

// ---------- Labels ----------
function fixPrimes(s) {
  return String(s || '')
    .replace(/(?:′′|''|’’|‘‘|[\x22“”ʺ˝])/g, '″')
    .replace(/['’‘´`ʹ]/g, '′');
}
export function labelPartsOf(label) {
  return String(label || '').split('/').map((p) => fixPrimes(p.trim())).filter(Boolean);
}
// "B′" -> { base: "B", primes: 1 }
function partInfo(part) {
  const p = fixPrimes(part);
  const m = p.match(/^(.*?)([′″]*)$/);
  const primes = (m[2] || '').replace(/″/g, '′′').length;
  return { base: m[1], primes };
}
function pairKey(label) {
  const parts = labelPartsOf(label);
  return parts.length ? partInfo(parts[0]).base.toUpperCase() : '';
}

// ---------- Verse ranges (whole verses; 13a/13b keep their part letter) ----------
function point(s) {
  const t = String(s || '').trim();
  const after = t.includes(':') ? t.split(':').pop() : t;
  const m = after.match(/(\d+)\s*([a-d])?/i);
  return m ? { v: Number(m[1]), part: (m[2] || '').toLowerCase() } : null;
}
export function rangeSpan(range) {
  const parts = String(range || '').replace(/\s+/g, '').replace(/[–—]/g, '-').split('-');
  const a = point(parts[0]);
  if (!a) return null;
  const b = point(parts[parts.length - 1]) || a;
  // "9:30-10:5" runs into the next chapter: keep the end past the start.
  const crosses = parts.length > 1 && String(parts[0]).includes(':') && String(parts[parts.length - 1]).includes(':') &&
    String(parts[0]).split(':')[0] !== String(parts[parts.length - 1]).split(':')[0];
  return { start: a, end: crosses ? { v: 9999, part: '' } : (b.v < a.v ? a : b) };
}

// ---------- Subsections (v7.7.0) ----------
// The parts of one outline section, from the study notes, checked against the section's verses.
// Returns null when the section has no subsections, else
// { items: [{ label, range, note }], pattern, inner, issues: [text] }.
export function subsectionsFor(notes, el) {
  if (!notes || !notes.subs || !el) return null;
  const parts = labelPartsOf(el.label);
  let g = notes.subs[subParentKey(el.label)];
  if (!g) for (const p of parts) { if (notes.subs[subParentKey(p)]) { g = notes.subs[subParentKey(p)]; break; } }
  if (!g || g.items.length < 2) return null;
  const issues = [];
  (g.dupes || []).forEach((d) => {
    const first = g.items.find((it) => it.label === d.label);
    issues.push(d.label + ' is listed twice (' + (first ? first.range.replace(/-/g, '–') : '?') + ' and ' + d.range.replace(/-/g, '–') + '); the first is used.');
  });
  const parent = rangeSpan(el.range);
  if (parent) {
    const pa = parent.start.v;
    const pb = parent.end.v;
    const owners = new Map();
    g.items.forEach((it) => {
      const sp = rangeSpan(it.range);
      if (!sp) { issues.push(it.label + ': verses not understood (' + it.range + ').'); return; }
      if (sp.start.v < pa || sp.end.v > pb) issues.push(it.label + ' (' + it.range.replace(/-/g, '–') + ') reaches outside ' + el.label + ' (' + String(el.range).replace(/-/g, '–') + ').');
      for (let v = Math.max(sp.start.v, pa); v <= Math.min(sp.end.v, pb); v++) {
        const part = v === sp.start.v && sp.start.part ? sp.start.part : (v === sp.end.v && sp.end.part ? sp.end.part : '');
        if (!owners.has(v)) owners.set(v, []);
        owners.get(v).push(part);
      }
    });
    const gaps = [];
    for (let v = pa; v <= pb && pb < 9999; v++) if (!owners.has(v)) gaps.push(v);
    if (gaps.length) issues.push('Not in any part of ' + el.label + ': ' + runs(gaps) + '.');
    const doubles = [];
    owners.forEach((list, v) => {
      if (list.length < 2) return;
      if (!(list.length === 2 && list[0] && list[1] && list[0] !== list[1])) doubles.push('v.' + v);
    });
    if (doubles.length) issues.push('In two parts of ' + el.label + ': ' + doubles.join(', ') + '.');
  }
  return { items: g.items, pattern: g.pattern, inner: g.inner, issues };
}
export function subPatternLabel(pattern) {
  return pattern === 'chiasm' ? 'chiasm' : pattern === 'parallel' ? 'parallel' : pattern === 'triad' ? 'triad' : pattern === 'inclusio' ? 'framed (inclusio)' : '';
}

// ---------- Shape ----------
// Returns { kind, rows, issues, centerLabel }.
//  kind: 'concentric' (A B C X C′ B′ A′), 'parallel' (A B C A′ B′ C′) or 'list' (no pairs).
//  rows: [{ el, index, label, base, depth, ghost, partnerIndex, colorIndex, isCenter }]
//  A ghost row stands where a missing partner would be (B with no B′ shows "no B′" there).
export function shapeOf(structure, opts = {}) {
  const els = (structure && Array.isArray(structure.elements)) ? structure.elements : [];
  const info = els.map((el, index) => {
    const parts = labelPartsOf(el.label).map(partInfo);
    const first = parts[0] || { base: el.label || '?', primes: 0 };
    return { el, index, parts, base: first.base.toUpperCase(), primes: first.primes };
  });

  // Which bases appear, and in which form.
  const byBase = new Map();
  info.forEach((it) => {
    it.parts.forEach((p) => {
      const b = p.base.toUpperCase();
      if (!byBase.has(b)) byBase.set(b, { plain: [], primed: [] });
      (p.primes ? byBase.get(b).primed : byBase.get(b).plain).push(it.index);
    });
  });
  const paired = [...byBase.values()].some((g) => g.plain.length && g.primed.length);

  // The center: X, or the outline's own center label, or (for a concentric outline) the one
  // unpaired section that sits between the two halves.
  let centerIdx = info.findIndex((it) => it.base === 'X' && !it.primes);
  if (centerIdx < 0 && structure && structure.center) {
    centerIdx = info.findIndex((it) => it.el.label === structure.center);
  }

  // Order of bases in the first half sets the depth: A outermost.
  const firstSeen = [];
  info.forEach((it) => {
    if (it.index === centerIdx) return;
    it.parts.forEach((p) => {
      const b = p.base.toUpperCase();
      if (!p.primes && !firstSeen.includes(b)) firstSeen.push(b);
    });
  });
  // Bases that appear only primed (C′ with no C) still need a depth: slot them by letter.
  [...byBase.keys()].forEach((b) => {
    if (!firstSeen.includes(b) && !(centerIdx >= 0 && info[centerIdx].base === b)) firstSeen.push(b);
  });
  const letterOrder = (b) => (/^[A-Z]$/.test(b) ? b.charCodeAt(0) - 65 : 100);
  const sortedBases = firstSeen.slice().sort((x, y) => letterOrder(x) - letterOrder(y) || firstSeen.indexOf(x) - firstSeen.indexOf(y));
  const depthOf = new Map(sortedBases.map((b, i) => [b, i]));
  const maxDepth = sortedBases.length;

  // Parallel or concentric: compare the order of primed sections with the order of their bases.
  const primedOrder = info.filter((it) => it.primes && it.index !== centerIdx).map((it) => depthOf.get(it.base));
  let ascending = 0;
  let descending = 0;
  for (let i = 1; i < primedOrder.length; i++) {
    if (primedOrder[i] > primedOrder[i - 1]) ascending++;
    if (primedOrder[i] < primedOrder[i - 1]) descending++;
  }
  let kind = !paired ? 'list' : (ascending > descending ? 'parallel' : 'concentric');
  if (kind === 'concentric' && centerIdx < 0) {
    // No X: the center is the one unpaired section standing between the innermost pair's two
    // halves (A B C Y C′ B′ A′ → Y). None, or more than one, means there is no single center
    // (A B C C′ A′ has none; B is not the center).
    const firstPrimed = info.findIndex((it) => it.primes);
    const before = info.slice(0, firstPrimed < 0 ? info.length : firstPrimed);
    let lastPaired = -1;
    before.forEach((it, i) => { if (!it.primes && (byBase.get(it.base) || { primed: [] }).primed.length) lastPaired = i; });
    const cand = before.slice(lastPaired + 1).filter((it) => !(byBase.get(it.base) || { primed: [] }).primed.length);
    if (cand.length === 1) centerIdx = cand[0].index;
  }

  const colorOf = new Map(sortedBases.map((b, i) => [b, i]));
  const rows = info.map((it) => {
    const isCenter = it.index === centerIdx;
    const g = byBase.get(it.base) || { plain: [], primed: [] };
    const partners = (it.primes ? g.plain : g.primed).filter((i) => i !== it.index);
    return {
      el: it.el,
      index: it.index,
      label: it.el.label,
      base: it.base,
      depth: kind === 'list' ? 0 : (isCenter ? maxDepth : (kind === 'parallel' ? 0 : depthOf.get(it.base) || 0)),
      ghost: false,
      partnerIndex: partners.length ? partners[0] : -1,
      colorIndex: isCenter ? -1 : (colorOf.has(it.base) ? colorOf.get(it.base) : 0),
      isCenter
    };
  });

  // Balance check.
  const issues = [];
  const centerBase = centerIdx >= 0 ? info[centerIdx].base : '';
  if (kind !== 'list') {
    sortedBases.forEach((b) => {
      if (b === centerBase) return;
      const g = byBase.get(b);
      if (!g) return;
      if (g.plain.length && !g.primed.length) issues.push({ kind: 'missing', base: b, missing: b + '′', text: b + ' has no partner ' + b + '′.' });
      if (!g.plain.length && g.primed.length) issues.push({ kind: 'missing', base: b, missing: b, text: b + '′ has no partner ' + b + '.' });
    });
    if (kind === 'concentric' && primedOrder.length > 1 && ascending > 0) {
      const names = info.filter((it) => it.primes && it.index !== centerIdx).map((it) => it.el.label);
      issues.push({ kind: 'order', text: 'The second half is not in mirror order (' + names.join(', ') + '). A mirror runs back out from the center: …C′, B′, A′.' });
    }
  }

  // Coverage: every verse in exactly one section (a split verse 13a/13b may be shared).
  const verseCount = Number(opts.verseCount || 0);
  if (verseCount > 0 && !opts.bookLevel) {
    const owners = new Map();
    els.forEach((el) => {
      const sp = rangeSpan(el.range);
      if (!sp) return;
      const end = Math.min(sp.end.v, verseCount);
      for (let v = sp.start.v; v <= end; v++) {
        const part = v === sp.start.v && sp.start.part ? sp.start.part : (v === sp.end.v && sp.end.part ? sp.end.part : '');
        if (!owners.has(v)) owners.set(v, []);
        owners.get(v).push({ label: el.label, part });
      }
    });
    const gaps = [];
    for (let v = 1; v <= verseCount; v++) if (!owners.has(v)) gaps.push(v);
    if (gaps.length) issues.push({ kind: 'gap', text: 'Not in any section: ' + runs(gaps) + '.' });
    const doubles = [];
    owners.forEach((list, v) => {
      if (list.length < 2) return;
      const parts = list.map((o) => o.part);
      const cleanSplit = list.length === 2 && parts[0] && parts[1] && parts[0] !== parts[1];
      if (!cleanSplit) doubles.push('verse ' + v + ' (' + list.map((o) => o.label).join(', ') + ')');
    });
    if (doubles.length) issues.push({ kind: 'overlap', text: 'In two sections: ' + doubles.join('; ') + '. Use 13a / 13b to split a verse.' });
  }

  // Ghost rows where missing partners would stand.
  const shown = rows.slice();
  if (kind === 'concentric') {
    const centerPos = () => shown.findIndex((r) => r.isCenter);
    issues.filter((x) => x.kind === 'missing').forEach((x) => {
      const d = depthOf.get(x.base) || 0;
      const ghost = { el: null, index: -1, label: x.missing, base: x.base, depth: d, ghost: true, partnerIndex: -1, colorIndex: colorOf.get(x.base) || 0, isCenter: false };
      const cp = centerPos();
      if (/′$/.test(x.missing)) {
        // After the center, before the first row that sits shallower.
        let at = shown.length;
        for (let i = (cp < 0 ? 0 : cp + 1); i < shown.length; i++) {
          if (shown[i].depth < d) { at = i; break; }
        }
        ghost.partnerIndex = rows.findIndex((r) => r.base === x.base && !r.isCenter);
        shown.splice(at, 0, ghost);
      } else {
        // Before the center, after the last row that sits shallower.
        let at = cp < 0 ? 0 : cp;
        for (let i = (cp < 0 ? shown.length : cp) - 1; i >= 0; i--) {
          if (shown[i].depth < d) { at = i + 1; break; }
          at = i;
        }
        ghost.partnerIndex = rows.findIndex((r) => r.base === x.base && !r.isCenter);
        shown.splice(at, 0, ghost);
      }
    });
  }

  return { kind, rows: shown, issues, centerLabel: centerIdx >= 0 ? info[centerIdx].el.label : '', maxDepth };
}

function runs(nums) {
  const out = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    out.push(i === j ? ('v.' + nums[i]) : ('vv.' + nums[i] + '–' + nums[j]));
    i = j;
  }
  return out.join(', ');
}

// One-line verdict for lists: '✓ balanced' or '⚠ 2 to check'.
export function balanceSummary(shape) {
  if (!shape) return '';
  if (shape.kind === 'list') return 'List (no pairs)';
  return shape.issues.length ? ('⚠ ' + shape.issues.length + ' to check') : '✓ Balanced';
}

// ---------- Echo words: what two paired sections share ----------
const STOP = new Set(('lord god man men day put set get yet nor own saw see way why how far say new old son sons ' +
  'the and for that his her him they them their was were unto with which shall all not but this ' +
  'thou thee thy you said from are have had into upon also then when there what who whom even out its our ' +
  'she hath doth did shalt wilt will would should may might let came come went made make before after ' +
  'over under thereof therein these those than being been because neither nor every any one two three ' +
  'thine mine yea now therefore wherefore saying behold king children').split(' '));
// "house" and "houses", "prepare" and "prepared" share a stem (v7.3.0: drop a final e too).
export function stem(w) {
  return String(w || '').toLowerCase().replace(/ies$/, 'y').replace(/(?:eth|est|ing|edst|ed|es|s)$/, '').replace(/e$/, '').slice(0, 6);
}
// v7.4.0: words used more than once inside one section, most used first.
export function repeatedWords(text, max = 10) {
  const counts = new Map();
  (String(text || '').toLowerCase().match(/[a-z]+/g) || []).forEach((w) => {
    if (w.length < 3 || STOP.has(w)) return;
    const s = stem(w);
    const c = counts.get(s);
    if (c) c.count++;
    else counts.set(s, { word: w, stem: s, count: 1 });
  });
  return [...counts.values()].filter((c) => c.count >= 2).sort((a, b) => b.count - a.count).slice(0, max);
}
export function echoWords(textA, textB, max = 14) {
  const words = (t) => (String(t || '').toLowerCase().match(/[a-z]+/g) || []).filter((w) => w.length >= 3 && !STOP.has(w));
  const bStems = new Set(words(textB).map(stem));
  const seen = new Set();
  const out = [];
  words(textA).forEach((w) => {
    const s = stem(w);
    if (!bStems.has(s) || seen.has(s)) return;
    seen.add(s);
    out.push(w);
  });
  return out.slice(0, max);
}

// v7.46.0: phrases two sections share. A phrase is a run of two or more words found in both,
// inside one verse, that holds at least two words of weight. Here "Lord", "God", "king" and
// "children" count (the song of the Lord, the children of Israel); joining words such as
// "of the" or "and he" never make a phrase on their own and are trimmed from its ends.
const JOIN = new Set(('the a an and of to in on at by for from with unto upon into that this these those it its ' +
  'he him his she her they them their we us our ye you your thou thee thy i me my is was were be been are am ' +
  'hath had have has shall will would should not no nor but or so as also then when which who whom what ' +
  'all even there therefore wherefore yea lo behold did do doth').split(' '));
const phraseKey = (w) => (w.length >= 3 ? stem(w) : w.toLowerCase());
export function phraseTokens(text) {
  return (String(text || '').match(/[A-Za-z]+/g) || []).map((w) => ({ w, k: phraseKey(w), join: JOIN.has(w.toLowerCase()) }));
}
export function sharedPhrases(versesA, versesB, max = 30) {
  const MAXN = 14;
  const grams = (verses) => {
    const counts = new Map();
    verses.forEach((v) => {
      const t = phraseTokens(v).map((x) => x.k);
      for (let i = 0; i < t.length; i++) {
        for (let n = 2; n <= MAXN && i + n <= t.length; n++) {
          const key = t.slice(i, i + n).join(' ');
          counts.set(key, (counts.get(key) || 0) + 1);
        }
      }
    });
    return counts;
  };
  const inA = grams(versesA);
  const inB = grams(versesB);
  const found = new Map();
  versesA.forEach((v) => {
    const t = phraseTokens(v);
    for (let i = 0; i < t.length; i++) {
      let best = 0;
      for (let n = 2; n <= MAXN && i + n <= t.length; n++) {
        if (inB.has(t.slice(i, i + n).map((x) => x.k).join(' '))) best = n;
      }
      if (!best) continue;
      let a = i;
      let b = i + best;
      while (a < b && t[a].join) a++;
      while (b > a && t[b - 1].join) b--;
      const run = t.slice(a, b);
      if (run.length < 2 || run.filter((x) => !x.join).length < 2) continue;
      const key = run.map((x) => x.k).join(' ');
      if (!found.has(key)) found.set(key, { text: run.map((x) => x.w).join(' '), key, words: run.length, order: found.size });
    }
  });
  const list = [...found.values()];
  // Keep only the longest form: "burnt offering" is left out when "the burnt offering began" is shown.
  const kept = list.filter((p) => !list.some((q) => q !== p && q.words > p.words && (' ' + q.key + ' ').includes(' ' + p.key + ' ')));
  kept.forEach((p) => { p.countA = inA.get(p.key) || 0; p.countB = inB.get(p.key) || 0; });
  return kept.sort((x, y) => y.words - x.words || x.order - y.order).slice(0, max);
}

// "Center: Center: …" → "…"
export function stripCenterWord(text) {
  return String(text || '').replace(/^\s*(?:(?:the\s+)?(?:center|centre)\s*[:.—–-]\s*)+/i, '');
}

// ---------- AI prompts ----------
// v7.7.0: the inner shape of a section (subsections), written after Balance so older
// versions of the app, and outlines saved before it, read exactly as before.
const SUBSECTIONS_PART =
  'PART 3 — SUBSECTIONS. After the Balance line write a line:\n' +
  'Subsections:\n' +
  'Then look inside each section. Subdivide a section ONLY if its own text shows clear internal structure marked by at least two signals in the text (repeated words, a frame where the same words open and close the section, or a clear step-by-step progression). Most sections will not qualify. Subdivide one level only.\n' +
  'List each part on its own line, with the section label, a dot and the part number, then the verses, then a short note in the KJV\'s own words:\n' +
  'Sub D.1  23  short note\n' +
  'Sub D.2  24-25  short note\n' +
  'Sub D.3  26-27  short note\n' +
  'The parts of a section must cover exactly that section\'s verses, in reading order, with no gaps or overlaps (use 13a and 13b to split a verse). For a primed section write Sub B′.1 and so on.\n' +
  'Then one line for each subdivided section:\n' +
  'Inner D: pattern | the words or steps that mark it | one short sentence on what the inner shape adds to the chapter\n' +
  'pattern is exactly one of: chiasm, parallel, triad, inclusio. For chiasm or parallel, say which parts match (e.g. 1/2 parallel; or 1/4, 2/3 chiasm).\n' +
  'If no section qualifies, write: Subsections: none\n\n';

export function chapterPrompt(bookName, chapter, chapterText, src) {
  return forText('You are a careful biblical literary analyst. Study the following KJV chapter for literary structure (concentric / chiastic / other clear patterns).\n\n' +
    'PART 1 — THE OUTLINE. One section per line, in this exact format:\n' +
    'A  verses  short note\n' +
    'B  verses  short note\n' +
    'X  verses  center note\n' +
    'B′ verses  short note\n' +
    'A′ verses  short note\n\n' +
    'If the structure is not concentric, use whatever labels best fit (A, B, C… or sections). Keep notes short and use the KJV\'s own words where you can.\n' +
    'Label rules: mark a matching section with a single prime ′ (B pairs with B′). Every primed label must have an unprimed partner. Use a double prime ″ only for a third matching section (B, B′, B″). Never use quote marks (\' or ") in labels. To split a verse between two sections, write 13a and 13b.\n\n' +
    'Before you answer, check your outline:\n' +
    '- Every section before the center has its partner after it (A with A′, B with B′ …). If a section truly has no partner, keep it but say so under Balance.\n' +
    '- The second half mirrors the first in reverse order (…C′, B′, A′).\n' +
    '- Every verse of the chapter is in exactly one section, with no gaps.\n' +
    '- Each pair is tied by shared words or ideas actually in the text, not imposed on it. Prefer fewer, clearer levels over many weak ones.\n\n' +
    'PART 2 — STUDY NOTES. After the outline write a line with only three dashes:\n' +
    '---\n' +
    'Then one line for each pair, then the three lines below:\n' +
    'Pair A/A′: the KJV words or ideas that tie these two sections together (quote the shared words)\n' +
    'Center: one or two sentences on why the center is the focal point of the chapter\n' +
    'Confidence: strong, likely or tentative, with a short reason\n' +
    'Balance: whether every section has its partner; if one stands alone, why\n\n' +
    SUBSECTIONS_PART +
    'Write nothing before the outline and nothing after the Subsections block.\n\n' +
    'Chapter: ' + bookName + ' ' + chapter + '\n\n' +
    chapterText, src);
}

// chapters: [{ chapter, outline, center }] — only chapters with a saved outline.
export function bookPrompt(bookName, chapterCount, chapters, src) {
  const have = chapters.map((c) => c.chapter);
  const missing = [];
  for (let n = 1; n <= chapterCount; n++) if (!have.includes(n)) missing.push(n);
  const body = chapters.map((c) =>
    '### ' + bookName + ' ' + c.chapter + (c.center ? '\nCenter: ' + stripCenterWord(c.center) : '') + '\n' + c.outline.trim()
  ).join('\n\n');
  return forText('You are a careful biblical literary analyst. Below are my chapter-by-chapter literary-structure outlines for the book of ' + bookName + ' (KJV, ' + chapterCount + ' chapters). ' +
    'Each chapter outline was made by studying that chapter. Using them, together with your own knowledge of the whole book, propose the literary structure of the WHOLE BOOK (concentric / chiastic, parallel, or other clear pattern).\n\n' +
    'PART 1 — THE BOOK OUTLINE. One section per line, ranges in chapters (and verses where a section starts or ends inside a chapter):\n' +
    'A  1–2  short note\n' +
    'B  3–5  short note\n' +
    'X  6:1–7:10  center note\n' +
    'B′ 8–10  short note\n' +
    'A′ 11–12  short note\n\n' +
    'Label rules: mark a matching section with a single prime ′ (B pairs with B′). Every primed label must have an unprimed partner. Never use quote marks in labels. Use at most 9 levels; fewer, clearer levels are better.\n' +
    'Check before answering: every section has its partner (or say why not), the second half mirrors the first in reverse order, and every chapter of the book is covered once.\n\n' +
    'PART 2 — STUDY NOTES. After the outline write a line with only three dashes:\n' +
    '---\n' +
    'Pair A/A′: the shared words, events or ideas that tie these sections (one line per pair)\n' +
    'Center: why the center is the focal point of the whole book\n' +
    'Confidence: strong, likely or tentative, with a short reason. Say if well-known scholars propose a different structure.\n' +
    'Balance: whether every section has its partner; if one stands alone, why\n\n' +
    'Write nothing before the outline and nothing after the Balance line.\n\n' +
    (missing.length ? 'I have not outlined these chapters yet; use your own reading of them: ' + missing.join(', ') + '.\n\n' : '') +
    '=== MY CHAPTER OUTLINES ===\n\n' + body, src);
}

// Revise a saved chapter outline that the balance check flagged. The AI is told to change as
// little as possible and keep the labels, because Chapter study answers are linked to them.
export function fixPrompt(bookName, chapter, outlineText, issues, chapterText, src) {
  return forText('You are a careful biblical literary analyst. Below is my literary-structure outline of ' + bookName + ' ' + chapter + ' (KJV), followed by the chapter text. ' +
    'A balance check flagged these points:\n' +
    issues.map((x) => '- ' + x).join('\n') + '\n\n' +
    'Revise the outline ONLY as much as the text supports:\n' +
    '- Keep my labels, verse ranges and notes wherever they are right. My study answers are linked to the labels, so do not rename a section that keeps the same verses.\n' +
    '- If a section has no partner, look for words or ideas in the other half that truly echo it. If there is none, keep it as a section that stands alone and say why under Balance. Do not force a pair.\n' +
    '- The second half should mirror the first in reverse order, and every verse should be in exactly one section (use 13a and 13b to split a verse).\n' +
    '- Label rules: a matching section takes a single prime ′ (B pairs with B′). Never use quote marks in labels.\n\n' +
    'Answer in this format and nothing else:\n' +
    'PART 1 — the whole revised outline, one section per line: label, verses, short note.\n' +
    'PART 2 — a line with only three dashes (---), then:\n' +
    'Pair A/A′: the KJV words or ideas that tie these two sections (one line per pair)\n' +
    'Center: why the center is the focal point of the chapter\n' +
    'Confidence: strong, likely or tentative, with a short reason\n' +
    'Balance: what you changed from my outline and why, and any section that still stands alone\n' +
    'PART 3 — Subsections: keep my Subsections block as it is for every section whose verses you did not change. For a section you changed, redo its parts so they cover its new verses exactly, or drop them. If there are none, write: Subsections: none\n' +
    'Use the same lines: Sub D.1  23  short note … and Inner D: pattern | markers | short sentence (pattern is one of chiasm, parallel, triad, inclusio).\n\n' +
    '=== MY OUTLINE ===\n' + String(outlineText || '').trim() + '\n\n' +
    '=== ' + bookName + ' ' + chapter + ' (KJV) ===\n' + chapterText, src);
}

// v7.26.1: a prompt for a text outside the KJV canon (1 Enoch) names that text, not the KJV.
// src = bible.otherTextMeta(bookId); with no src the KJV prompt is returned unchanged.
export function forText(prompt, src) {
  if (!src || !src.promptName) return prompt;
  const name = src.promptName;
  let p = prompt
    .replace('Study the following KJV chapter', 'Study the following chapter of the ' + name)
    .replace(/the KJV's own words/g, "the text's own words")
    .replace(/the KJV words or ideas/g, 'the words or ideas')
    .replace(/\(KJV, (\d+) chapters\)/, '(' + name + ', $1 chapters)')
    .replace(/ \(KJV\)/g, ' (' + name + ')');
  const firstStop = p.indexOf('. ') + 1;
  if (src.promptNote && firstStop > 0) p = p.slice(0, firstStop) + ' ' + src.promptNote + p.slice(firstStop);
  return p;
}

// v7.64.0: an everyday word (the, and, Lord, said …), left out of counts of what a chapter repeats.
export function isCommonWord(w) {
  const x = String(w || '').toLowerCase();
  return x.length < 3 || STOP.has(x) || JOIN.has(x);
}

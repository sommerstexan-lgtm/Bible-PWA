/* search-highlight.js – one search matcher and highlighter for every screen. v7.0.46

   The same code decides "this text matches" and "these letters are highlighted",
   so a hit always shows its highlight and a highlight is always a hit.

   Query rules (every screen):
     - Words match whole words, in any order:     seed Abraham
     - "Quotes" match an exact phrase:             "the seed of Abraham"
     - Commas part items; an item of several words is a phrase:
                                                   Jeroboam, son of Nebat
     - "or" between items finds either:            Jeroboam or Rehoboam
     - Punctuation and spacing inside a phrase do not matter ("Lord God" finds "Lord, God").
     - ’ and ' are the same letter. Case never matters.
   Options per screen:
     wholeWord: true (default) | false (letters inside words, for notes) | 'prefix'
     stems:     true lets Egypt find Egyptians, bless find blessed / blesseth
     variants:  function(word) -> other spellings / number words to accept

   Usage:
     const m = createMatcher('"in the beginning"');
     m.test(text)                 -> true / false
     m.ranges(text)               -> [{ start, end }]
     markString(text, m)          -> safe HTML with <mark class="search-mark">
     snippetHtml(text, m)         -> safe HTML of the text around the first hit
     markElement(el, m)           -> marks live page text (works across word spans)
     unmarkElement(root)          -> removes the marks again
   No other imports, so any screen (or a new one) can use it.
*/

export const MARK_CLASS = 'search-mark';

const LETTER = 'A-Za-z0-9\\u00C0-\\u024F';
const APOS = "'’‘";

function escapeReg(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function escapeHtmlFull(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Curly quotes to straight ones, collapse spaces. */
export function normalizeQuery(q) {
  return String(q || '')
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’´`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Split a query into units. "Quoted text" is one phrase unit; other words are word units.
 * Returns [{ kind: 'phrase'|'word', text }]
 */
export function parseQuery(q) {
  const s = normalizeQuery(q);
  const units = [];
  // v7.52.0: "or" between items finds either. Each unit says which side (branch) it is on.
  const branches = splitOr(s);
  if (branches.length > 1) {
    branches.forEach((br, i) => parseQuery(br).forEach((u) => units.push(Object.assign({}, u, { branch: i }))));
    return units;
  }
  const push = (kind, text) => {
    const t = String(text || '').replace(/^["']+|["',.;:!?]+$/g, '').trim();
    if (t && t !== '"') units.push({ kind: /\s/.test(t) ? kind : 'word', text: t });
  };
  // v7.51.0: commas part the search into items. Each item of several words is one phrase,
  // so  Jeroboam, son of Nebat  finds the word Jeroboam and the phrase "son of Nebat".
  // "Quotes" still make a phrase anywhere. With no comma, words are found on their own as before.
  if (hasItemCommas(s)) {
    splitOutsideQuotes(s).forEach((part) => {
      if (/"/.test(part)) parseQuery(part.replace(/,/g, ' ')).forEach((u) => units.push(u));
      else push('phrase', part);
    });
    return units;
  }
  s.replace(/"([^"]+)"|(\S+)/g, (m, ph, w) => {
    const t = String(ph || w || '').replace(/^["']+|["',.;:!?]+$/g, '').trim();
    if (!t || t === '"') return '';
    units.push({ kind: ph ? 'phrase' : 'word', text: t });
    return '';
  });
  return units;
}

/** v7.52.0: the parts of a search either side of "or" (a word on its own, outside quotes).
 *  "silver or gold" -> ["silver", "gold"]; quote it ("or") to find the word itself. */
export function splitOr(q) {
  const s = String(q || '');
  const parts = [];
  let cur = '', inQ = false;
  const toks = s.split(/("[^"]*"?)/);
  toks.forEach((t) => {
    if (/^"/.test(t)) { cur += t; return; }
    const bits = t.split(/(?:^|[\s,]+)or(?=[\s,]+|$)/i);
    bits.forEach((bit, i) => {
      if (i > 0) { parts.push(cur); cur = ''; }
      cur += bit;
    });
  });
  parts.push(cur);
  const out = parts.map((x) => x.replace(/^[\s,]+|[\s,]+$/g, '')).filter((x) => x.replace(/"/g, '').trim());
  return out.length ? out : [s];
}

export function hasOr(q) { return splitOr(normalizeQuery(q)).length > 1; }

/** v7.52.0: one plain sentence saying what a search box will look for.
 *  opts.noun: 'verses' | 'notes' | 'this note' ...; opts.phraseDefault: the box reads
 *  unmarked text as one phrase (note filters). Returns '' for an empty box. */
export function describeQuery(q, opts) {
  opts = opts || {};
  const s = normalizeQuery(q);
  if (!s.replace(/"/g, '').trim()) return '';
  const noun = opts.noun || 'verses';
  const mark = opts.mark;   // "Marks" (Find in a note) instead of "Finds … with"
  const branchText = (br) => {
    let units;
    if (opts.phraseDefault && !/"/.test(br) && !hasItemCommas(br)) {
      const t = br.replace(/\s+/g, ' ').trim();
      units = [{ kind: /\s/.test(t) ? 'phrase' : 'word', text: t }];
    } else units = parseQuery(br);
    if (!units.length) return '';
    // v8.11.16: in the Bible a number is in words: say so ("forty and two thousand…" for 42,360).
    const isNum = (u) => opts.stems && u.kind === 'word' && /^(\d{1,3}(,\d{3})+|\d+)(st|nd|rd|th)?$/i.test(u.text);
    const one = (u) => (u.kind === 'phrase' ? 'the phrase “' + u.text + '”' : isNum(u) ? 'the number ' + u.text + ', written in words as the KJV does' : 'the word ' + u.text);
    if (units.length === 1) return one(units[0]);
    const words = units.filter((u) => u.kind === 'word');
    const phrases = units.filter((u) => u.kind === 'phrase');
    const list = (arr) => arr.length < 2 ? arr.join('') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
    const parts = [];
    if (words.length > 1) parts.push('the words ' + list(words.map((u) => u.text)) + (mark ? '' : ' (any order)'));
    else if (words.length) parts.push(one(words[0]));
    phrases.forEach((u) => parts.push(one(u)));
    return list(parts);
  };
  const branches = splitOr(s);
  const texts = branches.map(branchText).filter(Boolean);
  if (!texts.length) return '';
  if (mark) return 'Marks ' + texts.join(', and also ') + '.';
  const where = noun === 'verses' ? 'in the same verse' : '';
  if (texts.length > 1) return 'Finds ' + noun + ' with either ' + texts.join(', or ') + '.' + endingsNote(s, opts);
  const multi = /\band\b|the words/.test(texts[0]);
  return 'Finds ' + noun + ' with ' + texts[0] + (multi && where ? ', all ' + where : '') + '.' + endingsNote(s, opts);
}

function endingsNote(s, opts) {
  if (!opts.stems) return '';
  const hasWord = parseQuery(s).some((u) => u.kind === 'word' && /[a-z]/i.test(u.text));
  return hasWord ? ' Endings count (bless finds blessed); "quotes" = the exact word.' : '';
}

/** v7.52.0: a one-line tip when loose words might have been meant as one phrase. */
export function queryHint(q, opts) {
  opts = opts || {};
  const s = normalizeQuery(q);
  if (!s) return '';
  const loose = splitOr(s).some((br) => {
    if (opts.phraseDefault && !/"/.test(br) && !hasItemCommas(br)) return false;
    return parseQuery(br).filter((u) => u.kind === 'word').length > 1;
  });
  return loose ? 'To keep words together as a phrase, put them in "quotes" or set them off with commas.' : '';
}

/** A comma outside quotes, between two items (a number like 1,000 does not count). */
export function hasItemCommas(q) {
  const outside = String(q || '').replace(/"[^"]*"/g, ' ');
  return /,/.test(outside.replace(/(\d),(\d)/g, '$1$2')) && splitOutsideQuotes(q).length > 1;
}

function splitOutsideQuotes(q) {
  const parts = [];
  let cur = '', inQ = false;
  const s = String(q || '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') inQ = !inQ;
    if (c === ',' && !inQ && !(/\d/.test(s[i - 1] || '') && /\d/.test(s[i + 1] || ''))) { parts.push(cur); cur = ''; continue; }
    cur += c;
  }
  parts.push(cur);
  return parts.map((x) => x.trim()).filter((x) => x.replace(/"/g, '').trim());
}

/** The query written so createMatcher reads it the same: each comma item a "phrase". */
export function itemsToQuery(q) {
  return parseQuery(q).map((u) => (u.kind === 'phrase' ? '"' + u.text + '"' : u.text)).join(' ');
}

/** Regex source for one word or phrase, punctuation-tolerant between words. */
function termSource(term, opts) {
  const words = String(term).split(/[^A-Za-z0-9'À-ɏ]+/).filter(Boolean);
  if (!words.length) return null;
  const parts = words.map((w) => escapeReg(w).replace(/'/g, '[' + APOS + ']'));
  const SEP = '[^' + LETTER + ']+';
  let src = parts.join(SEP);
  if (opts.stems) {
    // Endings on the last word. v7.53.0: also a doubled last letter (sin: sinned, sinneth, sinner)
    // and a dropped e (love: loving).
    const last = words[words.length - 1];
    const lastSrc = parts.pop();
    const forms = [];
    if (/^[a-z]+$/i.test(last) && /[^aeiou][aeiou][bdgklmnprt]$/i.test(last)) forms.push(lastSrc + escapeReg(last.slice(-1)) + '(?:ed|eth|est|ing|er|ers)');
    if (/^[a-z]+$/i.test(last) && last.length > 3 && /[^aeiou]e$/i.test(last)) forms.push(lastSrc.slice(0, -1) + 'ing');
    forms.push(lastSrc + '(?:s|es|ed|d|eth|est|ing|n|ns|ian|ians|ite|ites)?');
    src = (parts.length ? parts.join(SEP) + SEP : '') + '(?:' + forms.join('|') + ')';
  }
  if (opts.wholeWord === 'prefix') src += '[' + LETTER + APOS + ']*';
  return src;
}

/** Build a global regex. Whole-word uses a captured prefix (no lookbehind: works on older iPhones). */
function buildRegex(alts, opts) {
  const srcs = alts.map((a) => termSource(a, opts)).filter(Boolean);
  if (!srcs.length) return null;
  // Longest first so "Egyptians" wins over "Egypt" inside one alternation
  srcs.sort((a, b) => b.length - a.length);
  const body = '(' + srcs.join('|') + ')';
  if (opts.wholeWord === false) return new RegExp(body, 'gi');
  return new RegExp('(^|[^' + LETTER + '])' + body + '(?=[^' + LETTER + ']|$)', 'gi');
}

function findAll(re, text, wholeWord) {
  const out = [];
  if (!re) return out;
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (wholeWord === false) {
      if (!m[0]) { re.lastIndex++; continue; }
      out.push({ start: m.index, end: m.index + m[0].length });
    } else {
      const start = m.index + m[1].length;
      const end = start + m[2].length;
      if (end > start) out.push({ start, end });
      // the prefix char was consumed; step back so "the the" finds both
      re.lastIndex = Math.max(end, m.index + 1);
    }
  }
  return out;
}

export function mergeRanges(ranges) {
  const r = (ranges || []).filter((x) => x && x.end > x.start).slice().sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  for (const x of r) {
    const last = out[out.length - 1];
    if (last && x.start <= last.end) last.end = Math.max(last.end, x.end);
    else out.push({ start: x.start, end: x.end });
  }
  return out;
}

/* Small words are still required to match, but are not painted on their own
   when the query has a real word too (else every "the" in a verse lights up). */
const SMALL = new Set(('a an and are as at be but by for from he her him his i in is it me my ' +
  'not of on or our shall she so that the thee their them then there they this thou thy to ' +
  'unto up us was we were which who will with ye you').split(' '));

const EMPTY = {
  query: '', units: [], isEmpty: true,
  test: () => false, exact: () => false, ranges: () => [], count: () => 0
};

/**
 * Create a matcher for a query. Cheap to build; reuse it for many texts.
 * opts: { wholeWord, stems, variants(word)->string[], minLength }
 */
export function createMatcher(query, opts) {
  opts = Object.assign({ wholeWord: true, stems: false, variants: null, minLength: 2 }, opts || {});
  const q = normalizeQuery(query);
  if (!q || q.replace(/"/g, '').length < opts.minLength) return EMPTY;
  // v7.52.0: "a or b": a text matches when either side matches; both sides are highlighted.
  const branches = splitOr(q);
  if (branches.length > 1) {
    const subs = branches.map((br) => createMatcher(br, opts)).filter((m) => !m.isEmpty);
    if (!subs.length) return EMPTY;
    if (subs.length === 1) return subs[0];
    return {
      query: q,
      units: parseQuery(q),
      branches: subs,
      isEmpty: false,
      options: opts,
      test(text) { return subs.some((m) => m.test(text)); },
      exact(text) { return subs.some((m) => m.exact(text)); },
      ranges(text, o) {
        const req = !o || o.requireAll !== false;
        const per = subs.map((m) => m.ranges(text, o));
        if (req && per.every((r) => !r.length)) return [];
        return mergeRanges([].concat(...per));
      },
      count(text) { return this.ranges(text).length; }
    };
  }
  const units = parseQuery(q);
  if (!units.length) return EMPTY;

  const unitRes = units.map((u) => {
    let alts = [u.text];
    if (typeof opts.variants === 'function') {
      try {
        const more = opts.variants(u.text) || [];
        alts = alts.concat(more.filter((x) => x && String(x).trim()));
      } catch (_) { /* a variant source failing never breaks search */ }
    }
    // v7.53.0 exactPhrases: endings count for plain words only; a "quoted" word or a phrase is exact.
    const uo = (opts.exactPhrases && u.kind === 'phrase') ? Object.assign({}, opts, { stems: false }) : opts;
    // v8.11.16 extraHits: more places a unit is found that a word list cannot give (42,360 in
    // "forty and two thousand three hundred and threescore").
    let extra = null;
    if (typeof opts.extraHits === 'function') { try { extra = opts.extraHits(u.text) || null; } catch (_) { extra = null; } }
    return { unit: u, re: buildRegex([...new Set(alts)], uo), extra };
  }).filter((x) => x.re);
  if (!unitRes.length) return EMPTY;

  // The whole unquoted query as one phrase (for ranking "exact" hits first)
  const plain = q.replace(/"/g, '').trim();
  let exactRe = null;
  if (units.length > 1) {
    const alts = [plain];
    exactRe = buildRegex(alts, Object.assign({}, opts, { stems: false }));
  } else {
    exactRe = unitRes[0].re;
  }

  const unitHits = (u, t) => {
    const h = findAll(u.re, t, opts.wholeWord);
    if (!u.extra) return h;
    let more = [];
    try { more = u.extra(t) || []; } catch (_) { more = []; }
    return more.length ? h.concat(more) : h;
  };
  function hitsFor(text) {
    const t = String(text || '');
    return unitRes.map((u) => unitHits(u, t));
  }

  return {
    query: q,
    units,
    isEmpty: false,
    options: opts,
    /** Every word / phrase is in the text. */
    test(text) {
      if (!text) return false;
      const t = String(text);
      return unitRes.every((u) => { u.re.lastIndex = 0; return unitHits(u, t).length > 0; });
    },
    /** The whole query appears together as written (ranks first in Search). */
    exact(text) {
      if (!text || !exactRe) return false;
      if (unitRes.length === 1 && unitRes[0].extra) return unitHits(unitRes[0], String(text)).length > 0;
      return findAll(exactRe, String(text), opts.wholeWord).length > 0;
    },
    /** Letters to highlight. Empty if the text does not match. */
    ranges(text, { requireAll = true } = {}) {
      const t = String(text || '');
      const per = hitsFor(t);
      if (requireAll && per.some((h) => !h.length)) return [];
      // Unquoted words written together: paint the phrase, not every word everywhere
      if (units.length > 1 && exactRe && units.every((u) => u.kind === 'word')) {
        const together = findAll(exactRe, t, opts.wholeWord);
        if (together.length) return mergeRanges(together);
      }
      const hasRealWord = unitRes.some((u) => u.unit.kind === 'phrase' || !SMALL.has(u.unit.text.toLowerCase()));
      const paint = per.filter((h, i) => !(hasRealWord && unitRes[i].unit.kind === 'word' && SMALL.has(unitRes[i].unit.text.toLowerCase())));
      return mergeRanges([].concat(...paint));
    },
    count(text) {
      return this.ranges(text).length;
    }
  };
}

function toMatcher(m, opts) {
  if (!m) return EMPTY;
  if (typeof m === 'string') return createMatcher(m, opts);
  return m;
}

/**
 * Safe HTML for text with hits marked. Each piece is escaped on its own,
 * so searching "amp" or "lt" can never break the page.
 * m: matcher, query string, or an array of ranges.
 */
export function markString(text, m, opts) {
  const s = String(text == null ? '' : text);
  const cls = (opts && opts.className) || MARK_CLASS;
  const ranges = Array.isArray(m) ? mergeRanges(m) : toMatcher(m, opts).ranges(s, { requireAll: !(opts && opts.any) });
  if (!ranges.length) return escapeHtmlFull(s);
  let out = '';
  let last = 0;
  for (const r of ranges) {
    out += escapeHtmlFull(s.slice(last, r.start)) + '<mark class="' + cls + '">' + escapeHtmlFull(s.slice(r.start, r.end)) + '</mark>';
    last = r.end;
  }
  return out + escapeHtmlFull(s.slice(last));
}

/**
 * The part of a long text around the first hit, marked.
 * opts: { before: 50, after: 110, max: 160 }
 */
export function snippetHtml(text, m, opts) {
  opts = Object.assign({ before: 50, after: 110, max: 160 }, opts || {});
  const one = String(text || '').replace(/\s+/g, ' ').trim();
  const matcher = toMatcher(m, opts);
  let ranges = matcher.ranges(one, { requireAll: false });
  if (!ranges.length) {
    const cut = one.length <= opts.max ? one : one.slice(0, opts.max - 1).replace(/\s+\S*$/, '') + '…';
    return escapeHtmlFull(cut);
  }
  const first = ranges[0];
  let start = Math.max(0, first.start - opts.before);
  let end = Math.min(one.length, Math.max(first.end + opts.after, start + opts.max));
  if (start > 0) { const sp = one.lastIndexOf(' ', start); start = sp > 0 && start - sp < 20 ? sp + 1 : start; }
  if (end < one.length) { const sp = one.indexOf(' ', end); end = sp > 0 && sp - end < 20 ? sp : end; }
  const slice = one.slice(start, end);
  ranges = ranges
    .filter((r) => r.end > start && r.start < end)
    .map((r) => ({ start: Math.max(0, r.start - start), end: Math.min(slice.length, r.end - start) }));
  return (start > 0 ? '…' : '') + markString(slice, ranges, opts) + (end < one.length ? '…' : '');
}

// List rows are often <button>s, so buttons are marked; add data-no-hl to skip anything.
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'MARK']);

function skipNode(node, root) {
  for (let el = node.parentNode; el && el !== root; el = el.parentNode) {
    if (el.nodeType !== 1) continue;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.isContentEditable) return true;
    if (el.hasAttribute && el.hasAttribute('data-no-hl')) return true;
  }
  return false;
}

/** Remove marks this module made inside root. */
export function unmarkElement(root, className) {
  const cls = className || MARK_CLASS;
  const scope = root || document;
  const marks = scope.querySelectorAll('mark.' + cls + ', span.' + cls);
  const parents = new Set();
  marks.forEach((mk) => {
    const parent = mk.parentNode;
    if (!parent) return;
    while (mk.firstChild) parent.insertBefore(mk.firstChild, mk);
    parent.removeChild(mk);
    parents.add(parent);
  });
  parents.forEach((p) => { try { p.normalize(); } catch (_) {} });
  return marks.length;
}

/**
 * Mark hits in live page text. Matches the element's whole text, then wraps the
 * matching part of every text node it touches, so a phrase that spans several
 * word <span>s is marked in one piece. Returns the number of hits.
 */
export function markElement(root, m, opts) {
  if (!root) return 0;
  const matcher = toMatcher(m, opts);
  if (matcher.isEmpty) return 0;
  const cls = (opts && opts.className) || MARK_CLASS;
  const nodes = [];
  let full = '';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = walker.nextNode())) {
    if (skipNode(n, root)) continue;
    const t = n.nodeValue || '';
    nodes.push({ node: n, start: full.length, end: full.length + t.length });
    full += t;
  }
  const ranges = matcher.ranges(full, { requireAll: !(opts && opts.any) });
  if (!ranges.length) return 0;
  // Work from the end so earlier offsets stay valid
  for (let i = ranges.length - 1; i >= 0; i--) {
    const r = ranges[i];
    for (let j = nodes.length - 1; j >= 0; j--) {
      const info = nodes[j];
      if (info.end <= r.start || info.start >= r.end) continue;
      const a = Math.max(r.start, info.start) - info.start;
      const b = Math.min(r.end, info.end) - info.start;
      if (b <= a) continue;
      let target = info.node;
      // Pure spacing between two marked words: mark it too so the phrase reads as one
      if (b < target.nodeValue.length) target.splitText(b);
      if (a > 0) target = target.splitText(a);
      const mk = document.createElement('mark');
      mk.className = cls;
      target.parentNode.insertBefore(mk, target);
      mk.appendChild(target);
    }
  }
  return ranges.length;
}

/* ---------- One shared "what am I highlighting" state ----------
   A search screen calls setActiveSearch() when it opens a verse; the reader
   calls getActiveSearch() after drawing a chapter. New screens only need these
   two calls to get the same behaviour. */

let active = null;
const listeners = new Set();

export function setActiveSearch(query, info) {
  const q = normalizeQuery(query);
  active = q ? Object.assign({ query: q, from: '', opts: {} }, info || {}, { query: q }) : null;
  listeners.forEach((fn) => { try { fn(active); } catch (_) {} });
  return active;
}

export function getActiveSearch() {
  return active;
}

export function clearActiveSearch() {
  return setActiveSearch('');
}

export function onActiveSearchChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

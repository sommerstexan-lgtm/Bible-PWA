// Interlinear (v8.42.0): each KJV word with the Hebrew or Greek word under it, from the word tags
// (strongs-align.json: "index:H7225,index:H430+H853" per verse, the index counting the verse's
// words from 0 as /[A-Za-z][A-Za-z']*/ finds them) and the Strong's entries (strongs-gloss.json).
// Pure functions: no page, no storage, so they can be checked on their own.

export const WORD_RE = /[A-Za-z][A-Za-z']*/g;

// "2:H7225,3:H430" -> Map(index -> ['H7225'])
export function parseSpec(spec) {
  const out = new Map();
  for (const part of String(spec || '').split(',')) {
    const cut = part.indexOf(':');
    if (cut < 0) continue;
    const i = Number(part.slice(0, cut));
    const ids = part.slice(cut + 1).split('+').filter(Boolean);
    if (Number.isFinite(i) && ids.length) out.set(i, ids);
  }
  return out;
}

// A short meaning: the line of the outline that has the KJV word in it (God -> "the (true) God",
// not "rulers, judges"), else its first real line, else the KJV renderings after ":--".
export function shortGloss(entry, word) {
  if (!entry) return '';
  // v8.43.2: never ends on a little word ("the chief city of Palestine and").
  const cut = (t) => (t.length > 40 ? t.slice(0, 38).replace(/[,;\s]+\S*$/, '').replace(/(\s+(and|or|of|the|a|an|in|to|with|from|for|by|at|on))+$/i, '') + '…' : t);
  const lines = String(entry.outline || '').split('\n').map((x) => x.replace(/^[-\s]+/, '').trim())
    .filter((x) => x.length > 2 && !/^\(.*\)$/.test(x) && /[a-z]{3}/i.test(x));
  const w = String(word || '').toLowerCase().replace(/'s$/, '');
  const st = w.length > 4 ? w.slice(0, w.length > 6 ? 5 : 4) : w;
  // The word itself first (God: "the (true) God", keeping its capital; not "gods"), the shortest line
  // that says more than the word alone; else a line with its stem (builded: "to build").
  const raw = String(word || '').replace(/'s$/, '');
  const esc = raw.replace(/[^A-Za-z']/g, '');
  let exact = esc ? lines.filter((x) => new RegExp('\\b' + esc + '\\b', /^[A-Z]/.test(raw) ? '' : 'i').test(x)) : [];
  if (!exact.length && esc) exact = lines.filter((x) => new RegExp('\\b' + esc + '\\b', 'i').test(x));
  // A name's own meaning ("Persia = "pure" or "splendid"") is kept last: what it is comes first
  // ("the empire Persia; …").
  const nameLine = (x) => /^[A-Z][\w'-]*\s*=/.test(x);
  const more = exact.filter((x) => x.toLowerCase() !== w).sort((a, b) => nameLine(a) - nameLine(b));
  if (lines.length > 1 && nameLine(lines[0].replace(/^n pr \w+\s+/, '')) && /^[A-Z]/.test(raw)) return cut(lines[1].split(';')[0].trim());
  // A name or title: "the (true) God" / "the only and true God" first, else its plainest line.
  if (/^[A-Z]/.test(raw)) more.sort((a, b) => (nameLine(a) - nameLine(b)) || (/\btrue\b/.test(b) - /\btrue\b/.test(a)) || a.length - b.length);
  const hit = more[0] || exact[0] || (st && lines.find((x) => new RegExp('\\b' + st.replace(/[^a-z]/g, ''), 'i').test(x)));
  if (hit || lines[0]) return cut(hit || lines[0]);
  const g = String(entry.gloss || '');
  const kjv = g.split(':--')[1];
  return cut((kjv || g).replace(/[«»]/g, '').split(/[;,.]/)[0].trim());
}

// The verse as cells: { word, start, end, before, ids: [id…] }, every word of the verse in order,
// with the text between words kept in `before` (punctuation and spaces), and `after` on the last.
export function verseCells(text, spec) {
  const tags = parseSpec(spec);
  const cells = [];
  let m, k = 0, last = 0;
  const t = String(text || '');
  WORD_RE.lastIndex = 0;
  while ((m = WORD_RE.exec(t))) {
    cells.push({ word: m[0], start: m.index, end: m.index + m[0].length, before: t.slice(last, m.index), ids: tags.get(k) || [] });
    last = m.index + m[0].length;
    k++;
  }
  if (cells.length) cells[cells.length - 1].after = t.slice(last);
  return cells;
}

// How often each number comes in the given verses: Map(id -> [{ key, index, word }]).
export function chapterCounts(verses, specOf) {
  const by = new Map();
  for (const v of verses) {
    verseCells(v.text, specOf(v.key)).forEach((c, i) => c.ids.forEach((id) => {
      if (!by.has(id)) by.set(id, []);
      by.get(id).push({ key: v.key, index: i, word: c.word });
    }));
  }
  return by;
}

// The common little words the tags carry that say nothing on their own (the object marker 'eth,
// "and", "the"…): shown, but not counted as a repeated word.
export const QUIET_IDS = new Set(['H853', 'H834', 'H3588', 'H413', 'H5921', 'H3605', 'H1931', 'H1961', 'H5973', 'H4480', 'H854', 'H3808', 'H518', 'H2088', 'H1571',
  'H5922', 'H4481', 'H1791', 'H1768', 'H3606', 'H2006', 'H1836',
  'G3588', 'G2532', 'G1161', 'G846', 'G1722', 'G1519', 'G3756', 'G1063', 'G3754', 'G3739', 'G1537', 'G1909', 'G4314', 'G2443', 'G1510', 'G3778', 'G5100']);

// The number a cell is shown by: its first number that is not a little word, else its first.
export function mainId(ids) {
  return ids.find((id) => !QUIET_IDS.has(id)) || ids[0] || '';
}

// The English words the KJV uses for one number in these places, most used first:
// [{ word: 'commanded', n: 2, keys: ['ezr.4.19', …] }]. Words that differ only in case are one.
export function renderings(hits) {
  const by = new Map();
  for (const h of hits || []) {
    const w = String(h.word || '').toLowerCase();
    if (!by.has(w)) by.set(w, { word: w, n: 0, keys: [] });
    const r = by.get(w);
    r.n++;
    if (!r.keys.includes(h.key)) r.keys.push(h.key);
  }
  return [...by.values()].sort((a, b) => b.n - a.n || a.word.localeCompare(b.word));
}

// Words told apart by more than an ending (build / builded / building are one word; chancellor /
// commanded are two). Used to mark a Hebrew or Greek word the KJV puts in different English.
export function differentWords(list) {
  const root = (w) => w.replace(/'s$/, '').replace(/(ings?|ed|eth|est|es|s)$/, '').slice(0, 4);
  return new Set(list.map((r) => root(r.word))).size > 1;
}

// One verse as interlinear HTML. glossOf(id) gives the Strong's entry; counts is chapterCounts();
// esc escapes HTML; opts.num shows the Strong's number; opts.color(start, end) gives a highlight
// color for the English word, or ''.
export function verseHtml(key, num, text, spec, glossOf, counts, esc, opts = {}) {
  const cells = verseCells(text, spec);
  const out = cells.map((c, i) => {
    const next = cells[i + 1];
    const trail = String(next ? next.before : (c.after || '')).replace(/\s+/g, '');
    const lead = i === 0 ? String(c.before || '').replace(/\s+/g, '') : '';
    const id = mainId(c.ids);
    const e = id ? glossOf(id) : null;
    const hits = id ? (counts.get(id) || []) : [];
    const rep = id && !QUIET_IDS.has(id) && hits.length > 1;
    const diff = rep && differentWords(renderings(hits));
    const heb = id.startsWith('H');
    const color = opts.color ? opts.color(c.start, c.end) : '';
    const cls = 'il-cell' + (id ? '' : ' il-none') + (rep ? ' il-rep' : '') + (diff ? ' il-diff' : '') + (id && QUIET_IDS.has(id) ? ' il-quiet' : '');
    return '<span class="' + cls + '" data-key="' + esc(key) + '" data-i="' + i + '" data-start="' + c.start + '"' +
      (id ? ' data-id="' + esc(c.ids.join(' ')) + '"' : '') + ' tabindex="0" role="button">' +
      '<span class="il-en"' + (color ? ' style="background:' + esc(color) + '"' : '') + '>' + esc(lead + c.word) + '<span class="il-p">' + esc(trail) + '</span></span>' +
      (e ? '<span class="il-orig" lang="' + (heb ? 'he' : 'el') + '"' + (heb ? ' dir="rtl"' : '') + '>' + esc(e.lemma || '') + '</span>' +
        '<span class="il-say">' + esc(e.xlit || e.pron || '') + '</span>' +
        '<span class="il-mean">' + esc(shortGloss(e, c.word)) + '</span>' +
        (opts.num ? '<span class="il-num">' + esc(c.ids.join('+')) + '</span>' : '') +
        (rep ? '<span class="il-n">×' + hits.length + '</span>' : '')
        : '<span class="il-orig il-blank">' + (id ? esc(id) : '·') + '</span>') +
      '</span>';
  }).join('');
  return '<div class="il-verse" id="il-v-' + num + '"><span class="il-vn" data-vkey="' + esc(key) + '">' + num + '</span><div class="il-cells">' + out + '</div></div>';
}

// Some entries (Aramaic ones mostly) carry their outline as HTML in `pos`. Give back the entry with
// that moved into `outline` as plain lines ("- to set, make, appoint\n- …") and `pos` cleared.
const cleanCache = new WeakMap();
export function cleanEntry(e) {
  if (!e || !/</.test(e.pos || '')) return e;
  if (cleanCache.has(e)) return cleanCache.get(e);
  const lines = String(e.pos).split(/<LI>/i).map((x) => x.replace(/<[^>]*>/g, '').trim()).filter(Boolean);
  const out = Object.assign({}, e, { pos: '', outline: (e.outline ? e.outline + '\n' : '') + lines.map((x) => '- ' + x).join('\n') });
  cleanCache.set(e, out);
  return out;
}

// A word written up for a note (v8.42.2):
// commanded (Ezra 4:19): Aramaic suwm (שִׂים, soom, Strong's H7761), ‘to set, make, appoint’. In C′ (Ezra 4:17–22) the KJV renders it “commanded” (Ezra 4:19); “give”, “given” (Ezra 4:21).
// v8.43.2: the meaning is in single quotes (a meaning, not words quoted from the verse), and the
// renderings are only those in the verses of the box it goes into (o.scope: { label, keys }), with
// every verse written out (o.refOf(keys) -> "Ezra 5:2, 3"). Never the whole chapter in a section's note.
export function wordNote(o) {
  const say = [o.lemma, o.pron && o.pron !== o.xlit ? o.pron : '', o.id ? "Strong's " + o.id : ''].filter(Boolean).join(', ');
  let t = o.word + ' (' + o.ref + '): ' + (o.lang ? o.lang + ' ' : '') + (o.xlit || o.lemma || o.id) + (say ? ' (' + say + ')' : '') +
    (o.meaning ? ', ‘' + String(o.meaning).replace(/["“”]/g, "'").replace(/[‘’]/g, "'") + '’' : '') + '.';
  const inScope = (k) => !o.scope || !o.scope.keys || o.scope.keys.has(k);
  const rs = (o.rends || []).map((r) => Object.assign({}, r, { keys: (r.keys || []).filter(inScope) })).filter((r) => r.word && r.keys.length);
  if (rs.length > 1 && differentWords(rs)) t += ' ' + rendersSentence(o.scope ? o.scope.label : o.chapter, rs, o.refOf);
  return t;
}
const keyRefs = (keys) => {
  const p = keys.map((k) => k.split('.'));
  return p.length ? p[0][1] + ':' + p.map((x) => x[2]).join(', ') : '';
};
// "In B′ (Ezra 5:14–17) the KJV renders it “builded” (Ezra 5:15); “building” (Ezra 5:16)."
// Words in the same verses go together: “give”, “given” (Ezra 4:21).
export function rendersSentence(where, rs, refOf) {
  const groups = [];
  rs.forEach((r) => {
    const vs = refOf ? refOf(r.keys) : keyRefs(r.keys);
    const g = groups.find((x) => x.vs === vs);
    if (g) g.words.push(r.word); else groups.push({ vs, words: [r.word] });
  });
  return 'In ' + where + ' the KJV renders it ' + groups.map((g) => g.words.map((w) => '“' + w + '”').join(', ') + ' (' + g.vs + ')').join('; ') + '.';
}
// The sentence above, as written in a note (old ones too: "(v2, v3)"): [{ start, end, where, groups:
// [{ words: ['build'], nums: [2, 3] }] }].
export function findRendersSentences(text) {
  const out = [];
  const re = /In ([^\n.]{1,80}?) the KJV renders it ((?:“[^”\n]*”|[^.\n“]|\.(?=\d))*)\./g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    const groups = [];
    for (const part of m[2].split(/;\s*/)) {
      const words = [...part.matchAll(/“([^”]+)”/g)].map((x) => x[1]);
      const paren = (part.match(/\(([^)]*)\)\s*$/) || [])[1] || '';
      const nums = /:/.test(paren) ? (paren.split(':').slice(1).join(':').match(/\d+/g) || []).map(Number) : (paren.match(/v\s*(\d+)/g) || []).map((x) => Number(x.replace(/\D/g, '')));
      if (words.length && nums.length) groups.push({ words, nums });
    }
    if (groups.length) out.push({ start: m.index, end: m.index + m[0].length, where: m[1], groups });
  }
  return out;
}

// Hebrew, Aramaic ("(Aramaic)" or "(Chald)" in the entry) or Greek.
export function langOf(id, entry) {
  if (String(id).startsWith('G')) return 'Greek';
  return /\((Aramaic|Chald)/.test(String((entry && entry.gloss) || '')) ? 'Aramaic' : 'Hebrew';
}

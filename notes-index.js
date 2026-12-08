/* notes-index.js – finding General notes. v7.29.0

   The General notes list used to know a note's book only when its title STARTED
   with "Book chapter" ("2 Chronicles 23 …"). A note titled "Who wrote Chronicles?"
   or "Josiah's reform (2 Kings 22–23)" had no book at all, so the Book filter hid it.

   This module reads every book a note names:
     - in the title, anywhere: "Genesis", "2 Chr 23", "II Kings 11:4", "Chronicles"
       (both books), "First John" …
     - in the note text: references with a chapter ("see 2 Kings 11:4", "Ezra 1").
   Abbreviations, and names that are also ordinary words or people (Mark, Acts,
   Numbers, Kings, Judges, Romans, James, Peter …), count only with a chapter number,
   a 1/2/3 in front, or "book / gospel / letter of", so "kings of Judah" or
   "Mark of the beast" do not pull a note into a book. In a title a name must be
   capitalized ("Job's friends" counts, "a hard job" does not).

   buildNoteIndex(notes) is done once when the list opens; filtering then only
   reads the index, so typing in the search box stays fast however many notes there are.
   No imports: pass in what it needs.
*/

// base name → ids by ordinal ('' = no ordinal). strict: needs a chapter or an ordinal.
const BOOKS = [
  [['genesis', 'gen'], { '': 'gen' }],
  [['exodus', 'exod', 'exo'], { '': 'exo' }],
  [['leviticus', 'lev'], { '': 'lev' }],
  [['numbers', 'num'], { '': 'num' }, true],
  [['deuteronomy', 'deut', 'deu'], { '': 'deu' }],
  [['joshua', 'josh'], { '': 'jos' }],
  [['judges', 'judg'], { '': 'jdg' }, true],
  [['ruth'], { '': 'rut' }],
  [['samuel', 'sam'], { '': ['1sa', '2sa'], 1: '1sa', 2: '2sa' }, true],
  [['kings', 'kgs'], { '': ['1ki', '2ki'], 1: '1ki', 2: '2ki' }, true],
  [['chronicles', 'chron', 'chr'], { '': ['1ch', '2ch'], 1: '1ch', 2: '2ch' }],
  [['ezra'], { '': 'ezr' }],
  [['nehemiah', 'neh'], { '': 'neh' }],
  [['esther', 'esth'], { '': 'est' }],
  [['job'], { '': 'job' }],
  [['psalms', 'psalm', 'psa', 'ps'], { '': 'psa' }],
  [['proverbs', 'prov'], { '': 'pro' }],
  [['ecclesiastes', 'eccles', 'eccl'], { '': 'ecc' }],
  [['song of solomon', 'song of songs', 'canticles'], { '': 'sng' }],
  [['isaiah', 'isa'], { '': 'isa' }],
  [['jeremiah', 'jer'], { '': 'jer' }],
  [['lamentations', 'lam'], { '': 'lam' }],
  [['ezekiel', 'ezek'], { '': 'eze' }],
  [['daniel', 'dan'], { '': 'dan' }],
  [['hosea'], { '': 'hos' }],
  [['joel'], { '': 'joe' }],
  [['amos'], { '': 'amo' }],
  [['obadiah', 'obad'], { '': 'oba' }],
  [['jonah'], { '': 'jon' }],
  [['micah'], { '': 'mic' }],
  [['nahum'], { '': 'nah' }],
  [['habakkuk'], { '': 'hab' }],
  [['zephaniah', 'zeph'], { '': 'zep' }],
  [['haggai'], { '': 'hag' }],
  [['zechariah', 'zech'], { '': 'zec' }],
  [['malachi'], { '': 'mal' }],
  [['matthew', 'matt'], { '': 'mat' }],
  [['mark'], { '': 'mrk' }, true],
  [['luke'], { '': 'luk' }],
  [['john'], { '': 'jhn', 1: '1jn', 2: '2jn', 3: '3jn' }],
  [['acts'], { '': 'act' }, true],
  [['romans', 'rom'], { '': 'rom' }, true],
  [['corinthians', 'cor'], { '': ['1co', '2co'], 1: '1co', 2: '2co' }],
  [['galatians', 'gal'], { '': 'gal' }],
  [['ephesians', 'eph'], { '': 'eph' }],
  [['philippians', 'phil'], { '': 'php' }],
  [['colossians', 'col'], { '': 'col' }],
  [['thessalonians', 'thess'], { '': ['1th', '2th'], 1: '1th', 2: '2th' }],
  [['timothy', 'tim'], { '': ['1ti', '2ti'], 1: '1ti', 2: '2ti' }, true],
  [['titus'], { '': 'tit' }],
  [['philemon', 'philem'], { '': 'phm' }],
  [['hebrews', 'heb'], { '': 'heb' }, true],
  [['james', 'jas'], { '': 'jas' }, true],
  [['peter', 'pet'], { '': ['1pe', '2pe'], 1: '1pe', 2: '2pe' }, true],
  [['jude'], { '': 'jud' }],
  [['revelation', 'revelations', 'rev'], { '': 'rev' }]
];

// Short forms seen in notes ("1 Ki 9:26", "Mt 5:3", "Gn 22"). Always need a chapter, and a
// capital letter when 3 letters or fewer, so "mt" or "lk" in ordinary text never count.
// Two-letter English words (Is, He, Am …) are left out on purpose.
const EXTRA = {
  gen: ['gn', 'ge'], exo: ['ex'], lev: ['lv'], num: ['nu', 'nm', 'numb'], deu: ['dt'],
  jos: ['jsh'], jdg: ['jdg', 'jg'], rut: ['ru', 'rth'], samuel: ['sm', 'sa'], kings: ['ki', 'kg'],
  chronicles: ['ch'], ezr: ['ezr'], neh: ['ne'], est: ['est'], job: ['jb'],
  psa: ['pss', 'psm'], pro: ['pr', 'prv'], ecc: ['ec', 'ecc', 'qoh'], sng: ['song', 'sos'],
  jer: ['jr'], eze: ['ezk', 'eze'], dan: ['dn'], hos: ['hos'], joe: ['jl'],
  amo: ['amo'], oba: ['ob'], jon: ['jnh', 'jon'], mic: ['mic'], nah: ['nah'], hab: ['hab'],
  zep: ['zp', 'zep'], hag: ['hg', 'hag'], zec: ['zc', 'zec'], mal: ['ml', 'mal'],
  mat: ['mt', 'mat'], mrk: ['mk', 'mrk', 'mar'], luk: ['lk', 'luk'], jhn: ['jn', 'joh'],
  act: ['act'], rom: ['rm'], corinthians: ['co'], gal: ['ga'], eph: ['ephes'], php: ['php'],
  col: ['cl'], thessalonians: ['th', 'thes'], timothy: ['tm', 'ti'], tit: ['tt'], phm: ['phm', 'phlm'],
  jas: ['jm'], peter: ['pt', 'pe'], jud: ['jd', 'jud'], rev: ['rv', 're']
};
// Every book's own short id ("Pro 31", "Joe 2", "Sng 1") is a short form too.
['gen','exo','lev','num','deu','jos','jdg','rut','ezr','neh','est','job','psa','pro','ecc','sng','isa','jer','lam','eze','dan','hos','joe','amo','oba','jon','mic','nah','hab','zep','hag','zec','mal','mat','mrk','luk','jhn','act','rom','gal','eph','php','col','tit','phm','heb','jas','jud','rev']
  .forEach((id) => { (EXTRA[id] = EXTRA[id] || []).push(id); });
// Short forms that are also everyday words need a 1/2/3 in front ("1 Ch 5", not "ch 5").
const NEED_ORDINAL = new Set(['ch', 'sa', 'ti', 'th', 'pe', 'co', 're']);
// In note TEXT most book names are also people (Joshua, Ezra, Zechariah son of Jehoiada, Luke the
// physician …), so there a bare name needs a chapter, a 1/2/3, "book of …" or a book range
// ("Joshua–Kings"). Only names that are never people count on their own. A person-book also
// counts when the writer is meant: "Isaiah wrote", "Luke tells us", "appears in Ezra", or in a
// list beside a book that counts ("Chronicles/Ezra/Nehemiah", "(Daniel, Revelation)").
const TEXT_BARE = new Set(['genesis', 'exodus', 'leviticus', 'deuteronomy', 'chronicles', 'psalms',
  'proverbs', 'ecclesiastes', 'song of solomon', 'lamentations', 'revelation']);
const AUTHOR_VERB = /^\s+(?:and\s+[A-Z][a-z]+\s+)?(?:also\s+|both\s+)?(?:wrote|writes|written|records?|recorded|tells?|told|says|adds?|added|mentions?|mentioned|reports?|reported|describes?|described|prophesie[sd]|quotes?|quoted|explains?|teaches)\b/;
const LIST_SEP = /^(?:\s*[,\/&;]\s*(?:and\s+|or\s+)?|\s+and\s+|\s+or\s+)$/;
// One-chapter books: "Jude 14" is verse 14.
const ONE_CHAPTER = new Set(['oba', 'phm', '2jn', '3jn', 'jud']);

const NAME_TO = new Map();
BOOKS.forEach(([names, ids, strict]) => {
  names.forEach((n) => NAME_TO.set(n, { ids, strict: !!strict || n !== names[0], abbr: n !== names[0] }));
  // EXTRA is keyed by the book id, or by the base name for numbered books.
  const key = typeof ids[''] === 'string' ? ids[''] : names[0];
  (EXTRA[key] || []).forEach((a) => {
    if (NAME_TO.has(a)) return;
    NAME_TO.set(a, { ids, strict: true, abbr: true, needOrd: NEED_ORDINAL.has(a) });
  });
});
NAME_TO.forEach((info, n) => { if (info.abbr && n.length <= 3) info.capital = true; });

export const OT_IDS = ['gen','exo','lev','num','deu','jos','jdg','rut','1sa','2sa','1ki','2ki','1ch','2ch','ezr','neh','est','job','psa','pro','ecc','sng','isa','jer','lam','eze','dan','hos','joe','amo','oba','jon','mic','nah','hab','zep','hag','zec','mal'];
export const NT_IDS = ['mat','mrk','luk','jhn','act','rom','1co','2co','gal','eph','php','col','1th','2th','1ti','2ti','tit','phm','heb','jas','1pe','2pe','1jn','2jn','3jn','jud','rev'];
const CANON = OT_IDS.concat(NT_IDS);
const OT_WORDS = /\b(?:Old\s+Testament|Hebrew\s+(?:Bible|Scriptures?)|Tanakh)\b/i;
const NT_WORDS = /\bNew\s+Testament\b/i;
/** 'OT' / 'NT' named in a text ("an Old Testament chapter"). */
export function testamentsIn(text) {
  const out = new Set();
  const s = String(text || '');
  if (OT_WORDS.test(s)) out.add('OT');
  if (NT_WORDS.test(s)) out.add('NT');
  return out;
}
const ORD = { '1': 1, '2': 2, '3': 3, i: 1, ii: 2, iii: 3, '1st': 1, '2nd': 2, '3rd': 3, first: 1, second: 2, third: 3 };

const NAME_SRC = Array.from(NAME_TO.keys())
  .sort((a, b) => b.length - a.length)
  .map((n) => n.replace(/ /g, '\\s+'))
  .join('|');
// (ordinal )? name .? ( chapter ( [:.] verse )? ( -– to chapter )? )?
const REF_RE = new RegExp(
  '(^|[^A-Za-z0-9])' +
  // A Roman or written ordinal needs a space after it ("I Kings"), or "Isa" reads as "I Sa(muel)".
  '(?:(1st|2nd|3rd|first|second|third|iii|ii|i)\\s+|([123])\\s*)?' +
  '(' + NAME_SRC + ')\\.?' +
  '(?:\\s*(\\d{1,3})(?!\\d)(?:\\s*[:.]\\s*(\\d{1,3}))?(?:\\s*(?:[-–—]|to)\\s*(\\d{1,3})(?!\\s*[:.]\\d))?)?' +
  '(?![A-Za-z])',
  'gi'
);

/**
 * Every book reference in a text.
 * mode 'title': full names count without a chapter (if capitalized, and not strict).
 * mode 'text':  the same, except a few names that are often people (John, Revelation).
 * mode 'query': like title, any case.
 * counts: { bookId: chapters } to drop impossible chapters (optional).
 * Returns [{ ids: [bookId…], ch, v, toCh, start, end }]
 */
export function findBookRefs(text, mode, counts) {
  const s = String(text || '');
  const out = [];
  if (!s) return out;
  const cands = [];   // every name seen, kept or not, for book ranges ("Joshua–Kings")
  REF_RE.lastIndex = 0;
  let m;
  while ((m = REF_RE.exec(s)) !== null) {
    const lead = m[1] || '';
    const ordRaw = m[2] || m[3] || '';
    const nameRaw = m[4];
    const key = nameRaw.toLowerCase().replace(/\s+/g, ' ');
    const info = NAME_TO.get(key);
    if (!info) continue;
    let ord = ordRaw ? ORD[ordRaw.toLowerCase()] : 0;
    // "I" or "i" before a name is usually the pronoun unless the book takes ordinals.
    if (ord && !(ord in info.ids)) ord = 0;
    const ordUsed = !!ord;
    if (info.needOrd && !ordUsed) continue;
    if (info.capital && mode !== 'query' && !/[A-Z]/.test(nameRaw.charAt(0))) continue;
    let ch = m[5] ? Number(m[5]) : null;
    let v = m[6] ? Number(m[6]) : null;
    const toCh = m[7] && v == null ? Number(m[7]) : null;
    const start = m.index + lead.length;
    const end = m.index + m[0].length;
    const capital = /[A-Z]/.test(nameRaw.charAt(0));
    const idsRaw = info.ids[ord || ''];
    let ids = Array.isArray(idsRaw) ? idsRaw.slice() : [idsRaw];
    if (ids.length === 1 && ONE_CHAPTER.has(ids[0]) && ch != null && v == null && ch > 1) { v = ch; ch = 1; }
    if (counts && ch != null) {
      // "Samuel 28" can only be 1 Samuel (2 Samuel has 24 chapters).
      const fit = ids.filter((id) => ch >= 1 && ch <= (counts[id] || 999));
      if (fit.length) ids = fit; else ch = null;
    }
    const cand = { ids, ch, v, toCh: toCh && ch != null && toCh > ch ? toCh : null, start, end, capital, ok: false };
    cands.push(cand);
    if (ch == null) {
      // "the book of Acts", "Gospel of Mark", "letter to the Romans" name the book.
      const named = /(?:book|gospel|epistles?|letters?)\s+(?:of|to)\s+(?:the\s+)?$/i.test(s.slice(Math.max(0, start - 30), start));
      if (info.abbr && !ordUsed) continue;                       // "Gen" alone is not a reference
      if (info.strict && !ordUsed && !named) continue;
      if (mode !== 'query' && !capital && !ordUsed) continue;
      if (mode === 'text' && !ordUsed && !named && !TEXT_BARE.has(key)) { cand.pending = true; continue; }
    }
    cand.ok = true;
  }
  // Person-books in text: the writer is meant ("Isaiah wrote", "appears in Ezra") …
  cands.forEach((c) => {
    if (!c.pending) return;
    if (AUTHOR_VERB.test(s.slice(c.end, c.end + 40))) c.ok = true;
    else if (/^['’]s?\s+(?:prophec(?:y|ies)|book|writings?|visions?|gospel|letters?|epistles?)\b/i.test(s.slice(c.end, c.end + 30))) c.ok = true;
    else if (/\bin\s+$/i.test(s.slice(Math.max(0, c.start - 4), c.start)) && !/^(?:['’]s\b|\s+(?:the\s+)?son\b)/.test(s.slice(c.end))) c.ok = true;
  });
  // … or three or more stand in one list ("Isaiah, Jeremiah, Ezekiel": a genealogy never lines up so many) …
  for (let i = 0; i < cands.length;) {
    let j = i;
    while (j + 1 < cands.length && (cands[j].pending || cands[j].ok) && (cands[j + 1].pending || cands[j + 1].ok) && LIST_SEP.test(s.slice(cands[j].end, cands[j + 1].start))) j++;
    if (j - i >= 2) for (let k = i; k <= j; k++) if (cands[k].pending) cands[k].ok = true;
    i = j + 1;
  }
  // … or it stands in a list with a book that counts ("Ezra, Nehemiah, and Chronicles").
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i + 1 < cands.length; i++) {
      const a = cands[i], b = cands[i + 1];
      if (a.ok === b.ok || !(a.pending || b.pending) || !LIST_SEP.test(s.slice(a.end, b.start))) continue;
      if (a.ok && b.pending) { b.ok = true; changed = true; }
      else if (b.ok && a.pending) { a.ok = true; changed = true; }
    }
  }
  // Book ranges: "Joshua–Kings", "Hosea–Malachi", "Chronicles–Ezra–Nehemiah" mean every book between.
  for (let i = 0; i + 1 < cands.length; i++) {
    const a = cands[i], b = cands[i + 1];
    if (a.ch != null || b.ch != null || !a.capital || !b.capital) continue;
    if (!/^\s*(?:[-–—]|through|to)\s*$/.test(s.slice(a.end, b.start))) continue;
    const from = Math.min(...a.ids.map((id) => CANON.indexOf(id)));
    const to = Math.max(...b.ids.map((id) => CANON.indexOf(id)));
    if (from < 0 || to <= from) continue;
    const span = CANON.slice(from, to + 1);
    a.ids = span; b.ids = span.slice(); a.ok = b.ok = true;
  }
  cands.forEach((c) => { if (c.ok) out.push({ ids: c.ids, ch: c.ch, v: c.v, toCh: c.toCh, start: c.start, end: c.end }); });
  return out;
}

/**
 * Index the notes once.
 * opts: { passageOf(title) -> {bookId, chapter, verse} | null, counts }
 * Returns Map(id → { titleBooks:Set, textBooks:Set, titleRefs, textRefs, primary })
 *   primary: { bookId, chapter, verse } for canon order (title's leading passage, else first book named in the title)
 */
export function buildNoteIndex(notes, opts) {
  const o = opts || {};
  const idx = new Map();
  (notes || []).forEach((n) => {
    if (!n || !n.id) return;
    const title = String(n.title || '');
    const text = String(n.text || '');
    const titleRefs = findBookRefs(title, 'title', o.counts);
    const textRefs = findBookRefs(text, 'text', o.counts);
    const titleBooks = new Set();
    const textBooks = new Set();
    titleRefs.forEach((r) => r.ids.forEach((id) => titleBooks.add(id)));
    textRefs.forEach((r) => r.ids.forEach((id) => textBooks.add(id)));
    const lead = o.passageOf ? o.passageOf(title) : null;
    if (lead) titleBooks.add(lead.bookId);
    let primary = lead ? { bookId: lead.bookId, chapter: lead.chapter, verse: lead.verse || 0 } : null;
    if (!primary && titleRefs.length) {
      const r = titleRefs[0];
      primary = { bookId: r.ids[0], chapter: r.ch || 0, verse: r.v || 0 };
    }
    const testaments = new Set([...testamentsIn(title), ...testamentsIn(text)]);
    idx.set(n.id, { titleBooks, textBooks, titleRefs, textRefs, primary, testaments });
  });
  return idx;
}

/** Does this indexed note name the book set? where: 'title' | 'text' | 'any'. Returns 'title', 'text' or ''. */
export function bookHit(entry, bookSet, where) {
  if (!entry || !bookSet) return '';
  if (where !== 'text') for (const id of entry.titleBooks) if (bookSet.has(id)) return 'title';
  if (where !== 'title') for (const id of entry.textBooks) if (bookSet.has(id)) return 'text';
  // "Old Testament" in a note counts for the Old Testament as a whole (not for one book).
  if (entry.testaments && entry.testaments.size) {
    if (entry.testaments.has('OT') && OT_IDS.every((id) => bookSet.has(id))) return 'testament';
    if (entry.testaments.has('NT') && NT_IDS.every((id) => bookSet.has(id))) return 'testament';
  }
  return '';
}

/** The note names no book and no testament at all. */
export function namesNoBook(entry) {
  return !!entry && !entry.titleBooks.size && !entry.textBooks.size && !(entry.testaments && entry.testaments.size);
}

/**
 * A search typed as a reference ("2 chr 23", "Ezra", "1 John 4:8"): the refs, if the
 * whole query is references and nothing else. Else null.
 */
export function queryAsRefs(q, counts) {
  const s = String(q || '').replace(/["“”]/g, ' ').trim();
  if (!s || !/[a-z]/i.test(s)) return null;
  const refs = findBookRefs(s, 'query', counts);
  if (!refs.length) return null;
  let rest = s;
  for (let i = refs.length - 1; i >= 0; i--) rest = rest.slice(0, refs[i].start) + ' ' + rest.slice(refs[i].end);
  return rest.replace(/[\s,;·]+/g, '') ? null : refs;
}

/** Does the indexed note cover one of these query refs? (book, and chapter when given) */
export function refHit(entry, qRefs, where) {
  if (!entry || !qRefs) return false;
  const pools = [];
  if (where !== 'text') {
    pools.push(entry.titleRefs);
    if (entry.primary) pools.push([{ ids: [entry.primary.bookId], ch: entry.primary.chapter || null, toCh: null }]);
  }
  if (where !== 'title') pools.push(entry.textRefs);
  return qRefs.some((q) => pools.some((pool) => pool.some((r) => {
    if (!r.ids.some((id) => q.ids.includes(id))) return false;
    if (q.ch == null) return true;
    if (r.ch == null) return false;
    const to = r.toCh || r.ch;
    return q.ch >= r.ch && q.ch <= to;
  })));
}

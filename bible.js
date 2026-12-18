/* bible.js – Book loading, navigation helpers, search. v7.26.0 */

import { getAllBooks, getBook, putBook } from './storage.js';
import { createMatcher } from './search-highlight.js';


/** Canonical order — all 66 books (WEB/KJV-style ids) */
export const CANONICAL_BOOKS = [
  // Old Testament
  { id: 'gen', name: 'Genesis', testament: 'OT' },
  { id: 'exo', name: 'Exodus', testament: 'OT' },
  { id: 'lev', name: 'Leviticus', testament: 'OT' },
  { id: 'num', name: 'Numbers', testament: 'OT' },
  { id: 'deu', name: 'Deuteronomy', testament: 'OT' },
  { id: 'jos', name: 'Joshua', testament: 'OT' },
  { id: 'jdg', name: 'Judges', testament: 'OT' },
  { id: 'rut', name: 'Ruth', testament: 'OT' },
  { id: '1sa', name: '1 Samuel', testament: 'OT' },
  { id: '2sa', name: '2 Samuel', testament: 'OT' },
  { id: '1ki', name: '1 Kings', testament: 'OT' },
  { id: '2ki', name: '2 Kings', testament: 'OT' },
  { id: '1ch', name: '1 Chronicles', testament: 'OT' },
  { id: '2ch', name: '2 Chronicles', testament: 'OT' },
  { id: 'ezr', name: 'Ezra', testament: 'OT' },
  { id: 'neh', name: 'Nehemiah', testament: 'OT' },
  { id: 'est', name: 'Esther', testament: 'OT' },
  { id: 'job', name: 'Job', testament: 'OT' },
  { id: 'psa', name: 'Psalms', testament: 'OT' },
  { id: 'pro', name: 'Proverbs', testament: 'OT' },
  { id: 'ecc', name: 'Ecclesiastes', testament: 'OT' },
  { id: 'sng', name: 'Song of Solomon', testament: 'OT' },
  { id: 'isa', name: 'Isaiah', testament: 'OT' },
  { id: 'jer', name: 'Jeremiah', testament: 'OT' },
  { id: 'lam', name: 'Lamentations', testament: 'OT' },
  { id: 'eze', name: 'Ezekiel', testament: 'OT' },
  { id: 'dan', name: 'Daniel', testament: 'OT' },
  { id: 'hos', name: 'Hosea', testament: 'OT' },
  { id: 'joe', name: 'Joel', testament: 'OT' },
  { id: 'amo', name: 'Amos', testament: 'OT' },
  { id: 'oba', name: 'Obadiah', testament: 'OT' },
  { id: 'jon', name: 'Jonah', testament: 'OT' },
  { id: 'mic', name: 'Micah', testament: 'OT' },
  { id: 'nah', name: 'Nahum', testament: 'OT' },
  { id: 'hab', name: 'Habakkuk', testament: 'OT' },
  { id: 'zep', name: 'Zephaniah', testament: 'OT' },
  { id: 'hag', name: 'Haggai', testament: 'OT' },
  { id: 'zec', name: 'Zechariah', testament: 'OT' },
  { id: 'mal', name: 'Malachi', testament: 'OT' },
  // New Testament
  { id: 'mat', name: 'Matthew', testament: 'NT' },
  { id: 'mrk', name: 'Mark', testament: 'NT' },
  { id: 'luk', name: 'Luke', testament: 'NT' },
  { id: 'jhn', name: 'John', testament: 'NT' },
  { id: 'act', name: 'Acts', testament: 'NT' },
  { id: 'rom', name: 'Romans', testament: 'NT' },
  { id: '1co', name: '1 Corinthians', testament: 'NT' },
  { id: '2co', name: '2 Corinthians', testament: 'NT' },
  { id: 'gal', name: 'Galatians', testament: 'NT' },
  { id: 'eph', name: 'Ephesians', testament: 'NT' },
  { id: 'php', name: 'Philippians', testament: 'NT' },
  { id: 'col', name: 'Colossians', testament: 'NT' },
  { id: '1th', name: '1 Thessalonians', testament: 'NT' },
  { id: '2th', name: '2 Thessalonians', testament: 'NT' },
  { id: '1ti', name: '1 Timothy', testament: 'NT' },
  { id: '2ti', name: '2 Timothy', testament: 'NT' },
  { id: 'tit', name: 'Titus', testament: 'NT' },
  { id: 'phm', name: 'Philemon', testament: 'NT' },
  { id: 'heb', name: 'Hebrews', testament: 'NT' },
  { id: 'jas', name: 'James', testament: 'NT' },
  { id: '1pe', name: '1 Peter', testament: 'NT' },
  { id: '2pe', name: '2 Peter', testament: 'NT' },
  { id: '1jn', name: '1 John', testament: 'NT' },
  { id: '2jn', name: '2 John', testament: 'NT' },
  { id: '3jn', name: '3 John', testament: 'NT' },
  { id: 'jud', name: 'Jude', testament: 'NT' },
  { id: 'rev', name: 'Revelation', testament: 'NT' }
];



/** Map our internal lowercase book ids to bible.helloao.org commentary book codes */
export const API_BOOK_CODE = {
  gen: "GEN", exo: "EXO", lev: "LEV", num: "NUM", deu: "DEU",
  jos: "JOS", jdg: "JDG", rut: "RUT",
  "1sa": "1SA", "2sa": "2SA", "1ki": "1KI", "2ki": "2KI",
  "1ch": "1CH", "2ch": "2CH", ezr: "EZR", neh: "NEH", est: "EST",
  job: "JOB", psa: "PSA", pro: "PRO", ecc: "ECC", sng: "SNG",
  isa: "ISA", jer: "JER", lam: "LAM", eze: "EZK", dan: "DAN",
  hos: "HOS", joe: "JOL", amo: "AMO", oba: "OBA", jon: "JON",
  mic: "MIC", nah: "NAM", hab: "HAB", zep: "ZEP", hag: "HAG",
  zec: "ZEC", mal: "MAL",
  mat: "MAT", mrk: "MRK", luk: "LUK", jhn: "JHN", act: "ACT",
  rom: "ROM", "1co": "1CO", "2co": "2CO", gal: "GAL", eph: "EPH",
  php: "PHP", col: "COL", "1th": "1TH", "2th": "2TH",
  "1ti": "1TI", "2ti": "2TI", tit: "TIT", phm: "PHM", heb: "HEB",
  jas: "JAS", "1pe": "1PE", "2pe": "2PE", "1jn": "1JN", "2jn": "2JN",
  "3jn": "3JN", jud: "JUD", rev: "REV"
};

export function toApiBookCode(bookId) {
  return API_BOOK_CODE[(bookId || "").toLowerCase()] || (bookId || "").toUpperCase();
}

export function verseKey(bookId, chapter, verse) {
  return `${bookId}.${chapter}.${verse}`;
}

export function parseKey(key) {
  const [bookId, ch, v] = key.split('.');
  return { bookId, chapter: +ch, verse: +v };
}

export async function loadSampleIfEmpty() {
  const books = await getAllBooks();
  if (books.length > 0) return books;

  try {
    const resp = await fetch('./sample-genesis.json');
    const data = await resp.json();
    for (const book of data.books) {
      await putBook(book);
    }
    return data.books;
  } catch (e) {
    console.warn('Could not load sample', e);
    return [];
  }
}

const OT_IDS = new Set(
  ['gen','exo','lev','num','deu','jos','jdg','rut','1sa','2sa','1ki','2ki','1ch','2ch','ezr','neh','est','job','psa','pro','ecc','sng','isa','jer','lam','eze','dan','hos','joe','amo','oba','jon','mic','nah','hab','zep','hag','zec','mal']
);

/** Texts outside the KJV canon (v7.26.0). Kept apart: own Books section, own label,
 *  left out of KJV search, word lists and testament counts. */
export const OTHER_BOOKS = [
  { id: '1en', name: '1 Enoch', testament: 'OTHER', url: './enoch-charles-1917.json',
    label: 'R.H. Charles 1917 · not in the KJV canon',
    promptName: 'R.H. Charles 1917 translation of 1 Enoch',
    promptNote: 'The text is 1 Enoch in R.H. Charles\'s 1917 English translation (made from the Ethiopic). It is not part of the KJV or the Protestant canon. Work only from the text given here and quote its own words; do not use KJV wording for it.' }
];
const OTHER_IDS = new Set(OTHER_BOOKS.map((b) => b.id));

export function isOtherText(bookOrId) {
  const id = typeof bookOrId === 'string' ? bookOrId : (bookOrId && bookOrId.id);
  return OTHER_IDS.has(String(id || '').toLowerCase());
}

/** The loaded books without the texts outside the KJV canon. */
export function kjvOnly(list) {
  return (list || []).filter((b) => b && !isOtherText(b));
}

export function otherTextMeta(bookId) {
  return OTHER_BOOKS.find((b) => b.id === String(bookId || '').toLowerCase()) || null;
}

/** Load a bundled text outside the KJV canon (e.g. 1 Enoch) into the book store. */
export async function loadOtherText(bookId) {
  const meta = otherTextMeta(bookId);
  if (!meta) throw new Error('Unknown text: ' + bookId);
  const resp = await fetch(meta.url);
  if (!resp.ok) throw new Error('Could not read ' + meta.url + ' from this site.');
  const json = await resp.json();
  const book = booksFromImportJson(json).find((b) => b && b.id === meta.id);
  if (!book || !Array.isArray(book.chapters) || !book.chapters.length) {
    throw new Error(meta.url + ' does not contain ' + meta.name + '.');
  }
  book.testament = 'OTHER';
  book.canonical = false;
  await putBook(book);
  return book;
}

export function bookTestament(bookId) {
  const id = String(bookId || '').toLowerCase();
  const meta = CANONICAL_BOOKS.find((b) => b.id === id);
  if (meta) return meta.testament;
  if (OTHER_IDS.has(id)) return 'OTHER';
  return OT_IDS.has(id) ? 'OT' : 'NT';
}

export function expectedTestamentCount(testament) {
  return CANONICAL_BOOKS.filter((b) => b.testament === testament).length;
}

export function booksFromImportJson(json) {
  if (!json || typeof json !== 'object') return [];
  if (Array.isArray(json.books)) return json.books;
  if (Array.isArray(json)) return json;
  if (json.id && json.chapters) return [json];
  return [];
}

export async function importBookJSON(json) {
  // Accept either { books: [...] } or a single book object
  const books = booksFromImportJson(json);
  if (!books.length) {
    throw new Error('Invalid book format: need id, name, chapters[]');
  }
  for (const book of books) {
    if (!book.id || !book.name || !Array.isArray(book.chapters)) {
      throw new Error('Invalid book format: need id, name, chapters[]');
    }
    book.testament = book.testament || bookTestament(book.id);
    await putBook(book);
  }
  return books;
}

/** Import only OT or only NT books from a single JSON (one book or many). */
export async function importTestamentJSON(json, testament) {
  const want = testament === 'NT' ? 'NT' : 'OT';
  const all = booksFromImportJson(json);
  if (!all.length) {
    throw new Error('This file is not a book JSON for this app.');
  }
  const matched = all.filter((b) => b && b.id && bookTestament(b.id) === want);
  if (!matched.length) {
    throw new Error(
      want === 'OT'
        ? 'This file has no Old Testament books.'
        : 'This file has no New Testament books.'
    );
  }
  return importBookJSON({ books: matched });
}

export function bundledTestamentUrl(testament) {
  return testament === 'NT' ? './kjv-nt.json' : './kjv-ot.json';
}

export function isSampleBook(book) {
  if (!book || book.id !== 'gen' || !Array.isArray(book.chapters)) return false;
  return book.chapters.length <= 2;
}

export function isIncompleteBook(book) {
  if (!book || !Array.isArray(book.chapters)) return true;
  if (isSampleBook(book)) return true;
  return book.chapters.length === 0;
}

export function missingTestamentBooks(loadedBooks, testament) {
  const want = testament === 'NT' ? 'NT' : 'OT';
  const have = new Map((loadedBooks || []).map((b) => [b.id, b]));
  return CANONICAL_BOOKS.filter((meta) => {
    if (meta.testament !== want) return false;
    const existing = have.get(meta.id);
    return !existing || isIncompleteBook(existing);
  });
}

export async function loadBundledTestament(testament, loadedBooks) {
  const url = bundledTestamentUrl(testament);
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error('Could not read ' + url + ' from this site. Put that file next to index.html and try again.');
  }
  const json = await resp.json();
  const packBooks = booksFromImportJson(json).filter((b) => bookTestament(b.id) === (testament === 'NT' ? 'NT' : 'OT'));
  if (!packBooks.length) {
    throw new Error('The bundled file has no ' + (testament === 'NT' ? 'New' : 'Old') + ' Testament books.');
  }
  const missing = new Set(missingTestamentBooks(loadedBooks, testament).map((m) => m.id));
  const toStore = packBooks.filter((b) => missing.has(b.id));
  if (!toStore.length) {
    return { imported: [], skipped: packBooks.length, url };
  }
  await importBookJSON({ books: toStore });
  return { imported: toStore, skipped: packBooks.length - toStore.length, url };
}

// Helpers to insert before wordHit or after it.

/** The Bible-text matcher every screen uses: whole words, "phrases", 40 = forty, 42,360 = "forty and two thousand three hundred and threescore". */
export function bibleMatcher(query, extra) {
  // v7.53.0: word endings count (sharpen finds sharpeneth, bless finds blessed); "quotes" stay exact.
  return createMatcher(query, Object.assign({ wholeWord: true, variants: numberVariants, stems: true, exactPhrases: true, extraHits: kjvNumberHits }, extra || {}));
}

// ---------- v8.11.16: numbers as the KJV writes them ----------
// The KJV writes every number in words, and in its own ways: "threescore and ten" (70), "five and
// twenty" (25), "two thousand an hundred seventy and two" (2,172), "forty and two thousand three
// hundred and threescore" (42,360). No list of spellings covers them all, so each run of number
// words in a verse is read for its value, and a typed number (42360 or 42,360) finds the runs with
// that value.
const KJV_NUM_UNIT = {
  one: 1, two: 2, twain: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  score: 20, twoscore: 40, threescore: 60, fourscore: 80, sixscore: 120,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17,
  eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30, fortieth: 40, fiftieth: 50, sixtieth: 60
};
const KJV_NUM_MULT = { hundred: 100, hundredth: 100, thousand: 1000, thousandth: 1000 };
/** Every run of number words in text: [{ start, end, value }]. "and", "a", "an" join a run. */
export function kjvNumberRuns(text) {
  const t = String(text || '');
  const re = /[A-Za-z]+|[^A-Za-z\s-]+/g;
  const toks = [];
  let m;
  while ((m = re.exec(t)) !== null) toks.push({ w: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length });
  const isNum = (w) => w in KJV_NUM_UNIT || w in KJV_NUM_MULT;
  const out = [];
  let i = 0;
  while (i < toks.length) {
    const first = toks[i].w;
    const aStart = (first === 'a' || first === 'an') && toks[i + 1] && toks[i + 1].w in KJV_NUM_MULT;
    if (!isNum(first) && !aStart) { i++; continue; }
    // the run: number words, with "and"/"a"/"an" between them (not at its end)
    let j = i, lastNum = i;
    while (j < toks.length) {
      const w = toks[j].w;
      if (isNum(w)) { lastNum = j; j++; continue; }
      if ((w === 'and' || w === 'a' || w === 'an') && toks[j + 1] && (isNum(toks[j + 1].w) || ((toks[j + 1].w === 'a' || toks[j + 1].w === 'an') && toks[j + 2] && toks[j + 2].w in KJV_NUM_MULT))) { j++; continue; }
      break;
    }
    let total = 0, cur = 0, ok = true;
    for (let k = i; k <= lastNum; k++) {
      const w = toks[k].w;
      if (w in KJV_NUM_UNIT) {
        const v = KJV_NUM_UNIT[w];
        const low = cur % 100;
        if (w === 'score') { cur = (cur || 1) * 20; continue; }
        // a place already filled means two numbers side by side ("two and two"), not one number
        if (v < 10 ? low % 10 !== 0 : v < 20 ? low % 20 !== 0 : v < 100 ? low >= 10 : low !== 0) { ok = false; break; }
        cur += v;
      } else if (w === 'hundred' || w === 'hundredth') {
        const low = cur % 100;
        cur = cur - low + (low || 1) * 100;
      } else if (w === 'thousand' || w === 'thousandth') {
        total += (cur || 1) * 1000; cur = 0;
      } else if (w !== 'and' && w !== 'a' && w !== 'an') { ok = false; }
    }
    if (ok) out.push({ start: toks[i].start, end: toks[lastNum].end, value: total + cur });
    i = lastNum + 1;
  }
  return out;
}
/** For a typed number (42360, 42,360, 70th): where the KJV text has that number in words. */
export function kjvNumberHits(unit) {
  const m = String(unit || '').trim().match(/^(\d{1,3}(?:,\d{3})+|\d+)(st|nd|rd|th)?$/i);
  if (!m) return null;
  const n = parseInt(m[1].replace(/,/g, ''), 10);
  if (!Number.isFinite(n) || n < 1) return null;
  return (text) => kjvNumberRuns(text).filter((r) => r.value === n).map((r) => ({ start: r.start, end: r.end }));
}

function escapeReg(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function wordHit(text, word) {
  const q = String(word || '').trim();
  if (!q) return false;
  const re = new RegExp(`(^|[^A-Za-z])${escapeReg(q)}([^A-Za-z]|$)`, 'i');
  return re.test(text);
}

/** Basic KJV-style number spelling for digit queries (1–9999 range is enough). */
function spellNumber(n) {
  if (!Number.isFinite(n) || n < 0 || n > 9999) return [];
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const ord = {
    one: 'first', two: 'second', three: 'third', four: 'fourth', five: 'fifth',
    six: 'sixth', seven: 'seventh', eight: 'eighth', nine: 'ninth', ten: 'tenth',
    eleven: 'eleventh', twelve: 'twelfth', thirteen: 'thirteenth', fourteen: 'fourteenth',
    fifteen: 'fifteenth', sixteen: 'sixteenth', seventeen: 'seventeenth', eighteen: 'eighteenth',
    nineteen: 'nineteenth', twenty: 'twentieth', thirty: 'thirtieth', forty: 'fortieth',
    fifty: 'fiftieth', sixty: 'sixtieth', seventy: 'seventieth', eighty: 'eightieth', ninety: 'ninetieth'
  };

  function under100(x) {
    if (x < 20) return ones[x];
    const t = Math.floor(x / 10);
    const o = x % 10;
    return tens[t] + (o ? '-' + ones[o] : '');
  }

  function card(x) {
    if (x === 0) return 'zero';
    if (x < 100) return under100(x);
    if (x < 1000) {
      const h = Math.floor(x / 100);
      const r = x % 100;
      return ones[h] + ' hundred' + (r ? ' and ' + under100(r) : '');
    }
    const th = Math.floor(x / 1000);
    const r = x % 1000;
    let s = ones[th] + ' thousand';
    if (r) {
      if (r < 100) s += ' and ' + under100(r);
      else s += ' ' + card(r);
    }
    return s;
  }

  const c = card(n);
  const forms = [c];
  // ordinal on the last word
  const parts = c.split(/[\s-]+/);
  const last = parts[parts.length - 1];
  if (ord[last]) {
    const ordForm = c.replace(new RegExp(last + '$'), ord[last]);
    forms.push(ordForm);
  }
  // also without "and"
  if (c.includes(' and ')) forms.push(c.replace(/ and /g, ' '));
  return [...new Set(forms)];
}

export function numberVariants(q) {
  const s = String(q || '').trim();
  const m = s.match(/^(\d{1,3}(?:,\d{3})+|\d+)(st|nd|rd|th)?$/i);
  if (!m) return [];
  const n = parseInt(m[1].replace(/,/g, ''), 10);
  if (!Number.isFinite(n) || n < 1 || n > 9999) return [];
  return spellNumber(n);
}

function isExactMatch(text, q) {
  if (!text || !q) return false;
  const query = String(q).trim();
  if (!query) return false;
  if (wordHit(text, query)) return true;
  const nums = numberVariants(query);
  for (const form of nums) {
    if (wordHit(text, form)) return true;
  }
  return false;
}

function matchesQuery(text, q) {
  if (!text || !q) return false;
  const query = String(q).trim();
  if (!query) return false;
  if (isExactMatch(text, query)) return true;
  const tokens = query.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    return tokens.every((tok) => wordHit(text, tok));
  }
  return false;
}


function booksInCanonOrder(bookList) {
  const idx = new Map(CANONICAL_BOOKS.map((b, i) => [b.id, i]));
  return (bookList || []).slice().sort((a, b) => {
    const ia = idx.has(a.id) ? idx.get(a.id) : 999;
    const ib = idx.has(b.id) ? idx.get(b.id) : 999;
    if (ia !== ib) return ia - ib;
    return String(a.id).localeCompare(String(b.id));
  });
}

export async function searchBooks(query, books, onProgress) {
  if (!query || query.trim().length < 2) return [];
  const q = query.trim();
  const matcher = bibleMatcher(q);
  if (matcher.isEmpty) return [];
  const results = [];
  const ordered = booksInCanonOrder(books);
  let scanned = 0;

  for (const book of ordered) {
    scanned++;
    if (typeof onProgress === 'function') {
      onProgress(book && book.name ? book.name : book.id, scanned, ordered.length);
    }
    if (!book || !Array.isArray(book.chapters)) continue;
    for (const ch of book.chapters) {
      if (!ch || !Array.isArray(ch.verses)) continue;
      for (const v of ch.verses) {
        const text = v && v.text;
        if (!text || !matcher.test(text)) continue;
        const exact = matcher.exact(text);
        results.push({
          key: verseKey(book.id, ch.number, v.number),
          bookId: book.id,
          bookName: book.name,
          chapter: ch.number,
          verse: v.number,
          text,
          snippet: highlightSnippet(text, q.toLowerCase()),
          exact
        });
      }
    }
    if (scanned % 4 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  // Exact phrase (or number form) first, then all-words; both keep Bible order.
  results.sort((a, b) => (b.exact ? 1 : 0) - (a.exact ? 1 : 0));
  return results;
}

/**
 * Occurrences of one English word: this book first, then the rest of loaded KJV.
 * Returns { bookHits, otherHits, bookCount, otherCount } with readable labels.
 */
export function searchWordOccurrences(word, bookList, currentBookId, limitEach = 24) {
  const q = String(word || '').trim();
  const bookHits = [];
  const otherHits = [];
  if (!q) return { bookHits, otherHits, bookCount: 0, otherCount: 0 };

  let bookCount = 0;
  let otherCount = 0;
  for (const book of bookList || []) {
    const inBook = book.id === currentBookId;
    for (const ch of book.chapters || []) {
      for (const v of ch.verses || []) {
        if (!wordHit(v.text, q)) continue;
        const row = {
          key: verseKey(book.id, ch.number, v.number),
          bookId: book.id,
          bookName: book.name,
          chapter: ch.number,
          verse: v.number,
          text: v.text,
          snippet: highlightSnippet(v.text, q.toLowerCase())
        };
        if (inBook) {
          bookCount++;
          if (bookHits.length < limitEach) bookHits.push(row);
        } else {
          otherCount++;
          if (otherHits.length < limitEach) otherHits.push(row);
        }
      }
    }
  }
  return { bookHits, otherHits, bookCount, otherCount };
}

function highlightSnippet(text, q) {
  const idx = text.toLowerCase().indexOf(q);
  if (idx < 0) return text.slice(0, 120) + (text.length > 120 ? '…' : '');
  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, idx + q.length + 60);
  let snip = (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  return snip;
}

export function getVerseText(books, bookId, chapter, verse) {
  const book = books.find(b => b.id === bookId);
  if (!book) return null;
  const ch = book.chapters.find(c => c.number === chapter);
  if (!ch) return null;
  const v = ch.verses.find(vv => vv.number === verse);
  return v ? v.text : null;
}

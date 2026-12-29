/* storage.js – IndexedDB wrapper for all private data. v6.59.0
   Everything stays on-device. No network calls.
*/

const DB_NAME = 'nasb-study-db';
const DB_VERSION = 13;

let db = null;

export function openDB() {
  return new Promise((resolve, reject) => {
    if (db) return resolve(db);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains('books')) {
        database.createObjectStore('books', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('highlights')) {
        database.createObjectStore('highlights', { keyPath: 'key' }); // key = "gen.1.3"
      }
      if (!database.objectStoreNames.contains('notes')) {
        database.createObjectStore('notes', { keyPath: 'key' });
      }
      if (!database.objectStoreNames.contains('crossrefs')) {
        database.createObjectStore('crossrefs', { keyPath: 'key' });
      }
      if (!database.objectStoreNames.contains('learning')) {
        database.createObjectStore('learning', { keyPath: 'id' }); // single record "model"
      }
      if (!database.objectStoreNames.contains('settings')) {
        database.createObjectStore('settings', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('history')) {
        database.createObjectStore('history', { keyPath: 'id' }); // last position
      }
      if (!database.objectStoreNames.contains('sharedNotes')) {
        database.createObjectStore('sharedNotes', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('lexicon')) {
        database.createObjectStore('lexicon', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('commentaryCache')) {
        database.createObjectStore('commentaryCache', { keyPath: 'key' });
      }
      if (!database.objectStoreNames.contains('wordMarks')) {
        // Per-occurrence Tap-a-word marks: key = verseKey, marks = [startOffset, ...]
        database.createObjectStore('wordMarks', { keyPath: 'key' });
      }
      if (!database.objectStoreNames.contains('tsk')) {
        // Full TSK phrase-level pack from CrossReferences.org (CC BY 4.0)
        database.createObjectStore('tsk', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('topics')) {
        // Optional Torrey topical pack (verse refs only)
        database.createObjectStore('topics', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('chains')) {
        // Named saved study chains (title + explanation + ordered refs)
        database.createObjectStore('chains', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('generalNotes')) {
        database.createObjectStore('generalNotes', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('noteImages')) {
        // Original image blobs for notes and chains (no resize)
        database.createObjectStore('noteImages', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('summaryNotes')) {
        // Chapter and book summaries. Not tied to a verse.
        database.createObjectStore('summaryNotes', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('literaryStructures')) {
        // User-saved literary structure outlines for chapters. key = "bookId.chapter"
        database.createObjectStore('literaryStructures', { keyPath: 'key' });
      }
      if (!database.objectStoreNames.contains('keyWords')) {
        // v7.8.0: key words marked in a chapter. key = "bookId.chapter", items = [{id, text, slot, forms, note, hidden}]
        database.createObjectStore('keyWords', { keyPath: 'key' });
      }
    };
    req.onsuccess = (e) => {
      db = e.target.result;
      // Let a newer copy of the app (another tab) upgrade the database.
      db.onversionchange = () => { try { db.close(); } catch (_) {} db = null; };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

function tx(storeName, mode = 'readonly') {
  return db.transaction(storeName, mode).objectStore(storeName);
}

export async function putBook(book) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('books', 'readwrite').put(book);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function getAllBooks() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('books').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

export async function getBook(id) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('books').get(id);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function deleteBook(id) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('books', 'readwrite').delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

/* Highlights v3: { key, ranges: [ {color, start, end} ] }
   Backward compatible with old { key, colors: ["red"] } whole-verse format.
*/
export async function getHighlights(key) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('highlights').get(key);
    r.onsuccess = () => {
      const row = r.result;
      if (!row) return res([]);
      // Migrate old format on the fly
      if (row.colors && !row.ranges) {
        // Old whole-verse colors → convert later when we know text length
        return res({ _legacyColors: row.colors });
      }
      return res(row.ranges || []);
    };
    r.onerror = () => rej(r.error);
  });
}

export async function setHighlights(key, ranges) {
  await openDB();
  return new Promise((res, rej) => {
    // ranges = array of {color, start, end}
    const r = tx('highlights', 'readwrite').put({ key, ranges });
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function getAllHighlights() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('highlights').getAll();
    r.onsuccess = () => {
      const rows = r.result || [];
      // Normalize for callers that expect .colors or .ranges
      res(rows.map(row => {
        if (row.colors && !row.ranges) {
          return { key: row.key, ranges: row.colors.map(c => ({ color: c, start: 0, end: 99999 })), _legacy: true };
        }
        return row;
      }));
    };
    r.onerror = () => rej(r.error);
  });
}

/* Notes */
export async function getNote(key) {
  const rec = await getNoteRecord(key);
  return rec ? (rec.text || '') : '';
}

export async function getNoteRecord(key) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('notes').get(key);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function setNote(key, text, imageIds, range) {
  await openDB();
  const ids = Array.isArray(imageIds) ? imageIds.filter(Boolean) : null;
  const hasRangeArg = arguments.length >= 4;
  const rangeStr = hasRangeArg ? String(range || '').trim() : null;
  return new Promise((res, rej) => {
    const transaction = db.transaction('notes', 'readwrite');
    transaction.oncomplete = () => res();
    transaction.onerror = () => rej(transaction.error);
    transaction.onabort = () => rej(transaction.error || new Error('Note save did not finish'));
    const store = transaction.objectStore('notes');
    const getReq = store.get(key);
    getReq.onsuccess = () => {
      const existing = getReq.result || {};
      const finalRange = hasRangeArg ? rangeStr : (existing.range || '');
      const emptyText = !text || !String(text).trim();
      const emptyImgs = !ids || !ids.length;
      const emptyRange = !finalRange;
      if (emptyText && emptyImgs && emptyRange) store.delete(key);
      else store.put({ key, text: text || '', imageIds: ids || [], range: finalRange });
    };
    getReq.onerror = () => rej(getReq.error);
  });
}

export async function getAllNotes() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('notes').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

// Private verse notes of one chapter (keys "bookId.chapter.verse"), v7.0.51.
export async function getNotesForChapter(bookId, chapter) {
  await openDB();
  const prefix = bookId + '.' + chapter + '.';
  return new Promise((res, rej) => {
    const r = tx('notes').getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'));
    r.onsuccess = () => res((r.result || []).filter((n) => n && /^\d+$/.test(String(n.key || '').slice(prefix.length))));
    r.onerror = () => rej(r.error);
  });
}

/* Cross-refs: { key, refs: [{ target: "mat.5.3", label?: "" }] } */
export async function getCrossRefs(key) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('crossrefs').get(key);
    r.onsuccess = () => res(r.result ? r.result.refs : []);
    r.onerror = () => rej(r.error);
  });
}

export async function setCrossRefs(key, refs) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('crossrefs', 'readwrite').put({ key, refs });
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function getAllCrossRefs() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('crossrefs').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

/** One-pass chapter maps. Does not change stored records. */
export async function getChapterVerseMaps(keys) {
  const keySet = new Set(keys || []);
  const highlightMap = {};
  const noteMap = {};
  const xrefPersonal = {};
  const wordMarkMap = {};
  const [highlights, notes, xrefs, marks] = await Promise.all([
    getAllHighlights(),
    getAllNotes(),
    getAllCrossRefs(),
    getAllWordMarks()
  ]);
  for (const row of highlights) {
    if (!row || !keySet.has(row.key)) continue;
    if (row._legacy) {
      highlightMap[row.key] = { _legacyColors: (row.ranges || []).map((r) => r.color) };
    } else {
      highlightMap[row.key] = row.ranges || [];
    }
  }
  for (const row of notes) {
    if (!row || !keySet.has(row.key)) continue;
    const hasText = !!(String(row.text || row.body || row.note || '').trim());
    const hasImgs = Array.isArray(row.imageIds) && row.imageIds.length;
    noteMap[row.key] = hasText || hasImgs;
  }
  for (const row of xrefs) {
    if (!row || !keySet.has(row.key)) continue;
    xrefPersonal[row.key] = Array.isArray(row.refs) && row.refs.length > 0;
  }
  for (const row of marks) {
    if (!row || !keySet.has(row.key)) continue;
    wordMarkMap[row.key] = row.marks || [];
  }
  return { highlightMap, noteMap, xrefPersonal, wordMarkMap };
}

/* Learning model – simple keyword boosts from user feedback */
export async function getLearningModel() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('learning').get('model');
    r.onsuccess = () => res(r.result ? r.result.data : { boosts: {}, demotes: {} });
    r.onerror = () => rej(r.error);
  });
}

export async function saveLearningModel(data) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('learning', 'readwrite').put({ id: 'model', data });
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

/* Settings */
export async function getSettings() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('settings').get('prefs');
    r.onsuccess = () => res(r.result ? r.result : {
      id: 'prefs',
      fontSize: 1.35,
      lineHeight: 1.75,
      highContrast: false
    });
    r.onerror = () => rej(r.error);
  });
}

export async function saveSettings(prefs) {
  await openDB();
  prefs.id = 'prefs';
  return new Promise((res, rej) => {
    const r = tx('settings', 'readwrite').put(prefs);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

/* Last position */
export async function getLastPosition() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('history').get('last');
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function saveLastPosition(pos) {
  await openDB();
  pos.id = 'last';
  return new Promise((res, rej) => {
    const r = tx('history', 'readwrite').put(pos);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}



/* ----- Shared notes (one note → many verses) ----- */
function newSharedId() {
  return 'sn_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

export async function getSharedNote(id) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('sharedNotes').get(id);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function getAllSharedNotes() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('sharedNotes').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

export async function saveSharedNote(note) {
  await openDB();
  if (!note.id) note.id = newSharedId();
  if (!Array.isArray(note.verseKeys)) note.verseKeys = [];
  return new Promise((res, rej) => {
    const transaction = db.transaction('sharedNotes', 'readwrite');
    transaction.oncomplete = () => res(note);
    transaction.onerror = () => rej(transaction.error);
    transaction.onabort = () => rej(transaction.error || new Error('Shared note save did not finish'));
    transaction.objectStore('sharedNotes').put(note);
  });
}

export async function deleteSharedNote(id) {
  await openDB();
  return new Promise((res, rej) => {
    const transaction = db.transaction('sharedNotes', 'readwrite');
    transaction.oncomplete = () => res();
    transaction.onerror = () => rej(transaction.error);
    transaction.onabort = () => rej(transaction.error || new Error('Shared note delete did not finish'));
    transaction.objectStore('sharedNotes').delete(id);
  });
}

/* ----- General notes (titled, not tied to a verse) ----- */
// Custom categories live in localStorage under this key (app.js reads/writes it);
// they ride along in Export / Import study data.
const CUSTOM_CATEGORIES_KEY = 'kjv-custom-categories';
function readCustomCategories() {
  try {
    const raw = localStorage.getItem(CUSTOM_CATEGORIES_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return (map && typeof map === 'object') ? map : {};
  } catch (_) { return {}; }
}

function newGeneralNoteId() {
  return 'gn_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

export async function getGeneralNote(id) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('generalNotes').get(id);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function getAllGeneralNotes() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('generalNotes').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

// opts.touch === false keeps the note's "last edited" time. Used for category
// rename/delete and for import, so those never reshuffle the Last edited order.
export async function saveGeneralNote(note, opts = {}) {
  await openDB();
  const now = new Date().toISOString();
  if (!note.id) note.id = newGeneralNoteId();
  if (!note.createdAt) note.createdAt = now;
  if (opts.touch !== false || !note.updatedAt) note.updatedAt = now;
  note.title = (note.title || '').trim();
  note.text = note.text || '';
  return new Promise((res, rej) => {
    const r = tx('generalNotes', 'readwrite').put(note);
    r.onsuccess = () => res(note);
    r.onerror = () => rej(r.error);
  });
}

export async function deleteGeneralNote(id) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('generalNotes', 'readwrite').delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}


/* ----- Summary notes (chapter / book, not tied to a verse) ----- */
function newSummaryNoteId() {
  return 'sn_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

export async function getSummaryNote(id) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('summaryNotes').get(id);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function getAllSummaryNotes() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('summaryNotes').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

function summaryTitleKey(note) {
  const kind = note && note.kind === 'book' ? 'book' : 'chapter';
  const title = String(note && note.title || '').trim().toLowerCase();
  return title ? (kind + '\n' + title) : '';
}

function earlierSummary(a, b) {
  const ta = Date.parse(a && a.createdAt || '') || 0;
  const tb = Date.parse(b && b.createdAt || '') || 0;
  if (ta !== tb) return ta - tb;
  return String(a && a.id || '').localeCompare(String(b && b.id || ''));
}

export async function collapseDuplicateSummaryNotes() {
  const list = await getAllSummaryNotes();
  const groups = new Map();
  for (const note of list) {
    const key = summaryTitleKey(note);
    if (!key || !note.id) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(note);
  }
  for (const notes of groups.values()) {
    if (notes.length < 2) continue;
    notes.sort(earlierSummary);
    for (const extra of notes.slice(1)) await deleteSummaryNote(extra.id);
  }
}

export async function saveSummaryNote(note, options) {
  await openDB();
  const now = new Date().toISOString();
  if (!note.id) note.id = newSummaryNoteId();
  if (!note.createdAt) note.createdAt = now;
  note.updatedAt = now;
  note.kind = note.kind === 'book' ? 'book' : 'chapter';
  note.title = (note.title || '').trim();
  note.text = note.text || '';
  if (note.ref != null) note.ref = String(note.ref);
  if (note.legacyText != null) note.legacyText = String(note.legacyText);
  if (Array.isArray(note.answers)) {
    note.answers = note.answers.map(a => (a == null ? '' : String(a)));
  }
  const key = summaryTitleKey(note);
  if (key && !(options && options.keepId)) {
    const same = (await getAllSummaryNotes()).filter((n) => summaryTitleKey(n) === key);
    if (same.length) {
      same.sort(earlierSummary);
      const keep = same[0];
      note.id = keep.id;
      if (keep.createdAt) note.createdAt = keep.createdAt;
      for (const extra of same) {
        if (extra.id !== keep.id) await deleteSummaryNote(extra.id);
      }
    }
  }
  return new Promise((res, rej) => {
    const r = tx('summaryNotes', 'readwrite').put(note);
    r.onsuccess = () => res(note);
    r.onerror = () => rej(r.error);
  });
}

export async function deleteSummaryNote(id) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('summaryNotes', 'readwrite').delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

/** Find shared note that includes this verse key, if any */
export async function findSharedNoteForVerse(verseKey) {
  const all = await getAllSharedNotes();
  return all.find(n => Array.isArray(n.verseKeys) && n.verseKeys.includes(verseKey)) || null;
}



/* ----- Lexicon (Strong's) ----- */
export async function saveLexiconPack(pack) {
  await openDB();
  // Store meta + entries as one record for simplicity
  return new Promise((res, rej) => {
    const r = tx('lexicon', 'readwrite').put({ id: 'strongs', ...pack });
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function getLexiconPack() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('lexicon').get('strongs');
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function searchLexicon(query) {
  const pack = await getLexiconPack();
  if (!pack || !pack.entries) return [];
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];
  const results = [];
  // Direct Strong's number: H1, G26, 26, h1254
  const numMatch = q.match(/^([hg])?\s*(\d{1,5})$/i);
  if (numMatch) {
    const n = numMatch[2];
    for (const prefix of (numMatch[1] ? [numMatch[1].toUpperCase()] : ['H', 'G'])) {
      const id = prefix + n;
      if (pack.entries[id]) {
        results.push({ id, ...pack.entries[id] });
      }
      // also try without leading zeros issues - already exact
    }
    if (results.length) return results;
  }
  // Text search in gloss / kjv / lemma / xlit
  for (const [id, e] of Object.entries(pack.entries)) {
    const hay = `${e.gloss} ${e.kjv} ${e.lemma} ${e.xlit} ${e.pron}`.toLowerCase();
    if (hay.includes(q)) {
      results.push({ id, ...e });
      if (results.length >= 40) break;
    }
  }
  return results;
}

/* ----- TSK Cross-reference pack (CrossReferences.org, CC BY 4.0) ----- */
export async function saveTskPack(pack) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('tsk', 'readwrite').put({ id: 'tsk', ...pack });
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function getTskPack() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('tsk').get('tsk');
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

/** Return phrase-level groups for one verse key, or [] if pack not installed / no data. */
export async function getTskForVerse(key) {
  const pack = await getTskPack();
  if (!pack || !pack.verses) return [];
  return pack.verses[key] || [];
}

/* ----- Word marks (Tap-a-word Strong's – per-occurrence user marks) ----- */
/** @returns {number[]} sorted unique start offsets for marked words in this verse */
export async function getWordMarks(key) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('wordMarks').get(key);
    r.onsuccess = () => {
      const row = r.result;
      const marks = (row && Array.isArray(row.marks)) ? row.marks.map(n => +n).filter(n => Number.isFinite(n) && n >= 0) : [];
      res([...new Set(marks)].sort((a, b) => a - b));
    };
    r.onerror = () => rej(r.error);
  });
}

/** Replace the full mark list for a verse. Pass [] to clear. */
export async function setWordMarks(key, marks) {
  await openDB();
  const clean = [...new Set((marks || []).map(n => +n).filter(n => Number.isFinite(n) && n >= 0))].sort((a, b) => a - b);
  return new Promise((res, rej) => {
    if (!clean.length) {
      const r = tx('wordMarks', 'readwrite').delete(key);
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
      return;
    }
    const r = tx('wordMarks', 'readwrite').put({ key, marks: clean });
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function getAllWordMarks() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('wordMarks').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}


/* ----- Commentary cache (Adam Clarke / Tyndale from bible.helloao.org) ----- */
export async function getCachedCommentary(key) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('commentaryCache').get(key);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function saveCachedCommentary(key, data) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('commentaryCache', 'readwrite').put({ key, ...data, cachedAt: new Date().toISOString() });
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

/* ----- Export / Import all personal data ----- */
export async function exportAllData() {
  await openDB();
  const [books, highlights, notes, crossrefs, learning, settings, history, sharedNotes, wordMarks, chains, generalNotes, noteImages, summaryNotes] = await Promise.all([
    getAllBooks(),
    getAllHighlights(),
    new Promise((res, rej) => {
      const r = tx('notes').getAll();
      r.onsuccess = () => res(r.result || []);
      r.onerror = () => rej(r.error);
    }),
    new Promise((res, rej) => {
      const r = tx('crossrefs').getAll();
      r.onsuccess = () => res(r.result || []);
      r.onerror = () => rej(r.error);
    }),
    getLearningModel(),
    getSettings(),
    getLastPosition(),
    getAllSharedNotes(),
    getAllWordMarks(),
    getAllChains(),
    getAllGeneralNotes(),
    getAllNoteImages(),
    getAllSummaryNotes()
  ]);
  // v7.1.0: literary structures (chapter outlines, book outlines and the section answers typed
  // in Chapter study) were never part of the backup. They are now.
  let literaryStructures = [];
  try { literaryStructures = await getAllLiteraryStructures(); } catch (_) {}
  let keyWords = [];
  try { keyWords = await getAllKeyWords(); } catch (_) {}
  await collapseDuplicateSummaryNotes();
  const summaryNotesClean = await getAllSummaryNotes();

  const imagesOut = [];
  for (const img of (noteImages || [])) {
    imagesOut.push(await noteImageToExport(img));
  }

  // v8.39.0: what the app keeps in the browser's small store (collected verses, drafts not yet
  // saved, the chain library, words you marked as right, your sidebar…) was not in the backup.
  // Everything of the app's is now, except how backups themselves are set up.
  const localStore = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^kjv-/.test(k) && !/^kjv-(backup|unlocked)/.test(k)) localStore[k] = localStorage.getItem(k);
    }
  } catch (_) {}
  return {
    format: 'kjv-study-backup',
    version: 6,
    localStore,
    exportedAt: new Date().toISOString(),
    books,
    highlights,
    notes,
    crossrefs,
    learning,
    settings,
    history,
    sharedNotes,
    wordMarks,
    chains,
    generalNotes,
    generalNoteCategories: readCustomCategories(),
    summaryNotes: summaryNotesClean,
    noteImages: imagesOut,
    literaryStructures,
    keyWords
  };
}

/** Puts each patch in its box when that is empty or holds a text of `was`; how many were left as they are (a box that has it already is not one). */
export function patchAnswers(rec, patch) {
  const s = rec && rec.structure, norm = (x) => String(x || '').replace(/\s+/g, ' ').trim();
  let left = 0;
  patch.forEach((p) => {
    const g = s && Array.isArray(s[p.in]) ? s[p.in].find((x) => (p.in === 'groups' ? (x.labels || []).join(' / ') : x.label) === p.label) : null;
    if (!g) { left++; return; }
    const a = g.answers = Array.isArray(g.answers) ? g.answers : [];
    while (a.length <= p.i) a.push('');
    const now = norm(a[p.i]);
    if (now === norm(p.text)) return;
    if (!now || (p.was || []).some((w) => norm(w) === now)) a[p.i] = p.text; else left++;
  });
  return left;
}

export async function importAllData(data, { replace = true } = {}) {
  if (!data || (data.format !== 'kjv-study-backup' && data.format !== 'nasb-study-backup')) {
    throw new Error('Not a valid KJV Study backup file');
  }
  await openDB();
  // v8.60.0: what was left as it is, because this device's copy is newer; the window says so instead of leaving it out without a word.
  const kept = [];

  // Books
  if (Array.isArray(data.books)) {
    for (const book of data.books) {
      await putBook(book);
    }
  }

  // Highlights (support both old colors and new ranges shapes)
  if (Array.isArray(data.highlights)) {
    for (const row of data.highlights) {
      if (!row || !row.key) continue;
      if (row.ranges) {
        await setHighlights(row.key, row.ranges);
      } else if (row.colors) {
        // legacy – store as full-verse ranges with a placeholder end; render will clamp
        await setHighlights(row.key, row.colors.map(c => ({ color: c, start: 0, end: 99999 })));
      }
    }
  }

  // Notes
  if (Array.isArray(data.notes)) {
    for (const row of data.notes) {
      if (row && row.key) await setNote(row.key, row.text || '', row.imageIds || []);
    }
  }

  // Cross-refs
  if (Array.isArray(data.crossrefs)) {
    for (const row of data.crossrefs) {
      if (row && row.key) await setCrossRefs(row.key, row.refs || []);
    }
  }

  // Learning model
  if (data.learning) {
    await saveLearningModel(data.learning);
  }

  // Settings
  if (data.settings) {
    await saveSettings(data.settings);
  }

  // Last position
  if (data.history) {
    await saveLastPosition(data.history);
  }

  // Shared notes
  if (Array.isArray(data.sharedNotes)) {
    for (const note of data.sharedNotes) {
      if (note && note.id) await saveSharedNote(note);
    }
  }

  // Word marks (Tap-a-word per-occurrence marks)
  if (Array.isArray(data.wordMarks)) {
    for (const row of data.wordMarks) {
      if (row && row.key) await setWordMarks(row.key, row.marks || []);
    }
  }

  // Saved study chains
  if (Array.isArray(data.chains)) {
    for (const chain of data.chains) {
      if (chain && chain.id) await saveChain(chain, { keepUpdatedAt: true });
    }
  }

  if (Array.isArray(data.generalNotes)) {
    for (const note of data.generalNotes) {
      if (note && note.id) await saveGeneralNote(note, { touch: false });
    }
  }

  // Custom General-note categories (name -> definition). Merged: a category
  // already on this device keeps its definition.
  if (data.generalNoteCategories && typeof data.generalNoteCategories === 'object') {
    const merged = Object.assign({}, data.generalNoteCategories, readCustomCategories());
    try { localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(merged)); } catch (_) {}
  }

  // v8.39.0: the browser's small store, as it was when the backup was made.
  if (data.localStore && typeof data.localStore === 'object') {
    for (const [k, v] of Object.entries(data.localStore)) {
      if (/^kjv-/.test(k) && !/^kjv-(backup|unlocked)/.test(k) && typeof v === 'string') { try { localStorage.setItem(k, v); } catch (_) {} }
    }
  }

  if (Array.isArray(data.summaryNotes)) {
    for (const note of data.summaryNotes) {
      if (note && note.id) await saveSummaryNote(note, { keepId: true });
    }
    await collapseDuplicateSummaryNotes();
  }

  // Literary structures (v7.1.0). A backup copy never replaces a newer outline saved on this device.
  if (Array.isArray(data.literaryStructures)) {
    for (const rec of data.literaryStructures) {
      if (!rec || !rec.key) continue;
      let local = null;
      try { local = await getLiteraryStructureUser(rec.key); } catch (_) {}
      // v8.60.0: { key, patch: [{ in: 'elements' | 'groups', label, i, text, was: [] }] } fills single boxes of the outline that is here:
      // an empty box, or one that still holds a text named in `was`. All else he wrote stays.
      if (Array.isArray(rec.patch)) { if (local) { const left = patchAnswers(local, rec.patch); await putLiteraryStructureRecord(Object.assign(local, { savedAt: new Date().toISOString() })); if (left) kept.push({ key: rec.key, boxes: left }); } else kept.push({ key: rec.key, boxes: rec.patch.length }); continue; }
      if (local && String(local.savedAt || '') > String(rec.savedAt || '')) { kept.push({ key: rec.key }); continue; }
      await putLiteraryStructureRecord(rec);
    }
  }

  // Key words (v7.8.0). Merged by words: a key word already on this device keeps its marker.
  if (Array.isArray(data.keyWords)) {
    for (const rec of data.keyWords) {
      if (!rec || !rec.key || !Array.isArray(rec.items)) continue;
      let local = await getKeyWords(rec.key);
      // v7.58.0: word-study entries (kind 'ws') are merged by id, so the same word kept for two
      // different pairs stays two entries; older key words by their text, as before.
      const sameKey = (k) => (k && k.kind === 'ws' ? 'ws:' + k.id : 'kw:' + String((k && k.text) || '').toLowerCase());
      // v8.51.2: saved later than the words on this device, the backup's notes on them are the ones to keep (as with outlines);
      // before, a word already here kept its old note and the restored one was left out without a word.
      const mine = (await getAllKeyWords()).find((r) => r && r.key === rec.key);
      if (mine && String(rec.savedAt || '') > String(mine.savedAt || '')) {
        const theirs = new Map(rec.items.filter((k) => k && k.id && k.text).map((k) => [sameKey(k), k]));
        local = local.map((k) => theirs.get(sameKey(k)) || k);
      }
      else if (mine) {
        // v8.60.0: an older note on a word that is written differently here is left out; say so.
        const here = new Map(local.map((k) => [sameKey(k), k])), w = (k) => JSON.stringify([k.why || '', k.whyBy || {}]);
        if (rec.items.some((k) => k && k.text && here.has(sameKey(k)) && w(here.get(sameKey(k))) !== w(k)) && !kept.some((x) => x.key === rec.key)) kept.push({ key: rec.key });
      }
      const have = new Set(local.map(sameKey));
      const merged = local.concat(rec.items.filter((k) => k && k.text && !have.has(sameKey(k))));
      await setKeyWords(rec.key, merged);
    }
  }

  if (Array.isArray(data.noteImages)) {
    for (const img of data.noteImages) {
      if (img && img.id) await importNoteImage(img);
    }
  }
  return { kept };
}

/* ----- Topical pack (Torrey refs only) ----- */
export async function saveTopicsPack(pack) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('topics', 'readwrite').put({ id: 'topics', ...pack });
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function getTopicsPack() {
  await openDB();
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('topics')) return res(null);
    const r = tx('topics').get('topics');
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

/* ----- Saved study chains ----- */
function newChainId() {
  return 'ch_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

// opts.keepUpdatedAt: a change that is not an edit (pin, tag, arrange, last used) keeps "edited" as it was.
export async function saveChain(chain, opts) {
  await openDB();
  if (!chain.id) chain.id = newChainId();
  if (!Array.isArray(chain.nodes)) chain.nodes = [];
  chain.title = (chain.title || '').trim() || 'Untitled chain';
  chain.note = chain.note || '';
  if (!(opts && opts.keepUpdatedAt && chain.updatedAt)) chain.updatedAt = new Date().toISOString();
  if (!chain.createdAt) chain.createdAt = chain.updatedAt;
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('chains')) return rej(new Error('Chains store missing'));
    const r = tx('chains', 'readwrite').put(chain);
    r.onsuccess = () => res(chain);
    r.onerror = () => rej(r.error);
  });
}

export async function getChain(id) {
  await openDB();
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('chains')) return res(null);
    const r = tx('chains').get(id);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function getAllChains() {
  await openDB();
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('chains')) return res([]);
    const r = tx('chains').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

export async function deleteChain(id) {
  await openDB();
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('chains')) return res();
    const r = tx('chains', 'readwrite').delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function getChainsForVerse(verseKey) {
  const all = await getAllChains();
  return all.filter((c) => Array.isArray(c.nodes) && c.nodes.some((n) => n && n.key === verseKey));
}

/* ----- Note / chain images (original pixels, stored as Blob) ----- */
function newImageId() {
  return 'img_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
}

export async function saveNoteImage(file) {
  await openDB();
  if (!file) throw new Error('No image file');
  const blob = file instanceof Blob ? file : new Blob([file]);
  const rec = {
    id: newImageId(),
    blob,
    mime: blob.type || 'image/jpeg',
    name: (file && file.name) ? String(file.name) : '',
    size: blob.size || 0,
    createdAt: new Date().toISOString()
  };
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('noteImages')) return rej(new Error('Images store missing'));
    const r = tx('noteImages', 'readwrite').put(rec);
    r.onsuccess = () => res(rec);
    r.onerror = () => rej(r.error);
  });
}

export async function getNoteImage(id) {
  await openDB();
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('noteImages')) return res(null);
    const r = tx('noteImages').get(id);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function getNoteImages(ids) {
  const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
  const out = [];
  for (const id of list) {
    const rec = await getNoteImage(id);
    if (rec) out.push(rec);
  }
  return out;
}

export async function deleteNoteImage(id) {
  await openDB();
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('noteImages')) return res();
    const r = tx('noteImages', 'readwrite').delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function deleteNoteImages(ids) {
  const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
  for (const id of list) await deleteNoteImage(id);
}

export async function getAllNoteImages() {
  await openDB();
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('noteImages')) return res([]);
    const r = tx('noteImages').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

async function noteImageToExport(img) {
  if (!img) return null;
  let dataUrl = '';
  try {
    if (img.blob) dataUrl = await blobToDataUrl(img.blob);
    else if (img.dataUrl) dataUrl = img.dataUrl;
  } catch (_) {}
  return {
    id: img.id,
    mime: img.mime || '',
    name: img.name || '',
    size: img.size || 0,
    createdAt: img.createdAt || '',
    dataUrl
  };
}

async function importNoteImage(row) {
  if (!row || !row.id) return;
  let blob = row.blob;
  if (!blob && row.dataUrl && typeof row.dataUrl === 'string') {
    try {
      const res = await fetch(row.dataUrl);
      blob = await res.blob();
    } catch (_) {
      blob = null;
    }
  }
  if (!blob) return;
  await openDB();
  const rec = {
    id: row.id,
    blob,
    mime: row.mime || blob.type || 'image/jpeg',
    name: row.name || '',
    size: blob.size || row.size || 0,
    createdAt: row.createdAt || new Date().toISOString()
  };
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains('noteImages')) return res();
    const r = tx('noteImages', 'readwrite').put(rec);
    r.onsuccess = () => res(rec);
    r.onerror = () => rej(r.error);
  });
}

// ---------- Literary structures (user-saved chapter outlines) ----------
export async function saveLiteraryStructure(key, outlineText, structure) {
  await openDB();
  const rec = {
    key,
    outlineText: String(outlineText || '').trim(),
    structure: structure || null,
    savedAt: new Date().toISOString()
  };
  // v7.14.0: the study checklist (studySteps) is kept when the outline or answers are saved again.
  return new Promise((res, rej) => {
    const t = db.transaction('literaryStructures', 'readwrite');
    const store = t.objectStore('literaryStructures');
    const g = store.get(key);
    g.onsuccess = () => {
      if (g.result && g.result.studySteps) rec.studySteps = g.result.studySteps;
      store.put(rec);
    };
    g.onerror = () => rej(g.error);
    t.oncomplete = () => res(rec);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('Structure save did not finish'));
  });
}

// v7.14.0: the chapter's study checklist ({ listened, units: { "A/A′": { outline, readA, ... } } }),
// stored on the chapter's saved outline so it travels with it in Export study data.
export async function setStudySteps(key, steps) {
  await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction('literaryStructures', 'readwrite');
    const store = t.objectStore('literaryStructures');
    const g = store.get(key);
    let ok = false;
    g.onsuccess = () => {
      if (!g.result) return;
      const rec = Object.assign({}, g.result);
      if (steps) rec.studySteps = steps; else delete rec.studySteps;
      store.put(rec);
      ok = true;
    };
    g.onerror = () => rej(g.error);
    t.oncomplete = () => res(ok);
    t.onerror = () => rej(t.error);
  });
}

// Restore one record exactly as it was saved (used by import).
export async function putLiteraryStructureRecord(rec) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('literaryStructures', 'readwrite').put(rec);
    r.onsuccess = () => res(rec);
    r.onerror = () => rej(r.error);
  });
}

export async function getAllLiteraryStructures() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('literaryStructures').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

export async function getLiteraryStructureUser(key) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('literaryStructures').get(key);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

export async function deleteLiteraryStructure(key) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('literaryStructures', 'readwrite').delete(key);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

// ---------- Key words (v7.8.0): repeated words and phrases marked in a chapter ----------
export async function getKeyWords(key) {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('keyWords').get(key);
    r.onsuccess = () => res((r.result && Array.isArray(r.result.items)) ? r.result.items : []);
    r.onerror = () => rej(r.error);
  });
}

/** Replace the key words of a chapter. Pass [] to clear. */
export async function setKeyWords(key, items) {
  await openDB();
  const clean = (items || []).filter((k) => k && k.id && String(k.text || '').trim());
  return new Promise((res, rej) => {
    const store = tx('keyWords', 'readwrite');
    const r = clean.length ? store.put({ key, items: clean, savedAt: new Date().toISOString() }) : store.delete(key);
    r.onsuccess = () => res(clean);
    r.onerror = () => rej(r.error);
  });
}

export async function getAllKeyWords() {
  await openDB();
  return new Promise((res, rej) => {
    const r = tx('keyWords').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

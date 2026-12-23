// ---------- The whole document (v8.44.0) ----------
// Wrap up built the General Note from the boxes, and had nowhere to paste a finished document. This is
// one full page for it: paste, read, change, save. app.js opens it (openWholeNote) and saves the note.
//  - Nothing is lost without asking: Clear, Paste over and Make it from my boxes warn, and Undo brings it back.
//  - What is typed is kept on this device until it is saved, even if the app closes.
//  - Every saved document that is replaced goes to Earlier versions (addVersion), kept with the note.
// Guarded by checks/whole-note-browser.js.
const DRAFT = 'kjv-wd-draft:';
const MAP_WORDS = '(The chapter map is on the printed page.)';
const MAX_VERSIONS = 10;
const KIND = /^\s*(general note|chapter overviews|uncategorized)\s*$/i;

/** The saved text as shown here: the chapter map is named in words, never as a picture's id. */
export function showMap(text, mapId) {
  return mapId ? String(text || '').split('[picture: ' + mapId + ']').join(MAP_WORDS) : String(text || '');
}
/** The text to save: the words (or an older picture of the map) become this note's own map. */
export function putMap(text, mapId, oldId) {
  let t = String(text || '');
  if (!mapId) return t;
  if (oldId) t = t.split('[picture: ' + oldId + ']').join('[picture: ' + mapId + ']');
  return t.split(MAP_WORDS).join('[picture: ' + mapId + ']');
}

/** A pasted document, ready for the note: { text, sub }. A copied note begins with its title and category;
 *  they have their own places, so they are taken off the top (sub is the title's words after the chapter). */
export function tidyPaste(raw, name) {
  let t = String(raw || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').trim();
  const fence = t.match(/^```[a-z]*\n([\s\S]*?)\n?```$/i);
  if (fence) t = fence[1].trim();
  let sub = null;
  const lines = t.split('\n');
  const first = lines[0].replace(/^#+\s*/, '').trim();
  if (lines.length > 1 && first.length < 120 && first.toLowerCase().startsWith(name.toLowerCase()) && !/^(?:\d|\s*[:.]\s*\d)/.test(first.slice(name.length)) &&
    (/^\s*(?:$|[—–\-:|·])/.test(first.slice(name.length)) || KIND.test(lines.slice(1).find((l) => l.trim()) || ''))) {
    sub = first.slice(name.length).replace(/^\s*[—–\-:|·]\s*/, '').trim();
    lines.shift();
    while (lines.length && !lines[0].trim()) lines.shift();
    if (lines.length && KIND.test(lines[0])) lines.shift();
    t = lines.join('\n').trim();
  }
  return { text: t, sub };
}

const plain = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9′']+/g, ' ').trim();
/** What to look at before saving. boxes: the note as the boxes make it. chapterOf(line) names the chapter a title is about. */
export function lookOver(text, { name, boxes = '', chapterOf = () => '' }) {
  const out = [];
  if (!String(text).trim()) return out;
  const other = String(text).split('\n').filter((l) => l.trim()).slice(0, 1).map((l) => (l.length < 120 ? chapterOf(l) : ''))[0];
  if (other && other !== name) out.push('This looks like ' + other + ', not ' + name + '.');
  const have = ' ' + plain(text) + ' ';
  const missing = (String(boxes).match(/^## .+$/gm) || []).map((h) => h.slice(3).trim())
    .filter((h) => !have.includes(' ' + plain(h.replace(/ — .*$/, '')) + ' '));
  if (missing.length) out.push('Parts of your study that are not in this document: ' + missing.map((h) => h.replace(/ — .*$/, '')).join('; ') + '.');
  return out;
}

/** The note's earlier versions with this one added in front (the same text is not kept twice). */
export function addVersion(note, why) {
  const old = Array.isArray(note && note.docVersions) ? note.docVersions : [];
  const text = String((note && note.text) || '');
  if (!text.trim() || (old[0] && old[0].text === text)) return old;
  return [{ at: note.updatedAt || new Date().toISOString(), why: why || '', text }].concat(old.filter((v) => v.text !== text)).slice(0, MAX_VERSIONS);
}

export function readDraft(key) {
  try { const d = JSON.parse(localStorage.getItem(DRAFT + key) || 'null'); return d && typeof d.text === 'string' ? d : null; } catch (_) { return null; }
}
export function dropDraft(key) { try { localStorage.removeItem(DRAFT + key); } catch (_) {} }

const when = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Open the page. o: { key, name, text, sub, savedAt, versions, esc, say, titleOk(sub), makeFromBoxes(), chapterOf(line),
 *  check(text) -> [{ msg, start, end }], save({ text, sub }) -> bool, back() } */
export function openWholeNote(o) {
  document.querySelectorAll('.wd-overlay').forEach((x) => x.remove());
  const esc = o.esc;
  const ov = document.createElement('div');
  ov.className = 'overlay center wd-overlay';
  const b = (cls, label, title) => '<button type="button" class="' + cls + '" title="' + esc(title) + '">' + label + '</button>';
  ov.innerHTML = '<div class="panel gdc-panel wd-panel"><div class="gdc-head"><h2 class="gdc-title">📄 ' + esc(o.name) + ' —</h2><input type="text" class="wd-sub" maxlength="80" placeholder="title, e.g. God Controls All" aria-label="Title">' +
    '<button type="button" class="win-back wd-back">← Back to Wrap up</button></div>' +
    '<div class="wd-tools">' +
    b('wd-paste', '📋 Paste', 'Put what you copied here, in place of what is on the page') +
    b('wd-copy', 'Copy all', 'Copy the whole document') +
    b('wd-undo', '↩ Undo', 'Undo (Ctrl+Z)') + b('wd-redo', '↪ Redo', 'Redo (Ctrl+Y)') +
    b('wd-find-on', '🔍 Find', 'Find words in the document (Ctrl+F)') +
    b('wd-check', '📖 Check verses', 'Check the verses, quotations and names in the document') +
    b('wd-smaller', 'A−', 'Smaller letters') + b('wd-bigger', 'A+', 'Bigger letters') +
    b('wd-more-on', 'More ▾', 'Versions, a file, from my boxes, clear') +
    '</div>' +
    '<div class="wd-tools wd-more" hidden>' +
    b('wd-vers', '🕘 Versions', 'Documents saved before this one') +
    b('wd-file', '⬇ Save a file', 'Keep a copy as a text file') +
    b('wd-boxes', '↻ Make from my boxes', 'Build the document again from what you wrote in Chapter study') +
    b('wd-clear', '🗑 Clear', 'Empty the page (it asks first)') +
    '</div>' +
    '<div class="wd-find" hidden><input type="search" class="wd-q" placeholder="🔍 Find in the document" aria-label="Find in the document" autocomplete="off">' + b('wd-next', 'Next', 'Next match (Enter)') + '<span class="wd-n" aria-live="polite"></span></div>' +
    '<div class="wd-msg" role="status" hidden></div><div class="wd-list" hidden></div>' +
    '<textarea class="note-input wd-text" data-rc="off" aria-label="The whole document" placeholder="Paste or write the whole document here." autocomplete="off"></textarea>' +
    '<div class="wd-foot"><span class="wd-state"></span><button type="button" class="wd-save">💾 Save document</button></div></div>';
  document.body.appendChild(ov);
  const $ = (s) => ov.querySelector(s);
  const ta = $('.wd-text'), sub = $('.wd-sub'), msg = $('.wd-msg'), list = $('.wd-list'), find = $('.wd-q');
  let saved = o.text, savedSub = o.sub || '', boxes = '', shut = false;
  const dirty = () => ta.value !== saved || sub.value.trim() !== savedSub;

  // Undo keeps whole pages, so it also brings back what Clear or Paste replaced.
  let hist = [o.text], pos = 0, ht = 0;
  const mark = () => { clearTimeout(ht); if (hist[pos] === ta.value) return; hist = hist.slice(0, pos + 1).concat(ta.value).slice(-200); pos = hist.length - 1; };
  const step = (d) => { mark(); if (!(pos + d in hist)) return; pos += d; ta.value = hist[pos]; changed(); };
  const put = (text) => { mark(); ta.value = text; mark(); ta.setSelectionRange(0, 0); ta.scrollTop = 0; changed(); };

  let dt = 0, notice = '', seen = ''; // seen: the message you have read and put away
  const keep = () => {
    clearTimeout(dt);
    if (shut) return;
    if (!dirty()) { dropDraft(o.key); return; }
    try { localStorage.setItem(DRAFT + o.key, JSON.stringify({ text: ta.value, sub: sub.value, ts: Date.now() })); }
    catch (_) { o.say('This device is full: your changes are not being kept. Tap Save document.', 'fail'); }
  };
  const paint = () => {
    const words = (ta.value.match(/\S+/g) || []).length;
    const okT = o.titleOk(sub.value);
    $('.wd-state').textContent = words.toLocaleString() + ' words · ' + (!words ? 'an empty page cannot be saved' : dirty() ? 'not saved yet' : 'saved');
    $('.wd-save').disabled = !words || !okT;
    $('.wd-undo').disabled = pos < 1 && hist[pos] === ta.value;
    $('.wd-redo').disabled = pos >= hist.length - 1 || hist[pos] !== ta.value;
    $('.wd-clear').disabled = $('.wd-copy').disabled = $('.wd-file').disabled = !ta.value;
    const notes = lookOver(ta.value, { name: o.name, boxes, chapterOf: o.chapterOf });
    if (!okT) notes.unshift('Leave verse numbers (like 4:24) out of the title.');
    const sig = notice + notes.join('|');
    msg.hidden = !sig || sig === seen;
    msg.innerHTML = (notice ? '<p>' + esc(notice) + '</p>' : '') + notes.map((x) => '<p class="wd-warn">⚠ ' + esc(x) + '</p>').join('') + '<button type="button" class="wd-msg-x" aria-label="Hide this message">✕ OK</button>';
    msg.querySelector('.wd-msg-x').onclick = () => { seen = sig; msg.hidden = true; };
  };
  function changed() { list.hidden = true; paint(); clearTimeout(dt); dt = setTimeout(keep, 400); }

  const d = readDraft(o.key);
  ta.value = saved; sub.value = o.subNow != null ? o.subNow : savedSub;
  if (d && (d.text !== saved || String(d.sub || '').trim() !== savedSub)) {
    ta.value = d.text; sub.value = d.sub || ''; mark();
    notice = 'Your changes from ' + when(d.ts) + ' are back; they are not saved yet. Undo shows the saved document.';
    if (o.savedAt && Date.parse(o.savedAt) > d.ts) notice += ' The note was saved after them, on ' + when(o.savedAt) + '.';
  }
  paint();
  o.makeFromBoxes().then((t) => { boxes = t || ''; if (ov.isConnected) paint(); }).catch(() => {});

  const usePaste = (raw) => {
    const p = tidyPaste(raw, o.name);
    if (!p.text) { o.say('Nothing to paste: copy the document first.', 'todo'); return; }
    if (p.sub) sub.value = p.sub;
    notice = 'Pasted. Read it over, then Save document. Undo brings back what was here.';
    put(p.text);
  };
  const okToReplace = (what) => !ta.value.trim() || confirm(what + '\n\nWhat is on the page now will be replaced. Undo brings it back while this page is open.');
  $('.wd-paste').onclick = async () => {
    let t = null;
    try { t = await navigator.clipboard.readText(); } catch (_) {}
    if (t == null) { ta.focus(); ta.select(); o.say('Everything is selected: press Ctrl+V to paste over it.', 'todo'); return; }
    if (!t.trim()) { o.say('Nothing to paste: copy the document first.', 'todo'); return; }
    if (okToReplace('Paste the whole document (' + (t.match(/\S+/g) || []).length.toLocaleString() + ' words)?')) usePaste(t);
  };
  // Ctrl+V over the whole page is the same as Paste; anywhere else it only adds what you copied.
  ta.addEventListener('paste', (e) => {
    const t = e.clipboardData && e.clipboardData.getData('text/plain');
    if (!t || (ta.value.trim() && !(ta.selectionStart === 0 && ta.selectionEnd === ta.value.length))) return;
    e.preventDefault(); usePaste(t);
  });
  $('.wd-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(ta.value); o.say('The whole document is copied.', 'ok'); }
    catch (_) { ta.focus(); ta.select(); o.say('Everything is selected: press Ctrl+C to copy it.', 'todo'); }
  };
  $('.wd-file').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([o.name + (sub.value.trim() ? ' — ' + sub.value.trim() : '') + '\nGeneral note\n' + ta.value + '\n'], { type: 'text/plain' }));
    a.download = o.name.toLowerCase().replace(/\s+/g, '-') + '.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('.wd-undo').onclick = () => step(-1);
  $('.wd-redo').onclick = () => step(1);
  $('.wd-clear').onclick = () => {
    if (!confirm('Clear the whole page?\n\nYour saved note and your Chapter study boxes stay as they are. Undo brings the page back while it is open.')) return;
    notice = 'The page is empty. Undo brings it back. Your saved note has not changed.'; put(''); ta.focus();
  };
  $('.wd-boxes').onclick = async () => {
    const t = await o.makeFromBoxes().catch(() => '');
    if (!t) { o.say('Nothing is written in your boxes yet.', 'todo'); return; }
    if (!okToReplace('Make the document again from your Chapter study boxes?')) return;
    notice = 'Made from your boxes. It is not saved yet.'; put(t);
  };
  const showList = (html) => { list.innerHTML = html + '<button type="button" class="wd-list-x">Close list</button>'; list.hidden = false; list.scrollTop = 0; list.querySelector('.wd-list-x').onclick = () => { list.hidden = true; }; };
  $('.wd-vers').onclick = () => {
    const vs = o.versions();
    showList(vs.length ? vs.map((v, i) => '<div class="wd-row"><span><b>' + esc(when(v.at)) + '</b> · ' + (v.text.match(/\S+/g) || []).length.toLocaleString() + ' words' + (v.why ? ' · ' + esc(v.why) : '') + '</span><button type="button" data-i="' + i + '">Bring back</button></div>').join('') : '<p>No earlier versions yet. Each time you save over a document, the one before it is kept here (the last ' + MAX_VERSIONS + ').</p>');
    list.querySelectorAll('[data-i]').forEach((x) => { x.onclick = () => {
      const v = vs[Number(x.dataset.i)];
      if (!okToReplace('Bring back the version from ' + when(v.at) + '?')) return;
      notice = 'The version from ' + when(v.at) + '. It is not saved yet.'; put(v.text);
    }; });
  };
  const show = (a, z) => {
    // The page scrolls to the words: a copy of the text above them gives the height.
    const m = document.createElement('div'), cs = getComputedStyle(ta);
    m.style.cssText = 'position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:border-box;width:' + ta.clientWidth + 'px;font:' + cs.font + ';line-height:' + cs.lineHeight + ';letter-spacing:' + cs.letterSpacing + ';padding:' + cs.padding;
    m.textContent = ta.value.slice(0, a) + '|';
    ov.appendChild(m); const h = m.offsetHeight; m.remove();
    ta.setSelectionRange(a, z); ta.scrollTop = Math.max(0, h - ta.clientHeight / 2);
  };
  $('.wd-check').onclick = async () => {
    showList('<p>Checking…</p>');
    const text = ta.value;
    const found = await o.check(text);
    if (ta.value !== text || !ov.isConnected) return;
    showList(found.length ? found.map((f, i) => '<div class="wd-row"><span>' + esc(f.msg) + '</span>' + (f.start == null ? '' : '<button type="button" data-i="' + i + '">Show</button>') + '</div>').join('') : '<p>✓ Verses, quotations and names: nothing found.</p>');
    list.querySelectorAll('[data-i]').forEach((x) => { x.onclick = () => { const f = found[Number(x.dataset.i)]; ta.focus({ preventScroll: true }); show(f.start, f.end); }; });
  };
  // The size of the letters, kept on this device.
  let size = 1.35;
  try { size = Number(localStorage.getItem('kjv-wd-size')) || size; } catch (_) {}
  const resize = (d) => {
    size = Math.min(2.6, Math.max(1, Math.round((size + d) * 100) / 100));
    ta.style.setProperty('font-size', size + 'rem', 'important');
    $('.wd-smaller').disabled = size <= 1; $('.wd-bigger').disabled = size >= 2.6;
    if (d) { try { localStorage.setItem('kjv-wd-size', String(size)); } catch (_) {} }
  };
  $('.wd-smaller').onclick = () => resize(-0.15);
  $('.wd-bigger').onclick = () => resize(0.15);
  resize(0);
  const more = $('.wd-more');
  $('.wd-more-on').onclick = () => { more.hidden = !more.hidden; $('.wd-more-on').textContent = more.hidden ? 'More ▾' : 'Less ▴'; };
  const findOn = () => { $('.wd-find').hidden = false; find.focus(); find.select(); };
  $('.wd-find-on').onclick = () => { if ($('.wd-find').hidden) findOn(); else { $('.wd-find').hidden = true; ta.focus({ preventScroll: true }); } };
  let at = -1;
  const next = () => {
    const q = find.value.toLowerCase(), t = ta.value.toLowerCase();
    if (!q) { $('.wd-n').textContent = ''; at = -1; return; }
    const all = []; for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) all.push(i);
    if (!all.length) { $('.wd-n').textContent = 'not found'; return; }
    const k = Math.max(0, all.findIndex((i) => i > at)); at = all[k];
    $('.wd-n').textContent = (k + 1) + ' of ' + all.length;
    ta.focus({ preventScroll: true }); show(at, at + q.length);
  };
  find.addEventListener('input', () => { at = -1; $('.wd-n').textContent = ''; });
  find.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
  $('.wd-next').onclick = next;

  ta.addEventListener('input', () => { clearTimeout(ht); ht = setTimeout(() => { mark(); paint(); }, 500); notice = ''; changed(); });
  sub.addEventListener('input', changed);
  const close = () => { keep(); shut = true; window.removeEventListener('pagehide', keep); ov.remove(); };
  window.addEventListener('pagehide', keep);
  const save = async () => {
    const btn = $('.wd-save');
    if (btn.disabled) return;
    const notes = lookOver(ta.value, { name: o.name, boxes, chapterOf: o.chapterOf });
    const n = (x) => (x.match(/\S+/g) || []).length;
    if (n(saved) > 40 && n(ta.value) < n(saved) / 2) notes.push('It is less than half as long as the saved note (' + n(ta.value).toLocaleString() + ' words, was ' + n(saved).toLocaleString() + ').');
    if (notes.length && !confirm('Save this document?\n\n• ' + notes.join('\n• ') + '\n\nThe note as it was is kept under 🕘 Versions.')) return;
    btn.disabled = true; ta.readOnly = true;
    let ok = false;
    try { ok = await o.save({ text: ta.value, sub: sub.value.trim() }); } catch (err) { console.error('Whole document:', err); }
    ta.readOnly = false;
    if (!ok) { paint(); o.say('Could not save. Your document is still on the page; try again.', 'fail'); return; }
    shut = true; clearTimeout(dt); dropDraft(o.key); window.removeEventListener('pagehide', keep); ov.remove(); o.back();
  };
  $('.wd-save').onclick = save;
  $('.wd-back').onclick = () => { const left = dirty(); close(); if (left) o.say('Your document is kept here, but not saved yet.', 'todo'); o.back(); };
  ov.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); e.stopPropagation(); save(); }
    else if (e.target === ta && k === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); }
    else if (e.target === ta && k === 'y') { e.preventDefault(); step(1); }
    else if (k === 'f') { e.preventDefault(); findOn(); }
  });
  ov._wdClose = close;
  return ov;
}

/* Key verse check (v8.43.4).
   Until 8.43.3, closing Chapter study on Literary structure could save the first section's boxes over
   the chapter's four Key verse answers, and switching chapter could drop them. This finds the answers
   that were overwritten or lost, in every chapter, and where the original is still kept: what you typed
   (the app's own copies), your backups, your General notes, and the published studies.
   Nothing is changed until you tap. No app state here: everything comes in through `deps`. */

export const KV_NAMES = ['Key verse', 'Before the key', 'After the key', 'Still unresolved'];

const words = (t) => String(t || '').toLowerCase().replace(/[’‘]/g, "'").match(/[a-z0-9']+/g) || [];
const flat = (t) => words(t).join(' ');

/** The same writing: word for word, one inside the other, or edited a little since. */
export function sameWriting(a, b) {
  const x = flat(a), y = flat(b);
  if (!x || !y) return false;
  const nx = x.split(' ').length, ny = y.split(' ').length;
  if (nx < 3 || ny < 3) return false; // "Ezra 5:5" alone tells nothing
  if (x === y) return true;
  if (Math.min(nx, ny) >= 6 && (x.includes(y) || y.includes(x))) return true;
  if (Math.min(nx, ny) < 8) return false;
  const count = new Map();
  x.split(' ').forEach((w) => count.set(w, (count.get(w) || 0) + 1));
  let both = 0;
  y.split(' ').forEach((w) => { const n = count.get(w) || 0; if (n) { both++; count.set(w, n - 1); } });
  return (2 * both) / (nx + ny) >= 0.85;
}

/** What was saved over the answers came from the first boxes on the page: the first section and its parts. */
export function firstBoxes(structure) {
  const el = structure && Array.isArray(structure.elements) ? structure.elements[0] : null;
  if (!el) return [];
  const out = (el.answers || []).slice();
  Object.entries(structure.partAnswers || {}).forEach(([lab, ans]) => {
    if (String(lab).replace(/\.\d+$/, '') === el.label && Array.isArray(ans)) out.push(...ans);
  });
  return out.map((t) => String(t || '').trim()).filter(Boolean);
}

/** The four answers as a General note or a published study has them ("Before the key — …"). */
export function answersFromNote(text) {
  const out = ['', '', '', ''];
  let at = -1;
  String(text || '').split('\n').forEach((line) => {
    const m = /^\s*(Key verse|Before the key|After the key|Still unresolved) — (.*)$/.exec(line);
    if (m) { at = KV_NAMES.indexOf(m[1]); if (out[at]) at = -1; else out[at] = m[2]; return; }
    if (/^\s*(##|————)/.test(line)) { at = -1; return; }
    if (at >= 0) out[at] += '\n' + line;
  });
  // "… (quoted above)" stands for words the note already had: not the answer itself.
  return out.map((t) => t.trim()).map((t) => (/\(quoted above\)\s*$/.test(t) ? '' : t));
}

/** Copies the app keeps of what you type: { 'ezr.5': [{ i, text, at }] }. */
export function answersFromDrafts(drafts) {
  const out = {};
  Object.entries(drafts || {}).forEach(([k, d]) => {
    const ch = (/^v\d+\|([a-z0-9]+\.\d+)\|/i.exec(k) || [])[1];
    const box = /\|((?:#[^|]*?)?[\w.-]*\bcs-answer\b[\w.-]*)\|(?:[^|]*&)?i=([0-3])(?:&[^|]*)?\|\d+$/.exec(k);
    if (!ch || !box || /cs-struct-answer/.test(box[1]) || !d || !String(d.t || '').trim()) return;
    (out[ch] || (out[ch] = [])).push({ i: Number(box[2]), text: String(d.t).trim(), at: Number(d.at) || 0 });
  });
  return out;
}

const titleKey = (t) => String(t || '').trim().toLowerCase();
const structuresOf = (list) => new Map((list || []).filter((r) => r && r.key && r.structure).map((r) => [r.key, r.structure]));

/**
 * chapters: [{ key, title, answers: [4] }]   now, as saved
 * structures: literary structures now (records with key and structure)
 * drafts, generals: [{ key, text, at }], published: [{ key, text }], backups: [{ name, at, data }]
 * Returns [{ key, title, i, kind: 'over' | 'lost', now, options: [{ text, from }] }]
 */
export function findDamage({ chapters, structures, drafts, generals, published, backups }) {
  const nowS = structuresOf(structures);
  const backs = (backups || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map((b) => ({
    name: b.name, S: structuresOf(b.data && b.data.literaryStructures),
    sums: new Map(((b.data && b.data.summaryNotes) || []).filter((n) => n && n.kind !== 'book').map((n) => [titleKey(n.title), { answers: n.answers || [], at: Date.parse(n.updatedAt || '') || b.at || 0 }])),
    drafts: (() => { try { return answersFromDrafts(JSON.parse(((b.data && b.data.localStore) || {})['kjv-drafts'] || '{}')); } catch (_) { return {}; } })()
  }));
  const typed = answersFromDrafts(drafts);
  const found = [];
  (chapters || []).forEach((c) => {
    const pool = firstBoxes(nowS.get(c.key));
    backs.forEach((b) => pool.push(...firstBoxes(b.S.get(c.key))));
    const isSection = (t) => pool.some((p) => sameWriting(t, p));
    for (let i = 0; i < 4; i++) {
      const now = String((c.answers || [])[i] || '').trim();
      const over = !!now && isSection(now);
      if (now && !over) continue;
      // The newest wording first: what you typed and your backups by date, then the notes made from them.
      const seen = [];
      (typed[c.key] || []).forEach((d) => { if (d.i === i) seen.push({ text: d.text, at: d.at, from: 'what you typed' }); });
      backs.forEach((b) => {
        const s = b.sums.get(titleKey(c.title));
        if (s) seen.push({ text: s.answers[i], at: s.at, from: 'your backup ' + b.name });
        (b.drafts[c.key] || []).forEach((d) => { if (d.i === i) seen.push({ text: d.text, at: d.at, from: 'your backup ' + b.name }); });
      });
      seen.sort((x, y) => y.at - x.at);
      (generals || []).filter((g) => g.key === c.key).sort((x, y) => (y.at || 0) - (x.at || 0)).forEach((g) => seen.push({ text: answersFromNote(g.text)[i], from: 'your General note' }));
      (published || []).filter((g) => g.key === c.key).forEach((g) => seen.push({ text: answersFromNote(g.text)[i], from: 'your published study' }));
      const options = [];
      seen.forEach((o) => {
        const text = String(o.text || '').trim();
        if (text && !isSection(text) && flat(text) !== flat(now) && !options.some((x) => flat(x.text) === flat(text))) options.push({ text, from: o.from });
      });
      // An empty answer is only shown when its words are found: most are empty because nothing was written.
      if (over || options.length) found.push({ key: c.key, title: c.title, i, kind: over ? 'over' : 'lost', now, options });
    }
  });
  return found;
}

/**
 * The screen. deps: { load(backups) → the lists for findDamage, readBackups(ask) → { state, list }, save(item, text), write(item, back),
 *   canFolder, escapeHtml, status(msg, kind), finished(leave) }
 */
export async function openKeyVerseCheck(deps, first) {
  document.querySelectorAll('.kvc-overlay').forEach((o) => o.remove());
  const esc = deps.escapeHtml;
  const ov = document.createElement('div');
  ov.className = 'overlay center kvc-overlay';
  ov.dataset.study = 'no'; // not counted as study time
  ov.innerHTML = '<div class="panel gdc-panel"><div class="gdc-head"><h2 class="gdc-title">🔑 Key verse check</h2>' +
    '<button type="button" class="close gdc-close" aria-label="Close">×</button></div><div class="gdc-body kvc-body"></div></div>';
  document.body.appendChild(ov);
  const body = ov.querySelector('.kvc-body');
  const close = () => ov.remove();
  ov.querySelector('.gdc-close').onclick = close;
  let picked = (first && first.picked) || [], folder = (first && first.folder) || { state: '', list: [] };
  const done = (first && first.done) || []; // [{ item, was, text }] put back on this screen: each can be undone
  let data = first && first.data, list = first && first.list;
  const look = async () => { data = await deps.load(folder.list.concat(picked)); list = findDamage(data); };
  const again = () => openKeyVerseCheck(deps, { picked, folder, done });
  const paint = () => {
    const can = list.filter((x) => x.options.length), cannot = list.filter((x) => !x.options.length);
    const n = data.chapters.length;
    let h = '<p class="kvc-say">' + (list.length
      ? 'I compared the four Key verse answers of ' + n + ' chapter' + (n === 1 ? '' : 's') + ' with your sections. <b>' + list.length + '</b> ' + (list.length === 1 ? 'is' : 'are') + ' overwritten or missing. A fault in the app did this (fixed in 8.43.3), not you. ' + (can.length ? '<b>' + can.length + '</b> can be put back now.' : '')
      : (done.length ? '✓ All put right. ' : '✓ No damage found. ') + 'The Key verse answers of ' + n + ' chapter' + (n === 1 ? '' : 's') + ' were compared with your sections, and none holds section writing.') + '</p>';
    if (can.length > 1) h += '<button type="button" class="kvc-all">✓ Put all ' + can.length + ' back</button>';
    const card = (x, k) => '<div class="kvc-card" data-k="' + k + '"><h3>' + esc(x.title) + ' · ' + KV_NAMES[x.i] + '</h3>' +
      (x.now ? '<p class="kvc-lab">There now (your section’s words; they stay in the section too)</p><p class="kvc-now">' + esc(x.now) + '</p>' : '<p class="kvc-lab">There now: nothing</p>') +
      (x.options.length ? x.options.slice(0, 3).map((o, j) => '<p class="kvc-lab">' + (j ? 'Or, from ' : 'Your answer, from ') + esc(o.from) + '</p><p class="kvc-was">' + esc(o.text) + '</p><button type="button" class="kvc-put" data-j="' + j + '">✓ Put this back</button>').join(' ')
        : '<p class="kvc-lab">Your answer was not found' + (folder.state === 'read' || picked.length ? ' in your notes or these backups.' : ' in your notes. It may be in a backup: look there first (below).') + '</p><button type="button" class="kvc-write">Write it again ›</button>') + '</div>';
    h += list.map(card).join('');
    if (done.length) h += '<h3>Put back</h3>' + done.map((d, k) => '<p class="kvc-done">✓ ' + esc(d.item.title) + ' · ' + KV_NAMES[d.item.i] + ' <button type="button" class="kvc-undo" data-k="' + k + '">Undo</button></p>').join('') +
      '<p class="kvc-lab">If you had already wrapped up ' + esc([...new Set(done.map((d) => d.item.title))].join(', ')) + ', Wrap up again so the General note has these answers.</p>';
    if (cannot.length || folder.state !== 'read') h += '<h3>Look in your backups</h3><p class="kvc-lab">' + (folder.state === 'read' ? folder.list.length + ' backup' + (folder.list.length === 1 ? '' : 's') + ' in your backup folder looked at. ' : '') + 'A backup made before the fault has the answers as you wrote them. Only the Key verse answers are looked at; nothing else is restored.</p>' +
      '<div class="bk-btns">' + (folder.state && folder.state !== 'read' ? '<button type="button" class="kvc-folder">📁 Look in my backup folder</button>' : '') +
      '<label class="kvc-file">Choose backup files…<input type="file" accept=".json,application/json" multiple></label></div>';
    if (list.length) h += '<p class="kvc-lab">There is no hurry, and this does not open by itself. Until you choose “Leave the rest”, the app keeps your older automatic backups, in case they hold these answers.</p>';
    h += '<div class="bk-btns">' + (list.length ? '<button type="button" class="kvc-leave">Leave the rest as they are</button>' : '<button type="button" class="kvc-ok">Close</button>') + '</div><p class="kvc-msg" aria-live="polite"></p>';
    body.innerHTML = h;
    const say = (t) => { body.querySelector('.kvc-msg').textContent = t; };
    const put = async (x, text) => { await deps.save(x, text); done.push({ item: x, was: x.now, text }); };
    const run = (fn) => async (e) => {
      const b = e.currentTarget; if (b.tagName === 'BUTTON') b.disabled = true;
      try { await fn(b); } catch (err) { console.error('Key verse check:', err); say('That did not work: ' + (err.message || err) + '. Nothing was changed.'); if (b.tagName === 'BUTTON') b.disabled = false; }
    };
    const refresh = async () => { const top = body.scrollTop; await look(); paint(); body.scrollTop = top; if (!list.length) deps.finished(); };
    const all = body.querySelector('.kvc-all');
    if (all) all.onclick = run(async () => { for (const x of can) await put(x, x.options[0].text); await refresh(); });
    body.querySelectorAll('.kvc-card').forEach((c) => {
      const x = list[Number(c.dataset.k)];
      c.querySelectorAll('.kvc-put').forEach((b) => { b.onclick = run(async () => { await put(x, x.options[Number(b.dataset.j)].text); await refresh(); }); });
      const w = c.querySelector('.kvc-write');
      if (w) w.onclick = run(async () => { close(); await deps.write(x, again); });
    });
    body.querySelectorAll('.kvc-undo').forEach((b) => { b.onclick = run(async () => { const d = done[Number(b.dataset.k)]; await deps.save(d.item, d.was); done.splice(Number(b.dataset.k), 1); await refresh(); }); });
    const fo = body.querySelector('.kvc-folder');
    if (fo) fo.onclick = run(async () => { folder = await deps.readBackups(true); await refresh(); if (folder.state !== 'read') say('The browser did not allow the folder. Tap again and choose Allow, or choose the files.'); });
    const fi = body.querySelector('.kvc-file input');
    if (fi) fi.onchange = run(async () => {
      let bad = 0, n2 = 0;
      for (const f of [...fi.files]) { try { const d = JSON.parse(await f.text()); if (!Array.isArray(d.summaryNotes)) throw new Error('not a backup'); picked.push({ name: f.name, at: Date.parse(d.exportedAt || '') || f.lastModified || 0, data: d }); n2++; } catch (_) { bad++; } }
      await refresh();
      say(n2 + ' backup' + (n2 === 1 ? '' : 's') + ' looked at.' + (bad ? ' ' + bad + ' file' + (bad === 1 ? ' is' : 's are') + ' not a backup of this app.' : ''));
    });
    const lv = body.querySelector('.kvc-leave');
    if (lv) lv.onclick = () => { deps.finished(true); close(); deps.status('Left as they are. The check is in Backups if you want it again.', 'info'); };
    const ok = body.querySelector('.kvc-ok');
    if (ok) ok.onclick = close;
  };
  if (!list) { body.innerHTML = '<p class="rc-busy">Checking every chapter’s Key verse answers…</p>'; if (!folder.state) folder = await deps.readBackups(false); await look(); }
  if (!ov.isConnected) return;
  paint();
  if (!list.length) deps.finished();
}

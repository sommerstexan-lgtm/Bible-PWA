// The 💬 Read for meaning window (v8.56.0): copy everything, paste Claude's answer, then accept or refuse each correction, with the verse that
// shows it. Nothing goes into a box without a tap on that correction. The answer is kept on the device until all of it is decided, so
// leaving, or a phone that closes the app meanwhile, loses nothing. read-chapter.js reads the answer.
import { readPrompt, parseAnswer, placeOf, putAt, spansOf } from './read-chapter.js';
import { marked } from './corr-why.js';

const KEY = (key) => 'kjv-read|' + key, mem = new Map();
export function readLoad(key) { try { const x = JSON.parse(localStorage.getItem(KEY(key)) || 'null'); if (x) return x; } catch (_) {} return mem.get(key) || null; }
function readSave(key, r) { mem.set(key, r); try { if (r) localStorage.setItem(KEY(key), JSON.stringify(r)); else localStorage.removeItem(KEY(key)); } catch (_) {} }
/** How many corrections are still to be decided (0: none, or all decided). */
export function readLeft(key) { const r = readLoad(key); return r && r.fixes ? r.fixes.filter((f, k) => !r.st[k]).length : 0; }

/** d: { key, name, verses, boxes() → [{ where, text, it, about }], set(b, text), here(), check(text, it) → [messages], versesOf(text) → [{ ref, text }],
 *       print(b), unread(boxes), markRead(prints), moveRead(where, was, now): check-mark.js, copy(text), note(change) → true | false, openBox(b), esc, say, back, backLabel } */
export function openReadChapter(d) {
  document.querySelectorAll('.rm-overlay').forEach((o) => o.remove());
  const { esc, key, name } = d;
  const ov = document.createElement('div');
  ov.className = 'overlay center rm-overlay';
  ov.innerHTML = '<div class="panel gdc-panel rm-panel"><div class="gdc-head"><h2 class="gdc-title">💬 Read for meaning</h2>' +
    (d.back ? '<button type="button" class="win-back rm-back">' + esc(d.backLabel || '← Back') + '</button>' : '') +
    '<button type="button" class="close gdc-close" aria-label="Close">×</button></div><div class="gdc-body rm-body"></div></div>';
  document.body.appendChild(ov);
  const $ = (q) => ov.querySelector(q), body = $('.rm-body');
  let r = readLoad(key), busy = false;
  const looked = new Map(); // what the app found in a corrected box, and the verses named: looked up once
  const keep = () => readSave(key, r);

  // The General Note follows the boxes once, on the way out.
  const settleNote = async () => {
    if (!r || !r.note || !r.note.length || !d.here()) return;
    const list = r.note; r.note = []; keep();
    let missed = 0;
    const done = await d.note((t) => list.reduce((x, [find, now]) => { const at = spansOf(x, find, name); if (at.length !== 1) { missed++; return x; } return putAt(x, at[0], now); }, String(t || ''))).catch((err) => { console.error(err); return null; });
    if (done === null) { r.note = list; keep(); d.say('Your boxes are corrected, but the General Note could not be saved. Wrap up again to update it.', 'fail'); } else if (missed) d.say(missed + ' of the changes are in your boxes, but their words were not found in your whole document. Change them there by hand.', 'todo');
    else d.say(done ? 'Your boxes and your General Note are corrected.' : 'Your boxes are corrected.', 'ok');
  };
  const leave = async (then) => { if (busy) return; busy = true; ov.remove(); await settleNote(); if (then) then(); };
  $('.gdc-close').onclick = () => leave();
  if (d.back) $('.rm-back').onclick = () => leave(d.back);

  const start = async (said) => {
    const boxes = await d.boxes();
    if (!ov.isConnected) return;
    const sent = r && r.at, un = d.unread(boxes), some = un.length > 0 && un.length < boxes.length;
    const them = un.length + ' box' + (un.length === 1 ? '' : 'es');
    body.innerHTML = '<p class="rm-lead">The app’s own checks compare words. They cannot tell whether what you wrote is what the chapter says. Claude can read it for that: every box of ' + esc(name) + ', your word notes too, in one copy and one paste.</p>' +
      (!un.length && boxes.length ? '<p class="rm-ok">✓ All of it was read, and nothing has changed since. You can still have it read again.</p>' : some ? '<p class="rm-ok">✓ ' + (boxes.length - un.length) + ' boxes were read and have not changed. <b>' + them + '</b> ' + (un.length === 1 ? 'was' : 'were') + ' written or changed since.</p>' : '') +
      '<ol class="rm-steps"><li><b>Copy everything.</b> ' + boxes.length + ' written box' + (boxes.length === 1 ? '' : 'es') + ' and the chapter are copied, and Claude opens. Paste, and send.' +
        '<p class="rm-btns">' + (some ? '<button type="button" class="rm-some' + (sent ? '' : ' rm-main') + '">💬 Copy only ' + (un.length === 1 ? 'that box' : 'those ' + un.length) + '</button>' : '') + '<button type="button" class="rm-copy' + (sent || some ? '' : ' rm-main') + '">💬 ' + (some ? 'Copy everything' : sent ? 'Copy it again' : 'Copy and open Claude') + '</button></p></li>' +
      '<li><b>Copy Claude’s whole answer</b>, come back here, and paste it into this box.' +
        '<textarea class="rm-in" rows="6" data-nospell data-nodraft data-rc="off" aria-label="Claude’s answer" placeholder="Paste Claude’s answer here"></textarea>' +
        '<p class="rm-said" role="alert">' + esc(said || '') + '</p><p><button type="button" class="rm-read' + (sent ? ' rm-main' : '') + '">Show the corrections</button></p></li>' +
      '<li><b>Decide each one.</b> You see your words, the correction, the reason and the verse. Nothing is changed until you tap.</li></ol>' +
      '<p class="rm-note">Claude can be wrong, and it can miss things. The verse decides, and so do you.</p>';
    const send = async (part) => {
      const has = await d.boxes(), now = part ? d.unread(has) : has;
      if (!now.length) { d.say('Nothing is written for ' + name + ' yet.', 'todo'); return; }
      r = { at: Date.now(), boxes: now.map((b) => b.where), prints: now.map(d.print) }; keep();
      await d.copy(readPrompt({ name, verses: d.verses, boxes: now, some: part }));
      start();
    };
    $('.rm-copy').onclick = () => send(false);
    if ($('.rm-some')) $('.rm-some').onclick = () => send(true);
    const inp = $('.rm-in'), say = (t) => { $('.rm-said').textContent = t; };
    const read = async () => {
      if (!inp.value.trim()) { say('Paste Claude’s answer first.'); inp.focus(); return; }
      const a = parseAnswer(inp.value);
      if (a.question) { say('That is the question you sent, not the answer. In Claude, copy its reply, and paste that.'); return; }
      const flat = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (a.name && flat(a.name) !== flat(name)) { say('That answer is about ' + a.name + ', and this is ' + name + '.'); return; }
      if (!a.fixes.length && a.said !== 0) { say('No corrections could be read in that. Copy the whole answer, from READ to CORRECTIONS. If Claude answered in another form, ask it to use the form you sent.'); return; }
      // Read: only when the whole answer came, for the words that were sent. A box changed meanwhile is to be read again.
      const whole = a.said != null && !a.broken, had = r && r.prints;
      if (whole && had) d.markRead(had);
      if (!a.fixes.length) { r = null; keep(); body.innerHTML = '<p class="rm-lead">✓ Claude found nothing to correct in ' + esc(name) + '.</p><p class="rm-note">That it was read is no promise that nothing is wrong.</p>' + (had ? '' : '<p class="rm-no">⚠ This device did not send the question, so the app cannot tell which words were read. Copy and read it from here for the mark.</p>'); return; }
      const names = (r && r.boxes) || (await d.boxes()).map((b) => b.where);
      const short = a.said == null ? 'The end of the answer is missing, so some corrections may be too: copy the whole of it.' : a.fixes.length < a.said ? 'Claude gave ' + a.said + ' corrections, and ' + a.fixes.length + ' could be read.' : '';
      const unmarked = whole ? '' : ' So the chapter is not marked as read for meaning.';
      r = { at: (r && r.at) || Date.now(), boxes: names, fixes: a.fixes.map((f) => Object.assign(f, { where: names[f.box - 1] || '' })), st: {}, note: [], short: (short || (whole ? '' : 'A part of the answer could not be read.')) + unmarked }; keep();
      await list(true);
    };
    $('.rm-read').onclick = read;
    inp.addEventListener('paste', () => setTimeout(() => { if (parseAnswer(inp.value).fixes.length) read(); }, 0));
  };

  const list = async (top) => {
    const boxes = await d.boxes();
    if (!ov.isConnected) return;
    const y = top ? 0 : body.scrollTop, n = r.fixes.length, left = r.fixes.filter((f, k) => !r.st[k]).length, put = r.fixes.filter((f, k) => (r.st[k] || {}).s === 'in').length;
    const at = r.fixes.map((f) => placeOf(boxes, f, name));
    const card = (f, k) => {
      const s = r.st[k], where = '<b class="rm-where">' + (k + 1) + ' · ' + esc((at[k].b && at[k].b.where) || (s && s.where) || f.where || 'Your writing') + '</b>';
      if (s) return '<li class="rm-card rm-is-' + s.s + '" data-k="' + k + '">' + where + ' <span class="rm-is">' + (s.s === 'in' ? '✓ Put in' : '✕ Left as you wrote it') + '</span><button type="button" class="rm-undo">↶ Undo</button><p class="rm-was">' + esc(s.s === 'in' ? f.text || '(taken out)' : f.find) + '</p></li>';
      const [was, now] = marked(f.find, f.text, esc), p = at[k];
      const no = p.why === 'none' ? 'These words are not in your writing now: another correction may have changed them, or you did.' : p.why === 'many' ? 'These words stand there more than once, so the app cannot tell which to change.' : '';
      return '<li class="rm-card" data-k="' + k + '">' + where +
        '<p class="cw-was"><b>You wrote</b> ' + was + '</p><p class="cw-now"><b>Corrected</b> ' + (f.text ? now : '(taken out)') + '</p>' + (f.why ? '<p class="cw-why"><b>Why</b> ' + esc(f.why) + '</p>' : '') +
        '<div class="rm-verses"></div><div class="rm-app"></div>' + (no ? '<p class="rm-no">⚠ ' + no + '</p>' : '') +
        '<p class="rm-btns">' + (no ? '' : '<button type="button" class="rm-yes">✓ Put it in</button>') + '<button type="button" class="rm-leave">✕ Leave mine</button>' + (p.b ? '<button type="button" class="rm-open">Open its box</button>' : '') + '</p></li>';
    };
    body.innerHTML = '<p class="rm-lead">' + (left ? '<b>' + left + ' of ' + n + '</b> to decide for ' + esc(name) + '. Read the verse before you tap: Claude can be wrong.' : '✓ All ' + n + ' decided for ' + esc(name) + ': ' + put + ' put in, ' + (n - put) + ' left as you wrote.') + '</p>' +
      (r.short ? '<p class="rm-no">⚠ ' + esc(r.short) + '</p>' : '') + '<ol class="rm-list corr-why">' + r.fixes.map(card).join('') + '</ol>' +
      '<p class="rm-btns rm-end"><button type="button" class="rm-done' + (left ? '' : ' rm-main') + '">' + (left ? 'Finish later' : 'Done') + '</button><button type="button" class="rm-new">Read it again from the start</button></p>';
    body.scrollTop = y;
    $('.rm-done').onclick = () => leave(d.back);
    let sure = false;
    $('.rm-new').onclick = async (e) => {
      if (busy) return;
      if (left && !sure) { sure = true; e.target.textContent = 'Drop the ' + left + ' not decided? Tap again'; return; }
      busy = true; await settleNote(); busy = false; r = null; keep(); await start(); body.scrollTop = 0;
    };
    const act = (fn) => async (e) => { if (busy) return; if (!d.here()) { d.say('Chapter study is on another chapter now. Go back to ' + name + ' first.', 'todo'); return; } busy = true; const k = Number(e.target.closest('.rm-card').dataset.k); try { await fn(k); } catch (err) { console.error(err); d.say('That could not be saved. Nothing was changed.', 'fail'); } busy = false; if (ov.isConnected) await list(); };
    const on = (q, fn) => ov.querySelectorAll(q).forEach((b) => { b.onclick = fn; });
    on('.rm-yes', act(async (k) => {
      const f = r.fixes[k], p = placeOf(await d.boxes(), f, name);
      if (!p.span) return;
      const raw = p.b.text.slice(p.span[0], p.span[1]), now = putAt(p.b.text, p.span, p.text);
      if (!(await d.set(p.b, now))) throw new Error('not saved: ' + p.b.where);
      d.moveRead(p.b.where, p.b.text, now);
      r.st[k] = { s: 'in', where: p.b.where, raw, put: p.text, was: p.b.text, now }; r.note.push([raw, p.text]); keep();
    }));
    on('.rm-leave', act(async (k) => { r.st[k] = { s: 'left', where: r.fixes[k].where }; keep(); }));
    on('.rm-undo', act(async (k) => {
      const s = r.st[k];
      if (s.s === 'in') {
        const b = (await d.boxes()).find((x) => x.where === s.where), sp = b ? spansOf(b.text, s.put, name) : [];
        const back = !b ? null : b.text === s.now ? s.was : sp.length === 1 ? putAt(b.text, sp[0], s.raw) : null;
        if (back == null) { d.say('That box has changed since, so it was left as it is. Open the box to change it.', 'todo'); return; }
        if (!(await d.set(b, back))) throw new Error('not saved: ' + s.where);
        d.moveRead(s.where, b.text, back);
        r.note.push([s.put, s.raw]);
      }
      delete r.st[k]; keep();
    }));
    on('.rm-open', (e) => { const p = at[Number(e.target.closest('.rm-card').dataset.k)]; leave(() => d.openBox(p.b, p.span)); });
    // The verses from the app's own Bible, never Claude's copy; and what the app's checks say of the box as it would be.
    for (const [k, f] of r.fixes.entries()) {
      if (r.st[k]) continue;
      const li = ov.querySelector('.rm-card[data-k="' + k + '"]'), p = at[k], id = k + '|' + (p.b ? p.b.text : '');
      if (!looked.has(id)) {
        const vs = await d.versesOf(f.verses || f.why).catch(() => []);
        let app = [];
        if (p.span) { const had = new Set(await d.check(p.b.text, p.b.it).catch(() => [])); app = (await d.check(putAt(p.b.text, p.span, p.text), p.b.it).catch(() => [])).filter((m) => !had.has(m)); }
        looked.set(id, { vs, app });
      }
      if (!li || !li.isConnected) return;
      const { vs, app } = looked.get(id);
      li.querySelector('.rm-verses').innerHTML = vs.length ? vs.map((v) => '<p class="rm-v" data-vkey="' + esc(v.key) + '"><b>' + esc(v.ref) + '</b> ' + esc(v.text) + '</p>').join('') : f.verses ? '<p class="rm-no">⚠ ' + esc(f.verses) + ' is not a verse in the KJV.</p>' : '';
      li.querySelector('.rm-app').innerHTML = app.map((m) => '<p class="rm-no">⚠ The app checked this correction: ' + esc(m) + '</p>').join('');
    }
  };
  return r && r.fixes ? list(true) : start();
}

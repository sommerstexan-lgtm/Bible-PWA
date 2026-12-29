// Check: corrections sent for a chapter (v8.46.0, corrections.js).
//  1. Offered in Chapter study, every one found in the writing. 2. One tap: all in their boxes, nothing else
//     changed, the General Note up to date. 3. Not offered again. 4. A whole document is corrected in place; Undo.
//  5. Sent while the app is open: offered on coming back to it, with no restart.
//
// Needs Playwright with Chromium. Run:  node checks/corrections-browser.js   (exit code 1 when wrong)
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const bad = [];
const check = (cond, wrong) => { if (!cond) bad.push(wrong); };
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) {
  console.log('skipped: Playwright is not installed (npm i playwright && npx playwright install chromium)');
  process.exit(process.env.CI ? 1 : 0);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const U = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); localStorage.setItem('kjv-cs-face', 'full'); } catch (_) {} }); // its own check: keyverse-browser.js
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('ezr'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ezra-4-structure.json'), 'utf8'));
    await p.evaluate(async (F) => {
      const st = await import('/storage.js');
      for (const k of ['ezr.6']) { await st.saveLiteraryStructure(k, F.outlineText, F.structure); await st.setKeyWords(k, F.wordStudy.map((w) => Object.assign({}, w, { ck: k }))); }
      await st.saveLastPosition({ bookId: 'ezr', chapter: 6 });
    }, F);

    const start = async () => { await p.goto(U); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 6 }); });
      await start();
      if (await p.evaluate(() => /Ezra 6$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    // The words each correction looks for, spread over the boxes and a word's note, as its owner wrote them.
    const L = JSON.parse(fs.readFileSync(path.join(root, 'studies', 'fixes', 'ezra-6.json'), 'utf8'));
    const inBox = L.fixes.filter((f) => !f.note);
    await p.evaluate(async (finds) => { const st = await import('/storage.js');
      const r = await st.getLiteraryStructureUser('ezr.6'); const s = r.structure; const W = 'Here are some words of my own. ';
      s.elements.forEach((e, i) => { e.answers = [finds.filter((f, k) => k % s.elements.length === i && k < 12).map((f) => W + f).join('\n'), '', '', '', '']; });
      await st.saveLiteraryStructure('ezr.6', r.outlineText, s);
      const kw = (await st.getKeyWords('ezr.6')).slice(0, 1); kw[0].why = W + finds.slice(12).join('\n'); kw[0].whyBy = {}; await st.setKeyWords('ezr.6', kw); }, inBox.map((f) => f.find));
    const saved = () => p.evaluate(async () => { const st = await import('/storage.js'); const s = (await st.getLiteraryStructureUser('ezr.6')).structure;
      return { boxes: s.elements.map((e) => e.answers[0]).concat((await st.getKeyWords('ezr.6')).map((k) => k.why || Object.values(k.whyBy || {}).join('\n'))).join('\n¦\n'), notes: (await st.getAllGeneralNotes()).filter((n) => /Ezra 6/.test(n.title)).map((n) => n.text) }; });
    const bar = () => p.evaluate(() => { const b = document.querySelector('#cs-steps .corr'); return b ? b.innerText : ''; });
    await start(); await tap('chapter-study');
    check(await until(() => !!document.querySelector('.corr-go'), 20000), '1: the corrections are not offered');
    const before = await saved();
    check(new RegExp('^📝 ' + inBox.length + ' corrections').test(await bar()), '1: not every correction was found in the writing: ' + await bar() + ', of ' + inBox.length);
    // A General Note already wrapped up, made from the boxes
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveGeneralNote({ title: 'Ezra 6 — God Controls All', category: 'Chapter overviews', text: 'My own line stays.\n\n———— Study notes from Chapter study, wrapped up Dec 23, 2026 ————\n\nold text' }); });
    if (process.env.SHOTS) for (const [n, w] of [['phone', 390], ['pc', 1366]]) { await p.setViewportSize({ width: w, height: 768 }); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTS + '/corr-' + n + '.png' }); }
    // the same words in any of the ways they stand in a box, and never twice
    {
      const c = await import('file://' + path.join(root, 'corrections.js'));
      const ways = { 'as sent': (t) => t, 'no references': (t) => t.replace(/ ?\(Ezra 6:\d+\)(?=[.,]|$)/g, ''), 'v. 3': (t) => t.replace(/Ezra 6:(\d+)/g, 'v. $1'), 'vv. 1-5': (t) => t.replace(/Ezra 6:([\d, –]+)/g, (m, x) => (/[,–]/.test(x) ? 'vv. ' : 'v. ') + x.replace('–', '-')) };
      for (const [n, f] of Object.entries(ways)) inBox.forEach((x) => { const r = c.correct('Before. ' + f(x.find) + ' After.', [x], 'Ezra 6'); check(r.used.length === 1 && r.now.startsWith('Before. ') && r.now.endsWith(' After.'), '1: not found, ' + n + ': ' + x.find.slice(0, 60)); check(!c.correct(r.now, [x], 'Ezra 6').used.length, '1: put in twice, ' + n + ': ' + x.find.slice(0, 60)); });
    }
    // 2: one tap. Watched all the while: the still screen covers everything, its bar only goes forward, and you end where you were.
    const spot = await p.evaluate(() => { const o = document.getElementById('chapter-study-overlay') || document.getElementById('cs-body').parentElement; const e = [...o.querySelectorAll('*'), o].filter((x) => x.scrollHeight > x.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(x).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; if (!e) return 0; e.scrollTop = 150; window._spot = e; return e.scrollTop; });
    await p.evaluate(() => { const w = (window._w = { pc: [], bare: 0, said: [] });
      const look = () => { const c = document.querySelector('.busy-cover'); if (c) { w.on = true; w.pc.push(+c.querySelector('.busy-bar').getAttribute('aria-valuenow')); w.said.push(c.querySelector('.busy-s').textContent);
        for (const [x, y] of [[20, 20], [innerWidth / 2, 60], [innerWidth - 20, innerHeight / 2], [innerWidth / 2, innerHeight - 15]]) if (!c.contains(document.elementFromPoint(x, y))) { w.bare++; const h = document.elementFromPoint(x, y); w.who = h ? h.tagName + '#' + h.id + '.' + h.className + ' < ' + (h.parentElement || {}).id + '.' + (h.parentElement || {}).className : 'none'; w.whoAt = x + ',' + y; } }
        else if (w.on) w.gone = true; if (w.on && w.gone && c) w.twice = true; w.t = requestAnimationFrame(look); }; look(); });
    await p.evaluate(() => document.querySelector('.corr-go').click());
    if (process.env.SHOTS) { await until(() => +(document.querySelector('.busy-bar') || { getAttribute: () => 0 }).getAttribute('aria-valuenow') > 30, 20000); await p.screenshot({ path: process.env.SHOTS + '/corr-bar.png' }); }
    check(await until(() => !!document.querySelector('.corr-done'), 60000), '2: it did not finish: ' + await bar());
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/corr-done.png' });
    await until(() => !document.querySelector('.busy-cover'), 10000);
    const w = await p.evaluate(() => { cancelAnimationFrame(window._w.t); return Object.assign({ at: window._spot && window._spot.isConnected ? window._spot.scrollTop : -1 }, window._w); });
    check(new Set(w.pc).size >= 4 && w.pc.every((x, i) => !i || x >= w.pc[i - 1]) && !w.twice, '2: the progress bar does not go steadily forward: ' + [...new Set(w.pc)]);
    check(!w.bare, '2: the page shows through the still screen (' + w.bare + ' times, ' + w.who + ' at ' + w.whoAt + ')');
    check(spot > 0 && Math.abs(w.at - spot) < 3, '2: not back where you were on the page: ' + spot + ' then ' + w.at);
    const now = await saved();
    check(/All \d+ corrections are in/.test(await bar()) && /General Note is up to date/.test(await bar()), '2: it says: ' + await bar());
    inBox.forEach((f) => check(now.boxes.includes(f.text), '2: not in a box: ' + f.text.slice(0, 80)));
    check((now.boxes.match(/Here are some words of my own\./g) || []).length === (before.boxes.match(/Here are some words of my own\./g) || []).length, '2: other words in the boxes were changed');
    check(now.notes.length === 1 && /My own line stays\./.test(now.notes[0]) && !/old text/.test(now.notes[0]) && /he called on "the God that hath caused his name to dwell there"/.test(now.notes[0]), '2: the General Note is not up to date');
    // 3: offered no more, also after a restart
    await start(); await tap('chapter-study'); await until(() => !!document.getElementById('cs-check-btn'), 10000); await p.waitForTimeout(2500);
    const b3 = await bar(); check(!/corrections? for/.test(b3) && !(await p.evaluate(() => document.querySelector('.corr-go'))) && (!b3 || (inBox.some((f) => f.why) && /What was corrected in Ezra 6, and why/.test(b3))), '3: offered again when all are in: ' + b3); // the reasons stay to be read
    // 4: Undo, and your own whole document as the note
    await p.evaluate(async ([b, find]) => { const st = await import('/storage.js'); const r = await st.getLiteraryStructureUser('ezr.6'); const s = r.structure; b.split('\n¦\n').slice(0, s.elements.length).forEach((t, i) => { s.elements[i].answers[0] = t; }); await st.saveLiteraryStructure('ezr.6', r.outlineText, s);
      const n = (await st.getAllGeneralNotes()).find((x) => /Ezra 6/.test(x.title)); await st.saveGeneralNote(Object.assign({}, n, { wholeDoc: '2026-12-23T00:00:00.000Z', text: 'My whole document.\n' + find + '\nThe end of it.' })); }, [before.boxes, inBox[0].find]);
    await start(); await tap('chapter-study'); check(await until(() => !!document.querySelector('.corr-go'), 20000), '4: not offered');
    const was = await saved();
    await p.evaluate(() => document.querySelector('.corr-go').click()); check(await until(() => !!document.querySelector('.corr-undo'), 60000), '4: it did not finish');
    let x = await saved(); check(x.notes[0].includes(inBox[0].text) && /My whole document\.[\s\S]*The end of it\./.test(x.notes[0]), '4: the whole document is not corrected in place: ' + x.notes[0].slice(0, 300));
    await p.evaluate(() => document.querySelector('.corr-undo').click()); check(await until(() => !!document.querySelector('.corr-go'), 60000), '4: Undo did not finish');
    x = await saved(); check(x.boxes === was.boxes && x.notes[0].includes(inBox[0].find), '4: Undo did not put it all back');
    // 5: sent while the app is open (v8.51.3): it shows when you come back to the app, with no restart, also when a list grows; no connection takes nothing away
    let sent = 0;
    const open5 = Math.min(12, inBox.length); // those in the boxes; the word's note kept its corrections from 2
    const idx = JSON.parse(fs.readFileSync(path.join(root, 'studies', 'fixes', 'index.json'), 'utf8'));
    await p.route('**/studies/fixes/*.json', (r) => {
      if (sent === 3) return r.abort();
      if (/index\.json/.test(r.request().url())) { const j = Object.assign({}, idx); if (!sent) delete j['ezr.6']; return r.fulfill({ json: j }); }
      return r.fulfill({ json: Object.assign({}, L, { fixes: sent === 1 ? inBox.slice(0, 3) : L.fixes }) });
    });
    const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(2500); };
    await start(); await tap('chapter-study'); await until(() => !!document.getElementById('cs-check-btn'), 10000); await p.waitForTimeout(2500);
    check(!(await bar()), '5: offered before anything was sent: ' + await bar());
    sent = 1; await back(); check(/^📝 3 corrections/.test(await bar()), '5: sent while the app was open, and not offered on coming back to it: ' + await bar());
    sent = 2; await back(); check(new RegExp('^📝 ' + open5 + ' corrections').test(await bar()), '5: more were sent, and only the first are offered: ' + await bar());
    sent = 3; await back(); check(new RegExp('^📝 ' + open5 + ' corrections').test(await bar()), '5: with no connection the offer went away: ' + await bar());
    // 6: the reason for each (v8.54.1): shown before they are put in, and still there after a restart with nothing left to put in
    await p.unroute('**/studies/fixes/*.json');
    const whys = inBox.map((f, k) => Object.assign({}, f, { why: 'Reason ' + k + ' (Ezra 6:3).' }));
    await p.route('**/studies/fixes/ezra-6.json', (r) => r.fulfill({ json: Object.assign({}, L, { fixes: whys }) }));
    const see = async (when) => { check(await until(() => !!document.querySelector('.corr-see'), 20000), '6: no reasons to see ' + when); await p.evaluate(() => { const b = document.querySelector('.corr-see'); if (b) b.click(); }); await p.waitForTimeout(500);
      const g = await p.evaluate(() => { const o = document.querySelector('.corr-panel'), r = { n: o ? o.querySelectorAll('li').length : 0, t: o ? o.innerText : '' }; if (o) o.querySelector('.close').click(); return r; });
      check(g.n === whys.length && /Reason 0 \(Ezra 6:3\)/.test(g.t) && /You wrote/.test(g.t), '6: ' + when + ' the reasons are ' + g.n + ' of ' + whys.length); };
    await start(); await tap('chapter-study'); await see('before'); check(/^📝/.test(await bar()), '6: seeing them took the offer away: ' + await bar());
    await p.evaluate(() => document.querySelector('.corr-go').click()); check(await until(() => !!document.querySelector('.corr-done'), 60000), '6: it did not finish'); await until(() => !document.querySelector('.busy-cover'), 10000); await see('just after');
    await start(); await tap('chapter-study'); await see('after a restart'); check(!/📝/.test(await bar()), '6: offered again: ' + await bar());
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Corrections:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: corrections are offered in their chapter, one tap puts them all in and updates the General Note, and Undo puts it all back');
})().catch((e) => { console.error(e); process.exit(1); });

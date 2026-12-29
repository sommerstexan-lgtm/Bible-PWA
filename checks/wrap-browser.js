// Check: Wrap up (v8.60.0) and a file put in while Chapter study is open.
//  1. Chapter study kept its old copy and saved it over three lines the owner had just put in: he lost them. A file that fills single boxes
//     (`patch`) keeps all else he wrote, and the window names what it left. 2. Wrap up shows its progress and opens Save and finish by itself.
//  3. Once a word is studied, no more are asked for.
//
// Needs Playwright with Chromium. Run:  node checks/wrap-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 600 }, serviceWorkers: 'block' });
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
      for (const k of ['ezr.3', 'ezr.4', 'ezr.5']) { await st.saveLiteraryStructure(k, F.outlineText, F.structure); await st.setKeyWords(k, F.wordStudy.map((w) => Object.assign({}, w, { ck: k }))); }
      await st.saveLastPosition({ bookId: 'ezr', chapter: 4 });
    }, F);

    const start = async () => { await p.goto(U); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const restart = async () => { await p.waitForTimeout(300); await p.reload(); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    const back = () => p.evaluate(() => { const b = document.getElementById('sb-back-top'); return b.getClientRects().length ? b.textContent : ''; });
    const windows = () => p.evaluate(() => [...document.querySelectorAll('body > .overlay')].filter((o) => o.getClientRects().length).length);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });
      await start();
      if (await p.evaluate(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
    const said = []; p.on('dialog', (d) => { said.push(d.message()); d.accept().catch(() => {}); });
    const rec = () => p.evaluate(async () => (await import('/storage.js')).getLiteraryStructureUser('ezr.4'));
    await p.evaluate(async () => { const st = await import('/storage.js'); const r = await st.getLiteraryStructureUser('ezr.4'); const e = r.structure.elements[0]; e.answers = e.answers || []; e.answers[0] = 'My own main point: the work "ceased" (Ezra 4:24).'; await st.saveLiteraryStructure('ezr.4', r.outlineText, r.structure); });
    await start();
    const study = async () => { await tap('chapter-study'); await until(() => !!document.querySelector('.gdc-bar-wrap'), 20000); await p.waitForTimeout(800); };
    // 1. The owner's loss: Chapter study open, a file put in, then the teaching point written. Every line put in must still be there.
    await study();
    await p.evaluate(() => [...document.querySelectorAll('.overlay button')].find((b) => /^\s*Teaching point/.test(b.textContent)).click()); await until(() => !!document.querySelector('.tf-learn')); // the chapter is now held in memory
    await p.locator('.tf-learn').first().fill('My own teaching point.'); await p.waitForTimeout(2500);
    const s0 = (await rec()).structure, G = s0.groups.map((g) => (g.labels || []).join(' / ')), E = s0.elements.map((e) => e.label);
    const file = { format: 'kjv-study-backup', version: 6, literaryStructures: [{ key: 'ezr.4', patch: [
      ...G.map((label) => ({ in: 'groups', label, i: 3, text: 'Line for ' + label + '.', was: s0.groups.map((g) => (g.answers || [])[3]).filter(Boolean) })),
      { in: 'elements', label: E[0], i: 0, text: 'Not to go in.', was: ['something he never wrote'] } ] }] };
    const f = path.join(require('os').tmpdir(), 'wrap-check-restore.json'); fs.writeFileSync(f, JSON.stringify(file));
    const imp = async () => {
      await p.evaluate(() => document.querySelector('.sb-tool[data-sb="export"]').click()); await until(() => !!document.querySelector('.bk-restore')); await p.waitForTimeout(500);
      await p.evaluate(() => { window._was = 1; document.querySelector('.bk-restore').click(); }); await p.setInputFiles('#data-file-input', f);
      check(await until(() => !window._was && !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 40000), '1: the app does not open again after a file is put in'); await p.waitForTimeout(600);
    };
    await imp();
    check(/Import complete/.test(said[0] || '') && /Ezra 4\b/.test(said[0]) && /newer/.test(said[0]), '1: it does not say what was left as it is: ' + said[0]);
    await study(); await p.evaluate(() => [...document.querySelectorAll('.overlay button')].find((b) => /^\s*Teaching point/.test(b.textContent)).click()); await until(() => !!document.querySelector('.tf-learn') || !!document.querySelector('.tp-sec'));
    await p.waitForTimeout(800); const tb = p.locator('.tf-learn'); if (await tb.count()) { await tb.first().click(); await p.keyboard.press('Control+End'); await p.keyboard.type(' And more.'); } await p.waitForTimeout(2500);
    let s1 = (await rec()).structure;
    check(s1.groups.every((g, i) => (g.answers || [])[3] === 'Line for ' + G[i] + '.'), '1: lines put in are lost again: ' + JSON.stringify(s1.groups.map((g) => (g.answers || [])[3])));
    check(/^My own teaching point\./.test((s1.teaching || {}).text || ''), '1: the teaching point he wrote is lost: ' + JSON.stringify(s1.teaching));
    check(s1.elements[0].answers[0] === s0.elements[0].answers[0] && s1.elements[0].answers[0] !== 'Not to go in.', '1: a box with other words in it was written over');
    // 2. Wrap up says what it is doing, then that it can be saved; the button works without scrolling
    await start(); await study();
    await p.evaluate(() => { window._say = []; new MutationObserver(() => { const w = document.querySelector('.wrap-status'); if (w) window._say.push(w.textContent + '|' + ((w.querySelector('progress') || {}).value || '') + '|' + document.querySelector('.wrap-go').disabled); }).observe(document.body, { childList: true, subtree: true }); document.querySelector('.gdc-bar-wrap').click(); });
    check(await until(() => { const b = document.querySelector('.wrap-go'); return !!b && !b.disabled && /Save and finish/.test(b.textContent); }, 60000), '2: Save and finish never opens');
    const say = await p.evaluate(() => window._say), at = say.filter((x) => /Checking your writing: \d+ of \d+/.test(x));
    check(at.length >= 3 && at.every((x) => /\|true$/.test(x)) && Number(at[at.length - 1].split('|')[1]) > Number(at[0].split('|')[1]), '2: it does not show how far the check is: ' + JSON.stringify(say.slice(0, 5)));
    const w = await p.evaluate(() => { const r = document.querySelector('.wrap-go').getBoundingClientRect(), st = document.querySelector('.wrap-status'), b = document.querySelector('.wrap-body'); return { seen: r.bottom <= innerHeight && r.top >= 0, st: st.textContent, bar: !!st.querySelector('progress'), top: b.scrollTop, note: !!document.querySelector('.wrap-note-prev'), title: document.querySelector('.wrap-title').compareDocumentPosition(document.querySelector('.wrap-note-prev')) & 4, any: !!document.querySelector('.wrap-anyway'), txt: b.textContent }; });
    check(w.seen && !w.top && w.note && w.title && !w.any && !w.bar && /Ready to save|You can still save/.test(w.st), '2: it does not say whether it can be saved: ' + JSON.stringify(Object.assign({}, w, { txt: '' })));
    check(!/point is not written/.test(w.txt), '2: it still asks for the optional point'); await shot('wrap');
    // 3. Words studied: no more are asked for, and with every box written it says Finished
    await p.locator('.wrap-foot .wrap-cancel').click();
    await p.evaluate(async () => { const st = await import('/storage.js'); const r = await st.getLiteraryStructureUser('ezr.4'); r.structure.elements.forEach((e) => { e.answers = e.answers || []; if (!e.answers[0]) e.answers[0] = 'They wrote to the king, and the work "ceased" (Ezra 4:24).'; }); await st.saveLiteraryStructure('ezr.4', r.outlineText, r.structure);
      const kw = (await st.getKeyWords('ezr.4')).slice(0, 1).map((k) => Object.assign({}, k, { scope: { type: 'chapter' }, tag: 'echo', rank: 'key', why: 'It ties the chapter together "ceased" (Ezra 4:24).', whyBy: {} })); await st.setKeyWords('ezr.4', kw); });
    await start(); await study(); await p.evaluate(() => document.querySelector('.gdc-bar-wrap').click()); await until(() => { const b = document.querySelector('.wrap-go'); return !!b && !b.disabled; }, 60000);
    const left = await p.evaluate(() => { const b = document.querySelector('.wrap-ck-go[data-go="stw"]'); if (b) b.click(); return !!b; }); await p.waitForTimeout(1500);
    const list = left ? await p.evaluate(() => document.querySelector('.overlay:last-of-type').innerText) : '';
    check(!/none kept yet/.test(list), '3: it asks for more key words though a word is studied');
    // 4 (v8.68.0): a word kept with nothing written is never a thing to do; done says so in one line; saved, it says finished, what he learned, and leads to the steps of the next chapter
    await p.evaluate(async () => { const st = await import('/storage.js'); const r = await st.getLiteraryStructureUser('ezr.4'); (r.structure.groups || []).forEach((g) => { g.answers = g.answers || []; while (g.answers.length < 4) g.answers.push(''); g.answers[3] = 'Both speak of the work "ceased" (Ezra 4:24).'; }); r.structure.teaching = { text: 'God keeps his word when men stop his work.\n\nWhat scripture says: The work "ceased" (Ezra 4:24).' }; await st.saveLiteraryStructure('ezr.4', r.outlineText, r.structure);
      await st.setKeyWords('ezr.4', (await st.getKeyWords('ezr.4')).slice(0, 1).map((k) => Object.assign({}, k, { rank: 'key', why: '', whyBy: {} }))); });
    const opened = async () => { await until(() => { const b = document.querySelector('.wrap-go'); return !!b && !b.disabled; }, 60000); };
    await start(); await study(); await p.evaluate(() => document.querySelector('.gdc-bar-wrap').click()); await opened(); await shot('wrap-ready');
    const r4 = await p.evaluate(() => { const o = document.querySelector('.wrap-overlay'); return { stw: !!o.querySelector('[data-go="stw"]'), t: o.innerText, steps: o.querySelectorAll('.sp-row [data-sp]').length, fold: !o.querySelector('.wrap-read').open }; });
    check(!r4.stw && /Everything is written/.test(r4.t) && /God keeps his word/.test(r4.t) && r4.steps > 7 && r4.fold, '4: everything written, and Wrap up does not say so simply: ' + r4.t.slice(0, 500));
    await p.evaluate(() => document.querySelector('.wrap-title').focus()); await p.keyboard.type('The work ceased'); await p.click('.wrap-go'); check(await until(() => !!document.querySelector('.wrap-done'), 30000), '4: it does not finish'); await shot('wrap-done');
    const d4 = await p.evaluate(async () => { const o = document.querySelector('.wrap-overlay'), st = await import('/storage.js'); return { t: o.innerText, b: [...o.querySelectorAll('.wrap-foot button')].filter((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight && r.width; }).map((x) => x.textContent), n: (await st.getAllGeneralNotes()).filter((n) => /^Ezra 4/.test(n.title)).map((n) => n.title + '|' + /God keeps his word/.test(n.text)) }; });
    check(/Ezra 4 is finished\./.test(d4.t) && /God keeps his word/.test(d4.t) && /Saved to General Notes/.test(d4.t) && /Read it as one page/.test(d4.b[0]) && d4.b.some((x) => /Print/.test(x)) && d4.b.some((x) => /Start Ezra 5/.test(x)), '4: the last screen: ' + JSON.stringify(d4));
    check(d4.n.length === 1 && /The work ceased\|true/.test(d4.n[0]), '4: the note saved: ' + d4.n.join());
    await p.click('.wrap-next'); check(await until(() => /Ezra 5, step by step/.test((document.querySelector('.sp-panel') || {}).innerText || ''), 10000), '4: Start Ezra 5 does not lead to its steps'); await shot('wrap-next');
    check(!errs.length, 'page errors: ' + errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Wrap up and restore:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Wrap up says how far it is and when it can be saved; a file put in with Chapter study open stays in, and his own words with it');
})().catch((e) => { console.error(e); process.exit(1); });

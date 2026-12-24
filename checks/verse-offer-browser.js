// v8.49.3: a quotation whose words stand in two verses of the chapter is offered its verse in the box you write in.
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); } catch (_) {} }); // its own check: keyverse-browser.js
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
      for (const k of ['ezr.4']) { await st.saveLiteraryStructure(k, F.outlineText, F.structure); await st.setKeyWords(k, F.wordStudy.map((w) => Object.assign({}, w, { ck: k }))); }
      await st.saveLastPosition({ bookId: 'ezr', chapter: 4 });
    }, F);

    const start = async () => { await p.goto(U); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const restart = async () => { await p.waitForTimeout(300); await p.reload(); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    const back = () => p.evaluate(() => { const b = document.getElementById('sb-back-top'); return b.getClientRects().length ? b.textContent : ''; });
    const windows = () => p.evaluate(() => [...document.querySelectorAll('body > .overlay')].filter((o) => o.getClientRects().length).length);
    await p.evaluate(async (F) => { const st = await import('/storage.js');
      const el = (label, range) => ({ label, range, note: 'made up', answers: ['', '', '', '', ''] });
      const S = [['A', '1-10'], ['B', '11-14'], ['X', '15-24'], ['B′', '25-26'], ['A′', '27-28']];
      await st.saveLiteraryStructure('ezr.7', S.map(([a, b]) => a + ' ' + b + ' made up').join('\n'), Object.assign({}, F.structure, { groups: [], elements: S.map(([a, b]) => el(a, b)) }));
      await st.setKeyWords('ezr.7', [Object.assign({}, F.wordStudy[0], { id: 'w1', ck: 'ezr.7', text: 'ezra', stem: 'ezra', scope: { type: 'pair', labels: ['B', 'B′'] }, whyBy: {}, why: '' })]);
      await st.saveLastPosition({ bookId: 'ezr', chapter: 7 }); }, F);
    for (let i = 0; i < 4; i++) { await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 7 }); }); await start(); if (await p.evaluate(() => /Ezra 7$/.test(document.getElementById('header-title').textContent.trim()))) break; }
    const boxes = async (n) => {
      const put = async (f, t) => { const b = p.locator('textarea.ws-ed-why[data-f="' + f + '"]:visible').first(); await b.click(); await b.fill(t); await until(() => /to look at|⚠/.test((document.querySelector('.wc-float') || {}).textContent || ''), 6000); };
      const look = async () => { await p.evaluate(() => document.querySelector('.wc-float').click()); await p.waitForTimeout(500); return p.evaluate(() => [...document.querySelectorAll('.wc-pop button[data-gc="fix"]')].map((b) => b.textContent + (b.dataset.or ? '' : ' ' + ((b.closest('li').querySelector('.gn-check-to') || {}).textContent || '').replace(/^.*\(/, '(')))); };
      const val = (f) => p.locator('textarea.ws-ed-why[data-f="' + f + '"]:visible').first().inputValue();
      await put('B', '"Ezra the priest, the scribe" '); let got = await look();
      check(got.length === 1 && got[0] === 'Fix (Ezra 7:11)', n + ', B: offered ' + JSON.stringify(got) + ', not Ezra 7:11');
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/offer-' + n + '.png' });
      await p.locator('.wc-pop button[data-gc="fix"]').first().click(); check((await val('B')).trim() === '"Ezra the priest, the scribe" (Ezra 7:11)', n + ', B: the box holds ' + await val('B'));
      await put('', '"Ezra the priest, the scribe" '); got = await look();
      check(got.join() === 'Ezra 7:11' || got.join().startsWith('Fix (Ezra 7:11)') || got.join() === 'Ezra 7:11,Ezra 7:21', n + ', both: offered ' + JSON.stringify(got));
    };
    await tap('word-study'); await until(() => !!document.querySelector('.wsg-word .wsg-head')); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('.wsg-word .wsg-head').click()); await until(() => !!document.querySelector('textarea.ws-ed-why'));
    await boxes('words');
    // a box about the whole chapter: each verse has its button, and the one tapped goes in
    await p.evaluate(() => { document.querySelectorAll('textarea.ws-ed-why').forEach((t) => { delete t.dataset.vs; }); });
    const last = p.locator('textarea.ws-ed-why[data-f=""]:visible').first(); await last.click(); await last.fill(''); await last.fill('"Ezra the priest, the scribe" '); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelector('.wc-float').click()); await p.waitForTimeout(500);
    const two = p.locator('.wc-pop button[data-or]'); check((await two.allTextContents()).join() === 'Ezra 7:11,Ezra 7:21', 'two verses: offered ' + await two.allTextContents());
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/offer-two.png' });
    if (await two.count() === 2) { await two.nth(1).click(); check((await last.inputValue()).trim() === '"Ezra the priest, the scribe" (Ezra 7:21)', 'two verses: the box holds ' + await last.inputValue()); }
    // v8.49.6: typed by hand, the thing to look at stays on the button until the quotation has its verse
    await last.click(); await last.fill(''); const said = [];
    for (const part of ['We will not collect "we certify you, that touching" ', 'any money from "priests and Levites, singers, porters" ', '(Ezra 7:24). ', 'So it is.']) { await p.keyboard.type(part); await p.waitForTimeout(2300); said.push(await p.evaluate(() => document.querySelector('.wc-float').textContent)); }
    check(said.map((x) => (x.match(/\d+/) || ['0'])[0]).join() === '1,2,1,1', 'typed by hand, the button said: ' + said.join(' / '));
    await last.fill('It is "the great river, the river Euphrates, all the land of the Hittites" '); await p.waitForTimeout(2500); await p.evaluate(() => document.querySelector('.wc-float').click()); await p.waitForTimeout(500);
    check(/Joshua 1:4/.test(await p.evaluate(() => document.querySelector('.wc-pop').innerText)), 'a quotation from Joshua is not given its verse: ' + await p.evaluate(() => document.querySelector('.wc-pop').innerText));
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('The verse of a quotation:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: words that stand in two verses get the verse of their own section, or a button for each');
})().catch((e) => { console.error(e); process.exit(1); });

// Check: every warning under a box can be answered "It is right" (v8.43.11).
// In Word study: a quotation that is wrong is warned about, with the button; tapped, it goes, stays gone while
// you type and after a restart, and the note keeps its words; another mistake is still warned about; a right
// quotation, with the book's name shortened, never is; Check your writing can bring the warnings back.
//
// Needs Playwright with Chromium. Run:  node checks/warning-browser.js   (exit code 1 when wrong)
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
    const open = async () => {
      await tap('word-study'); await until(() => !!document.querySelector('.wsg-word .wsg-head')); await p.waitForTimeout(500);
      await p.evaluate(() => { if (!document.querySelector('.wsg-ed-body')) [...document.querySelectorAll('.wsg-word')].pop().querySelector('.wsg-head').click(); });
      await until(() => !!document.querySelector('.wsg-ed-body textarea.ws-ed-why'));
      return p.locator('.wsg-ed-body textarea.ws-ed-why').last();
    };
    const warn = () => p.evaluate(() => [...document.querySelectorAll('.wsg-overlay .rc-issue p:first-child')].filter((x) => x.getClientRects().length).map((x) => x.textContent));
    const WRONG = 'It is called “the temple of the Lord” (1 Sam. 1:8).';
    let box = await open(); await box.click();
    await box.fill('It is called “the temple of the Lord” (1 Sam. 1:9).'); await p.waitForTimeout(2500);
    check(!(await warn()).length, 'a right quotation is warned about: ' + (await warn()).join(' | '));
    await box.fill(WRONG);
    check(await until(() => !!document.querySelector('.wsg-overlay .rc-issue .rc-right')), 'a wrong quotation has no warning with “It is right”: ' + (await warn()).join(' | '));
    if (process.env.SHOTS) { await p.locator('.wsg-overlay .rc-right').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOTS + '/right.png' }); }
    await p.locator('.wsg-overlay .rc-right').first().click(); await p.waitForTimeout(1500);
    check(!(await warn()).length, 'still warned after “It is right”: ' + (await warn()).join(' | '));
    check((await box.inputValue()) === WRONG, '“It is right” changed the note: ' + await box.inputValue());
    await box.press('End'); await p.keyboard.type(' More.'); await p.waitForTimeout(1500);
    check(!(await warn()).length, 'warned again on typing: ' + (await warn()).join(' | '));
    await restart(); box = await open(); await box.click(); await p.waitForTimeout(1800);
    check(!(await warn()).length, 'warned again after a restart: ' + (await warn()).join(' | '));
    await box.fill(WRONG + ' See Gen. 1:99.'); await p.waitForTimeout(1800);
    const w = await warn(); check(w.length === 1 && /Genesis 1:99/.test(w[0]), 'another mistake is not warned about alone: ' + w.join(' | '));
    await tap('check-writing'); check(await until(() => !!document.querySelector('.rc-right-undo'), 20000), 'Check your writing cannot bring them back');
    await p.evaluate(() => document.querySelector('.rc-right-undo').click());
    check(await until(() => /1 Samuel 1:8/.test((document.querySelector('.rc-overlay') || {}).textContent || ''), 20000), 'the warning did not come back');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Warnings under a box:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: a right quotation is not warned about; “It is right” ends any other warning for good, keeps the note, and can be undone');
})().catch((e) => { console.error(e); process.exit(1); });

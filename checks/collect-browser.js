// Check: a verse you find is collected in one tap and goes into the note you were writing (v8.43.12).
//  1. Every kind of box you write notes in is known to the gold tab (NOTE_BOXES in app.js).
//  4. With nothing collected the gold tab never shows, in any writing box (v8.49.7).
//  2. + Collect is on every verse without opening Tools. 3. Writing in Word study, the study set aside, a verse
//     collected in the reader, back to the note: the gold tab can be tapped and puts it at the cursor.
//
// Needs Playwright with Chromium. Run:  node checks/collect-browser.js   (exit code 1 when wrong)
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const bad = [];
const check = (cond, wrong) => { if (!cond) bad.push(wrong); };
// 1
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const NOTES = ((app.match(/const NOTE_BOXES = '([^']+)'/) || [])[1] || '').split(', ').map((x) => x.slice(1));
const OTHER = /id="(struct-input|book-input|struct-edit-input|link-refs|lk-meaning|lk-note|se-meaning|se-note|theme-q|theme-paste|fv-in)"|gn-ref-editbox/; // outlines, lists of references, word lists
[...app.matchAll(/<textarea[^>]*/g)].map((m) => m[0]).filter((t) => !OTHER.test(t)).forEach((t) => {
  const cls = ((t.match(/class="([^"]+)"/) || [])[1] || '').split(/\s+/);
  check(cls.some((c) => NOTES.includes(c)), 'a writing box the gold tab does not know (add it to NOTE_BOXES, or to OTHER here): ' + t.slice(0, 90));
});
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
    const open = async () => {
      await tap('word-study'); await until(() => !!document.querySelector('.wsg-word .wsg-head')); await p.waitForTimeout(500);
      await p.evaluate(() => { if (!document.querySelector('.wsg-ed-body')) [...document.querySelectorAll('.wsg-word')].pop().querySelector('.wsg-head').click(); });
      await until(() => !!document.querySelector('.wsg-ed-body textarea.ws-ed-why'));
      return p.locator('.wsg-ed-body textarea.ws-ed-why').last();
    };
    // 4: nothing collected, no gold tab: in the reader, and with the cursor in every kind of writing box
    const TAB = () => { const c = document.getElementById('collect-chip'); return !!(c && c.getClientRects().length); };
    const noTab = async (where) => { await p.waitForTimeout(1700); check(!(await p.evaluate(TAB)), '4: the gold tab shows with nothing collected: ' + where); };
    await noTab('in the reader');
    for (const cls of NOTES) {
      await p.evaluate((cls) => { const t = document.createElement('textarea'); t.className = cls; t.id = 'chk-box'; t.style.cssText = 'position:fixed;top:80px;left:80px;width:300px;height:90px;z-index:99999'; document.body.appendChild(t); t.focus(); t.value = 'words'; t.dispatchEvent(new Event('input', { bubbles: true })); }, cls);
      check(!(await p.evaluate(TAB)), '4: the gold tab shows with nothing collected: writing in .' + cls);
      await p.evaluate(() => document.getElementById('chk-box').remove());
    }
    await tap('chapter-study'); await until(() => !!document.querySelector('#cs-tp-btn')); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#cs-tp-btn').click()); await until(() => !!document.querySelector('.tf-full'), 10000); await p.evaluate(() => document.querySelector('.tf-full').click());
    check(await until(() => !!document.querySelector('.tp-text, .tp-point')), '4: Teaching point did not open');
    const tp = p.locator('.tp-text, .tp-point').first(); await tp.click(); await tp.type('A point');
    await noTab('writing in Teaching point');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/tp.png' });
    await start();
    // 2
    const v = await p.evaluate(() => { const rows = [...document.querySelectorAll('.verse-status-row')]; return { n: rows.length, ok: rows.filter((r) => { const b = r.querySelector('.collect-btn'); return b && b.getClientRects().length; }).length }; });
    check(v.n > 5 && v.ok === v.n, '2: + Collect is in sight on ' + v.ok + ' of ' + v.n + ' verses');
    // 3
    const box = await open(); await box.click(); await box.fill('Before. After.');
    await box.evaluate((t) => { t.setSelectionRange(7, 7); t.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true })); });
    await p.evaluate(() => document.getElementById('tb-sb').click()); await p.waitForTimeout(800);
    const c = p.locator('.verse-status-row .collect-btn').nth(1);
    await c.scrollIntoViewIfNeeded(); await c.click(); await p.waitForTimeout(400);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/collect.png' });
    check(/1 verse/.test(await p.locator('#collect-chip').textContent()) && await p.locator('#collect-chip').isVisible(), '3: no gold tab after collecting');
    await tap('word-study'); await p.waitForTimeout(1500);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/collect-note.png' });
    await p.locator('#collect-chip').click({ timeout: 5000 }).catch(() => check(false, '3: the gold tab cannot be tapped over Word study'));
    const ins = p.locator('#collect-insert');
    check(await until(() => !!document.querySelector('#collect-insert')), '3: no Insert for a Word study note');
    if (await ins.count()) await ins.click();
    await p.waitForTimeout(800);
    const got = await box.inputValue();
    check(/^Before\.\s+[\s\S]*Ezra 4:2[\s\S]*adversaries|^Before\.\s+[\s\S]*Ezra 4:2[\s\S]*After\.$/.test(got), '3: the verse is not at the cursor: ' + got);
    // 4: the list emptied, the tab goes; one collected, it is back
    await p.evaluate(() => document.getElementById('collect-chip').click());
    await until(() => !!document.querySelector('.collect-del'));
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/panel.png' });
    await p.locator('.collect-del').first().click(); await p.waitForTimeout(400);
    await p.locator('.collect-panel .search-close').click();
    await box.click(); await noTab('after the last verse was removed');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Collecting a verse:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: + Collect is on every verse, and the gold tab puts the verse at the cursor in a Word study note; every writing box is known to it; with nothing collected it never shows');
})().catch((e) => { console.error(e); process.exit(1); });

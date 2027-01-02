// Check: after a look-up, Back leads to the verse's note he was writing (v8.89.0).
//  The owner wrote on Nehemiah 8:16, searched the Bible, tapped Back and was in his note on 8:2. And the note stood over the verse he had looked up.
//  1. Notes on 8:2, then 8:16, each left for Leviticus 23 by Search with the note open, closed by its ×, or by a tap outside. 2. A look-up in the same chapter.
//  3. A restart on the way. 4. The note opened from All verses, and from Sections: that window is under it again.
//
// Needs Playwright with Chromium. Run:  node checks/back-note-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); } catch (_) {} }); // its own check: keyverse-browser.js
    const p = await ctx.newPage(); p.setDefaultTimeout(10000);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); if (process.env.LOG) p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('neh'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ezra-4-structure.json'), 'utf8'));
    await p.evaluate(async (F) => { const st = await import('/storage.js'); await st.saveLiteraryStructure('neh.8', F.outlineText, F.structure); await st.setNote('neh.8.1', 'one'); await st.setNote('neh.8.2', 'two'); }, F);
    await p.setViewportSize({ width: 1366, height: 599 });
    const up = async () => { await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(600); };
    const title = () => p.evaluate(() => document.getElementById('header-title').textContent.trim());
    for (let i = 0; i < 4; i++) { await p.evaluate(async () => (await import('/storage.js')).saveLastPosition({ bookId: 'neh', chapter: 8 })); await p.goto(U); await up(); if (/Nehemiah 8$/.test(await title())) break; }
    await p.evaluate(() => localStorage.setItem('kjv-study-run', JSON.stringify({ key: 'neh:8', start: Date.now() }))); // the clock on it, as his was
    const write = async (v, words) => { // in his note on v, by the buttons of the window
      if (!await p.locator('.vn-panel').count()) { await p.evaluate(() => document.querySelector('#sb-steps [data-step="verses"]').click()); await p.waitForSelector('.vn-panel, .av-panel'); await p.waitForTimeout(600); if (await p.locator('.av-panel').count()) { await p.click('.av-panel .av-one'); await p.waitForSelector('.vn-panel'); } }
      for (let i = 0; i < 20; i++) { const t = await p.textContent('.vn-panel h2'), n = Number(/:(\d+)/.exec(t)[1]); if (n === v) break; await p.click('.vn-panel .vn-go >> nth=' + (n < v ? -1 : 0)); await p.waitForFunction((t) => { const h = document.querySelector('.vn-panel h2'); return h && h.textContent !== t; }, t); await p.waitForTimeout(150); }
      await p.click('#note-text'); await p.keyboard.press('Control+End'); await p.keyboard.type(words); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
    };
    const search = async (q, book, key) => { await p.evaluate(() => document.getElementById('btn-search').click()); await p.waitForSelector('#search-input'); await p.waitForTimeout(400); await p.fill('#search-input', ''); await p.fill('#search-input', q); await p.waitForTimeout(600); await p.click('.search-book-row[data-book-id="' + book + '"]'); await p.click('.search-result[data-key="' + key + '"]'); await p.waitForTimeout(900); };
    const label = () => p.evaluate(() => { const b = document.getElementById('sb-back-top'); return b.hidden ? '' : b.textContent; });
    const clear = (k) => p.evaluate((k) => { const e = document.getElementById('v-' + k), r = e && e.getBoundingClientRect(); return !!r && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20))); }, k);
    const now = () => p.evaluate(() => { const a = document.activeElement; return { note: [...document.querySelectorAll('.vn-panel h2')].map((h) => h.textContent.trim()).join('|'), box: a.id, text: a.value || '', fromEnd: (a.value || '').length - a.selectionStart }; });
    const back = async (n, v, words) => {
      check((await label()) === '← Back · Your note · Nehemiah 8:' + v, n + ': Back says “' + await label() + '”'); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/bn-' + n.replace(/\W+/g, '-') + '.png' });
      await p.click('#sb-back-top'); await p.waitForSelector('.vn-panel', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(900); const s = await now();
      check(s.note === 'Nehemiah 8:' + v && s.box === 'note-text', n + ': Back opened ' + JSON.stringify(s)); check(s.text.endsWith(words) && s.fromEnd === 2, n + ': the words or the cursor are not as he left them: ' + JSON.stringify(s));
      check(/Nehemiah 8$/.test(await title()), n + ': the reader is in ' + await title()); check((await label()) === '', n + ': Back stays after its step: ' + await label());
    };
    let i = 0;
    for (const how of ['open', 'closed', 'outside']) for (const v of [2, 16]) {
      const n = '1 ' + how + ' ' + v, w = ' words' + (++i); await write(v, w);
      if (how === 'closed') await p.click('.vn-panel .close'); if (how === 'outside') await p.mouse.click(20, 585);
      await search('first day seventh month', 'lev', 'lev.23.24'); check(await clear('lev-23-24'), n + ': the verse looked up is covered'); await back(n, v, w);
    }
    await write(16, ' same'); await search('Ezra the priest brought', 'neh', 'neh.8.2'); check(await clear('neh-8-2'), '2: the verse looked up is covered'); await back('2 same chapter', 16, ' same');
    await write(16, ' again'); await search('first day seventh month', 'lev', 'lev.23.24'); await p.reload(); await up(); check(!await p.locator('.vn-panel').count(), '3: a note opened by itself'); await back('3 restarted', 16, ' again');
    await p.click('.vn-panel .vn-all'); await p.waitForSelector('.av-panel'); await p.waitForTimeout(600); await p.click('.av-row[data-stop="2"] .av-text'); await p.click('.av-panel .av-one'); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400);
    await write(2, ' all'); await search('first day seventh month', 'lev', 'lev.23.24'); check(await clear('lev-23-24'), '4 All verses: the verse looked up is covered'); await back('4 All verses', 2, ' all'); await p.click('.vn-panel .close'); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelectorAll('.av-panel .close').forEach((x) => x.click())); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#sb-steps [data-step="sections"]').click()); await p.waitForSelector('.ss-panel .ss-point, .ss-panel [data-half]'); await p.waitForTimeout(600); await p.click('.ss-panel .ss-left .ss-point[data-key="neh.8.1"] .ss-edit'); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400);
    await write(1, ' sect'); await search('first day seventh month', 'lev', 'lev.23.24'); check(await clear('lev-23-24'), '4 Sections: the verse looked up is covered'); await back('4 Sections', 1, ' sect');
    await p.click('.vn-panel .close'); await p.waitForTimeout(1200); check(await p.locator('.ss-panel .ss-left').isVisible(), '4: Sections is not under the note again'); check(/ sect/.test(await p.textContent('.ss-panel .ss-left')), '4: Sections shows the note as it was before');
    errs.forEach((e) => bad.push('error on the page: ' + e));
  } catch (e) { bad.push('the check stopped: ' + e.message); } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('back to a note: ' + bad.length + ' wrong'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: after a look-up Back opens the very note he was writing, at the cursor, and the verse looked up was in sight');
})();

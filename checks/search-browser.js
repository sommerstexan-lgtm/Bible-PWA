// Check: Search gives its window to what was found (v8.88.0).
//  The owner, with the narrator bar open: "this screen's viewing at the bottom is too small please make it much larger".
//
// Needs Playwright with Chromium. Run:  node checks/search-browser.js   (exit code 1 when wrong)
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
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); if (process.env.LOG) p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('neh'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const S = process.env.SHOTS;
    // 1 Enoch on the device, so its line is in the window too (it was on his)
    await p.evaluate(async () => { const st = await import('/storage.js'), b = await (await fetch('/enoch-charles-1917.json')).json(); await st.putBook(b.books[0]); await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 })); });
    await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(800);
    for (const [name, w, h, narr, least] of [['his screen, narrator', 1366, 599, 64, 380], ['his screen', 1366, 599, 0, 440], ['a phone', 390, 800, 0, 560], ['a phone, narrator', 390, 800, 120, 440]]) {
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate((n) => { document.body.classList.toggle('narr-on', !!n); document.documentElement.style.setProperty('--narr-h', n + 'px'); document.getElementById('btn-search').click(); }, narr);
      await p.waitForSelector('#search-input'); await p.waitForTimeout(400);
      await p.fill('#search-input', ''); await p.fill('#search-input', 'first day of the seventh month.');
      await p.waitForSelector('.search-book-row[data-book-id="lev"]', { timeout: 20000 }); await p.click('.search-book-row[data-book-id="lev"]'); await p.waitForSelector('#search-results .search-result'); await p.waitForTimeout(300);
      const g = await p.evaluate(() => {
        const r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { t: q.top, b: q.bottom, l: q.left, r: q.right, h: q.height }; };
        return { body: r('#search-results'), panel: r('.find-panel'), parts: ['.search-title', '#search-input', '.search-close', '.search-explain', '.search-other-toggle'].map((s) => [s, r('.find-panel ' + s)]), wide: document.querySelector('#search-results').scrollWidth > document.querySelector('#search-results').clientWidth };
      });
      if (process.env.LOG) console.log(name, JSON.stringify(g)); if (S) await p.screenshot({ path: S + '/search-' + name.replace(/\W+/g, '-') + '.png' });
      check(g.body.h >= least, name + ': the verses have only ' + Math.round(g.body.h) + ' px');
      check((w < 900 && narr) || await p.evaluate(() => { const b = document.querySelector('#search-results').getBoundingClientRect(), v = document.querySelector('#search-results .search-result').getBoundingClientRect(); return v.bottom <= b.bottom + 1; }), name + ': not even the first verse is whole');
      check(g.panel.t >= 0 && g.panel.b <= h - narr + 1 && g.body.b <= g.panel.b + 1, name + ': the window runs off the screen or under the narrator');
      check(!g.wide, name + ': it is wider than its window');
      g.parts.forEach(([s, a], i) => { if (a && !a.h && /explain|other/.test(s)) return; if (!a || !a.h) { bad.push(name + ': ' + s + ' is missing'); return; }
        check(a.b <= g.body.t + 1 && a.l >= g.panel.l && a.r <= g.panel.r, name + ': ' + s + ' is out of its place');
        g.parts.slice(i + 1).forEach(([s2, c]) => { if (c && c.h) check(a.b <= c.t + 1 || c.b <= a.t + 1 || a.r <= c.l + 1 || c.r <= a.l + 1, name + ': ' + s + ' lies over ' + s2); }); });
      await p.click('#search-back'); check(await p.locator('.find-panel .search-explain').isVisible() && await p.locator('.find-panel .search-other-toggle').isVisible(), name + ': with the books the help line or 1 Enoch is missing'); if (S) await p.screenshot({ path: S + '/books-' + name.replace(/\W+/g, '-') + '.png' });
      await p.click('.find-panel .search-close'); check(!await p.locator('.find-panel').count(), name + ': × does not close it');
    }
    errs.forEach((e) => bad.push('error on the page: ' + e));
  } catch (e) { bad.push('the check stopped: ' + e.message); } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('search: ' + bad.length + ' wrong'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('search: ok (his screen and a phone, with and without the narrator)');
})();

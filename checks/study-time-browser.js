// Check: study time notices you studying (v8.30.0).
//  A. A timer left running when the app was closed pauses at your last action; the time away is not counted.
//  B. A minute of studying with the timer off brings a card: Start (no time yet) or Resume (time kept).
//     5 minutes away pauses it at the last action. Not now stops asking for that sitting.
//  C. General notes is not studying: no card.
// Needs Playwright with Chromium. Run:  node checks/study-time-browser.js   (exit code 1 when wrong)
const http = require('http');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) {
  console.log('skipped: Playwright is not installed (npm i playwright && npx playwright install chromium)');
  process.exit(process.env.CI ? 1 : 0);
}

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

const bad = [];
const check = (cond, wrong) => { if (!cond) bad.push(wrong); };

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
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) { if (await p.evaluate(async () => { const st = await import('/storage.js'); const b = await st.getBook('ezr'); return !!(b && b.chapters && b.chapters.length > 3); }).catch(() => false)) break; await p.waitForTimeout(500); }
    const ls = (o) => p.evaluate((o) => { for (const [k, v] of Object.entries(o)) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } }, o);
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });

    // A. A timer left running when the app was closed pauses at your last action.
    const now = Date.now();
    await ls({ 'kjv-study-time': { 'ezr:4': 20 * 60000 }, 'kjv-study-run': { key: 'ezr:4', start: now - 60 * 60000 }, 'kjv-study-active': now - 50 * 60000 });
    await p.goto(U); await p.waitForTimeout(6000);
    const a = await p.evaluate(() => ({ run: localStorage.getItem('kjv-study-run'), min: Math.round(JSON.parse(localStorage.getItem('kjv-study-time'))['ezr:4'] / 60000) }));
    check(!a.run && a.min === 30, 'a forgotten running timer should pause at the last action (expected 30 min, got ' + a.min + ', running: ' + !!a.run + ')');

    // B. Study a minute: asked to Resume (time kept); 5 minutes away pauses without counting it.
    await ls({ 'kjv-study-time': null, 'kjv-study-run': null, 'kjv-study-active': null });
    await p.clock.install();
    await p.goto(U); await p.clock.runFor(8000); await p.waitForTimeout(3000);
    const card = () => p.evaluate(() => { const c = document.querySelector('.st-nudge'); return c ? c.textContent : ''; });
    const study = async (sec) => { for (let t = 0; t < sec; t += 10) { await p.mouse.move(700, 400); await p.mouse.wheel(0, 40); await p.clock.runFor(10000); } };
    await study(30);
    check(!(await card()), 'asked too soon (before a minute of studying)');
    await study(50);
    const c1 = await card();
    check(/Start study time/.test(c1), 'after a minute of studying with no time yet, the card should offer Start (got: ' + c1 + ')');
    const kind = await p.evaluate(() => { const b = document.querySelector('.st-nudge button.primary'); return b ? b.dataset.ctl + ' ' + getComputedStyle(b).backgroundColor : 'none'; });
    check(kind === 'start rgb(46, 204, 113)', 'the Start button should be green (got ' + kind + ')');
    if (c1) await p.locator('.st-nudge button.primary').click();
    await study(120);
    await p.clock.runFor(6 * 60 * 1000);
    const b1 = await p.evaluate(() => ({ run: localStorage.getItem('kjv-study-run'), s: (JSON.parse(localStorage.getItem('kjv-study-time') || '{}'))['ezr:4'] / 1000 }));
    check(!b1.run && b1.s > 150 && b1.s < 240, '5 minutes away should pause at the last action (expected about 3 min, got ' + Math.round(b1.s) + ' s, running: ' + !!b1.run + ')');
    await study(70);
    const c2 = await card();
    check(/Resume study time: 3 min/.test(c2), 'back from a break, the card should offer Resume with the time so far (got: ' + c2 + ')');
    if (c2) await p.locator('.st-nudge button:not(.primary)').click();
    await study(70);
    check(!(await card()), 'Not now should stop asking for this sitting');

    // C. General notes is not studying: no card.
    await p.clock.runFor(6 * 60 * 1000);
    await p.evaluate(() => { const ov = document.createElement('div'); ov.className = 'overlay'; ov.innerHTML = '<div class="panel trail-panel gn-list-panel"><h2>General notes</h2><p style="height:300px">x</p></div>'; document.body.appendChild(ov); });
    await study(120);
    check(!(await card()), 'General notes counted as studying (a card asked to start)');
    check(!errs.length, 'page errors: ' + errs.slice(0, 5).join(' / '));
  } catch (e) {
    bad.push('stopped early: ' + e.message.split('\n')[0]);
  } finally {
    await browser.close();
    server.close();
  }
  if (bad.length) {
    console.log('Study time:');
    bad.forEach((b) => console.log('  ' + b));
    process.exit(1);
  }
  console.log('ok: study time asks after a minute of studying, resumes kept time, pauses after 5 minutes away without counting it, ignores General notes; Start is green');
})();

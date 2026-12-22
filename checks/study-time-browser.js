// Check: study time notices you studying (v8.30.0).
//  A. A timer left running when the app was closed pauses at your last action; the time away is not counted.
//  B. A minute of studying with the timer off brings a card: Start (no time yet) or Resume (time kept).
//     5 minutes away pauses it at the last action. Not now stops asking for that sitting.
//  C. General notes is not studying: no card.
//  D. The clock is about the chapter you are reading, also when Chapter study was left on another one, and
//     when the app was closed with the timer running on another (v8.43.6).
//  E. Studying the next chapter for a minute with the timer running moves the time there from when you began.
//  F. Time the old fault counted on the chapter before is offered for moving, once, by the amount after its note.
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

    // D. Ezra 5 last timed (paused, then left running), the reader on Ezra 6: the clock shows Ezra 6.
    const H = 3600000, bar = () => p.evaluate(() => document.querySelector('#time-bar [data-g="study"]').innerText.replace(/\s+/g, ' ').trim());
    const open6 = async () => { await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 6 }); }); await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 20000 }); await p.waitForTimeout(1200); };
    await ls({ 'kjv-study-moved-8436': 'test', 'kjv-study-time': { 'ezr:5': 4 * H, 'ezr:6': 14 * 60000 }, 'kjv-study-run': null, 'kjv-study-last': 'ezr:5', 'kjv-study-active': Date.now() });
    await open6();
    check(/^Ezra 6 14:00/.test(await bar()), 'D: on Ezra 6, with Ezra 5 timed last, the clock shows: ' + await bar());
    await ls({ 'kjv-study-run': { key: 'ezr:5', start: Date.now() - 120000 }, 'kjv-study-active': Date.now() - 60000 });
    await open6();
    const d1 = await p.evaluate(() => ({ run: localStorage.getItem('kjv-study-run'), t: JSON.parse(localStorage.getItem('kjv-study-time')) }));
    check(/^Ezra 6 14:00/.test(await bar()) && !d1.run && Math.abs(d1.t['ezr:5'] - 4 * H - 60000) < 3000, 'D: a timer left running on Ezra 5 should end at the last action there, and the clock show Ezra 6 (shows ' + await bar() + ', ' + JSON.stringify(d1) + ')');
    await p.locator('#time-bar [data-tb="study-go"]').click(); await p.waitForTimeout(500);
    check((await p.evaluate(() => JSON.parse(localStorage.getItem('kjv-study-run') || '{}').key)) === 'ezr:6' && !(await p.locator('.st-ask').count()), 'D: Start on Ezra 6 should start Ezra 6, with no question');
    await p.locator('#time-bar [data-tb="study-go"]').click();
    // Chapter study left minimized on Ezra 6, the reader on Ezra 7: the clock is on Ezra 7.
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]').click(), a);
    await tap('chapter-study'); await p.waitForSelector('#cs-min', { timeout: 10000 }); await p.waitForTimeout(800);
    await p.evaluate(() => document.getElementById('cs-min').click()); await tap('next'); await p.waitForTimeout(2500);
    check(/^Ezra 7\b/.test(await bar()), 'D: Chapter study left on Ezra 6, the reader on Ezra 7, the clock shows: ' + await bar());

    // F. Ezra 5's note was saved at 2 h 50 min; the clock has 4 h 26 min for it: 1 h 36 min is offered to Ezra 6.
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveGeneralNote({ title: 'Ezra 5 — The eye of their God', category: 'Chapter overviews', text: '⏱ Study time: 2 h 50 min (as of Dec 22, 2026)\n\nMy note.' }); });
    const misfiled = { 'kjv-study-moved-8436': null, 'kjv-study-run': null, 'kjv-study-last': 'ezr:5', 'kjv-study-time': { 'ezr:5': 4 * H + 26 * 60000 + 29000, 'ezr:6': 14 * 60000 } };
    const times = () => p.evaluate(() => { const t = JSON.parse(localStorage.getItem('kjv-study-time')); return Math.floor(t['ezr:5'] / 60000) + '/' + Math.floor(t['ezr:6'] / 60000); });
    await ls(misfiled); await open6();
    check(/1 h 36 min was added after that/.test(await p.locator('.st-ask').innerText().catch(() => '')), 'F: the misplaced 1 h 36 min was not offered: ' + await p.locator('.st-ask').innerText().catch(() => 'no question'));
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/st-move.png' });
    await p.locator('.st-ask button', { hasText: 'Move 1 h 36 min to Ezra 6' }).click(); await p.waitForTimeout(400);
    check(await times() === '170/110', 'F: after moving, Ezra 5/Ezra 6 should have 170/110 minutes and have ' + await times());
    await open6();
    check(!(await p.locator('.st-ask').count()) && await times() === '170/110', 'F: it was asked or moved a second time');
    await ls(misfiled); await open6(); p.once('dialog', (d) => d.accept('30'));
    await p.locator('.st-ask button', { hasText: 'another amount' }).click(); await p.waitForTimeout(400);
    check(await times() === '236/44', 'F: moving 30 minutes by hand gave ' + await times());
    await ls(Object.assign({}, misfiled, { 'kjv-study-last': 'ezr:6' })); await open6();
    check(await p.locator('.st-ask').count() === 1, 'F: with Ezra 6 started since, the misplaced time is no longer offered');
    await ls({ 'kjv-study-moved-8436': 'test' });
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });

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
    // The app looks every 15 seconds: a minute of studying is seen within 75, so 90 (70 missed it at times).
    await study(90);
    const c2 = await card();
    check(/Resume study time: 3 min/.test(c2), 'back from a break, the card should offer Resume with the time so far (got: ' + c2 + ')');
    if (c2) await p.locator('.st-nudge button:not(.primary)').click();
    await study(90);
    check(!(await card()), 'Not now should stop asking for this sitting');

    // C. General notes is not studying: no card.
    await p.clock.runFor(6 * 60 * 1000);
    await p.evaluate(() => { const ov = document.createElement('div'); ov.className = 'overlay'; ov.innerHTML = '<div class="panel trail-panel gn-list-panel"><h2>General notes</h2><p style="height:300px">x</p></div>'; document.body.appendChild(ov); });
    await study(120);
    check(!(await card()), 'General notes counted as studying (a card asked to start)');
    // E. The timer on Ezra 4, on to Ezra 5: after a minute the time is there, from when you began.
    await p.evaluate(() => document.querySelectorAll('.overlay').forEach((o) => o.remove()));
    await p.clock.runFor(6 * 60 * 1000);
    const t4 = await p.evaluate(() => { const n = Date.now(); localStorage.setItem('kjv-study-time', '{}'); localStorage.setItem('kjv-study-run', JSON.stringify({ key: 'ezr:4', start: n })); localStorage.setItem('kjv-study-active', String(n)); return n; });
    await study(60);
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="next"]').click()); await p.waitForTimeout(1500);
    await study(100);
    const e1 = await p.evaluate(() => ({ run: JSON.parse(localStorage.getItem('kjv-study-run') || '{}'), t: JSON.parse(localStorage.getItem('kjv-study-time')) }));
    check(e1.run.key === 'ezr:5' && e1.t['ezr:4'] >= 50000 && e1.t['ezr:4'] <= 80000 && Math.abs(e1.run.start - t4 - e1.t['ezr:4']) < 1500, 'E: after a minute on Ezra 5 the time should run there from when you began: ' + JSON.stringify(e1) + ' (began ' + t4 + ')');
    await p.locator('.st-nudge button', { hasText: 'Keep it on Ezra 4' }).click({ timeout: 3000 }).catch(() => bad.push('E: no "Keep it on Ezra 4"'));
    check(await p.evaluate(() => JSON.parse(localStorage.getItem('kjv-study-run')).key) === 'ezr:4', 'E: Keep it on Ezra 4 did not put the time back there');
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

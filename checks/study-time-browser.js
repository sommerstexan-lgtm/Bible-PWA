// Check: study time notices you studying (v8.30.0).
//  A. A timer left running when the app was closed pauses at your last action; the time away is not counted.
//  B. A minute of studying with the timer off brings a card: Start (no time yet) or Resume (time kept).
//     5 minutes away pauses it at the last action. Not now stops asking for that sitting.
//  C. General notes is not studying: no card.
//  D. The clock is about the chapter you are reading, also when Chapter study was left on another one, and
//     when the app was closed with the timer running on another (v8.43.6).
//  E. Studying the next chapter for a minute with the timer running moves the time there from when you began.
//  F. The app opened on another chapter while one is paused asks nothing (the one-time repair of v8.43.6 is gone, v8.49.4).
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
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); localStorage.setItem('kjv-cs-face', 'full'); } catch (_) {} }); // its own check: keyverse-browser.js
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

    // F. Ezra 5 has time and is paused, the app opens on Ezra 6: nothing is asked and nothing moves.
    await ls({ 'kjv-study-moved-8436': null, 'kjv-study-run': null, 'kjv-study-last': 'ezr:5', 'kjv-study-time': { 'ezr:5': 4 * H + 26 * 60000, 'ezr:6': 14 * 60000 } }); await open6();
    const kept = await p.evaluate(() => { const t = JSON.parse(localStorage.getItem('kjv-study-time')); return Math.floor(t['ezr:5'] / 60000) + '/' + Math.floor(t['ezr:6'] / 60000); });
    check(!(await p.locator('.st-ask').count()) && kept === '266/14', 'F: opened on another chapter with a paused one, it asked or moved time: ' + kept);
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
    if (c2) await p.locator('.st-nudge button', { hasText: 'Not now' }).click();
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
    // G (v8.82.1): paused by hand: the card counts from the pause, never the same minutes twice
    const st = () => p.evaluate(() => ({ run: JSON.parse(localStorage.getItem('kjv-study-run') || 'null'), t: (JSON.parse(localStorage.getItem('kjv-study-time') || '{}'))['ezr:5'] || 0, now: Date.now() })), all = async () => { const x = await st(); return (x.t + (x.run ? x.now - x.run.start : 0)) / 1000; };
    const go = () => p.evaluate(() => document.querySelector('#time-bar [data-tb="study-go"]').click()), wait = async () => { for (let i = 0; i < 12 && !(await card()); i++) await study(10); };
    await p.clock.runFor(6 * 60 * 1000); await p.evaluate(() => { document.querySelectorAll('.st-nudge button').forEach((b) => b.click()); localStorage.setItem('kjv-study-time', '{}'); localStorage.removeItem('kjv-study-run'); });
    await study(10); await go(); const g0 = (await st()).now; await study(180); await go(); await wait(); check(/Resume study time: 3 min/.test(await card()), 'G: no card after a pause by hand: ' + await card());
    await p.locator('.st-nudge button.primary').click(); const g1 = await all(), g2 = ((await st()).now - g0) / 1000; check(g1 <= g2 + 1 && g1 > 170, 'G: minutes counted twice after a pause: ' + Math.round(g1) + ' s in ' + Math.round(g2) + ' s');
    // the clock started at the top while the card asks: the card goes, and the time is the same as its own
    await go(); await wait(); check(!!(await card()), 'G: no card to answer at the top'); const g3 = await p.evaluate(() => JSON.parse(localStorage.getItem('kjv-study-time'))['ezr:5']); await go(); await p.waitForTimeout(300); const s4 = await st(); check(!(await card()) && s4.run && s4.now - s4.run.start >= 55000 && s4.t === g3, 'G: started at the top, the card stays or its minute is lost: ' + JSON.stringify(s4) + await card());
    // while he writes: not on his box, and none of the box's buttons on it; while he reads: in the middle
    await go(); await p.setViewportSize({ width: 1366, height: 599 }); await wait(); const where = () => p.evaluate(() => { const c = document.querySelector('.st-nudge'); if (!c) return null; const r = c.getBoundingClientRect(), t = document.querySelector('.vn-panel #note-text'), b = t && t.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), box: b ? Math.round(b.top) : 0, on: [...c.querySelectorAll('button')].every((x) => { const q = x.getBoundingClientRect(); return [0.1, 0.5, 0.9].every((k) => [0.15, 0.85].every((m) => x.contains(document.elementFromPoint(q.left + q.width * k, q.top + q.height * m)))); }) }; });
    let w = await where(); check(w && w.top > 150 && w.on, 'G: reading, the card is not in the middle: ' + JSON.stringify(w));
    await p.evaluate(() => document.querySelector('.verse-actions [data-act="note"][data-key="ezr.5.3"]').click()); await p.clock.runFor(3000); await p.waitForSelector('.vn-panel #note-text'); await p.click('#note-text'); await p.keyboard.type('They asked who had commanded it.'); await p.clock.runFor(2000); await p.waitForTimeout(400); w = await where();
    check(w && w.bottom < w.box && w.on, 'G: writing, the card is on his box, or something is on its buttons: ' + JSON.stringify(w)); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/card-write.png' });
    // H (v8.82.1): turned off on the card itself; in Settings it can be seen, and turned on again
    await p.locator('.st-nudge-off').click(); await study(150); check(!(await card()) && (await p.evaluate(() => JSON.parse(localStorage.getItem('kjv-study-ask')))) === 'off', 'H: Don’t ask again, and it asks');
    await p.click('.vn-panel .close'); await p.clock.runFor(1000); await p.evaluate(() => { const m = [...document.querySelectorAll('button')].find((x) => /^\W*Menu\s*$/.test(x.textContent)); m.click(); }); await p.waitForSelector('#menu-settings'); await p.evaluate(() => document.querySelector('#menu-settings').click()); await p.waitForSelector('.overlay .st-set', { timeout: 5000 }); const s0 = !(await p.locator('.overlay [data-st-ask="0"][aria-pressed="true"]').count()); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/settings.png' }); await p.click('.overlay [data-st-ask="1"]'); await p.locator('.overlay .panel:has(.st-set) .close').click();
    check(!s0, 'H: Settings does not show that it is off'); await wait(); check(!!(await card()), 'H: turned on again in Settings, it does not ask');
    // I (v8.85.0): both settings where the clock is, on a tap of the chapter's name; each kept, each turned on again with one tap
    const pop = async () => { if (!(await p.locator('.tb-pop .st-set').isVisible().catch(() => false))) await p.locator('#time-bar [data-tb-open="study"]').click(); await p.waitForSelector('.tb-pop .st-set'); };
    const set = async (k, m) => { await pop(); await p.locator('.tb-pop [data-st-' + k + '="' + m + '"]').click(); check(await p.locator('.tb-pop [data-st-' + k + '="' + m + '"][aria-pressed="true"]').count() === 1, 'I: ' + k + ' ' + m + ' is not shown as chosen, or the panel closed'); };
    const fresh = async (run) => { await p.clock.fastForward(16 * 60 * 1000); await p.clock.runFor(16000); await p.evaluate((run) => { [...document.querySelectorAll('.st-nudge button')].filter((b) => /Not now/.test(b.textContent)).forEach((b) => b.click()); localStorage.setItem('kjv-study-time', '{}'); if (run) { localStorage.setItem('kjv-study-run', JSON.stringify({ key: 'ezr:5', start: Date.now() })); localStorage.setItem('kjv-study-active', String(Date.now())); } else localStorage.removeItem('kjv-study-run'); }, run); };
    const running = () => p.evaluate(() => !!localStorage.getItem('kjv-study-run'));
    await pop(); check(await p.locator('.tb-pop [aria-pressed="true"]').allInnerTexts().then((x) => x.join()) === '1,5', 'I: what is chosen is not shown at the top'); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/panel.png' });
    await set('ask', 5); await fresh(false); await study(200); check(!(await card()), 'I: reminder at 5 minutes, and it asks sooner'); await study(130); check(!!(await card()), 'I: reminder at 5 minutes, and it does not ask');
    await set('ask', 0); check(!(await card()), 'I: turned off, and the card stays'); await fresh(false); await study(360); check(!(await card()), 'I: reminder off, and it asks');
    await set('pause', 10); await fresh(true); await p.clock.fastForward(9 * 60 * 1000); await p.clock.runFor(16000); check(await running(), 'I: pause at 10 minutes, and it pauses sooner'); await p.clock.fastForward(2 * 60 * 1000); await p.clock.runFor(16000); check(!(await running()), 'I: pause at 10 minutes, and it runs on');
    await set('pause', 0); await fresh(true); await p.clock.fastForward(30 * 60 * 1000); await p.clock.runFor(16000); check(await running(), 'I: pause off, and it pauses');
    await set('pause', 5); await p.clock.fastForward(6 * 60 * 1000); await p.clock.runFor(16000); check(!(await running()), 'I: pause turned on again, and it runs on');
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

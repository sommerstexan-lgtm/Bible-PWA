// Check: the opening screen (boot-steps.js, v8.43.6) says what is checked and holds the app until it is done.
//  1. While a check is still running, the screen covers the app: a tap or a key does nothing.
//  2. Every line is finished before it opens, and says what is really there (books, verses, place, backup).
//  3. No internet, or no answer: it says so and opens all the same.
//  4. A check that hangs can be skipped by hand ("Open the app now").
//  6. Your place is the chapter on the screen, also after two opened quickly (v8.43.7).
//  5. An update does not reload a page that is already up to date.
//
// Needs Playwright with Chromium. Run:  node checks/boot-browser.js   (exit code 1 when wrong)
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const bad = [];
const check = (cond, wrong) => { if (!cond) bad.push(wrong); };

let chromium;
try { ({ chromium } = require('playwright')); } catch (_) {
  if (bad.length) { console.log('Opening screen broken:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('skipped browser part: Playwright is not installed (npm i playwright && npx playwright install chromium)');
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
    await until(async () => (await (await import('/storage.js')).getAllBooks()).length >= 66, 60000);
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 6 });
      await st.saveLiteraryStructure('ezr.6', 'A 1-2 x', { type: 'linear', v: 3, elements: [{ label: 'A', range: '1-2', note: 'x', answers: ['', '', '', '', ''] }], groups: [] });
      localStorage.setItem('kjv-backup-last', JSON.stringify({ at: new Date().toISOString(), how: 'download', folder: '' })); });
    const lines = () => p.evaluate(() => [...document.querySelectorAll('#boot-steps li')].map((l) => (l.className || 'busy') + ': ' + l.querySelector('.boot-t').textContent));
    // Keep the last list seen, to read after the screen has gone.
    await ctx.addInitScript(() => { const t = setInterval(() => { const b = document.getElementById('boot'); if (b) window.__lines = [...document.querySelectorAll('#boot-steps li')].map((l) => (l.className || 'busy') + ': ' + l.querySelector('.boot-t').textContent); else if (window.__lines) clearInterval(t); }, 20); });

    // The first load of the books ends by drawing (and saving) the chapter on the screen: set the place again
    // until the app really opens on Ezra 6, so that is what the checks below start from.
    const at6 = async () => { for (let i = 0; i < 5; i++) {
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 6 }); });
      await p.goto(U); await until(() => !document.getElementById('boot'), 20000); await p.waitForTimeout(800);
      if (await p.evaluate(() => /Ezra 6$/.test(document.getElementById('header-title').textContent.trim()))) return true; } return false; };
    check(await at6(), 'the app does not open on the chapter saved as your place');

    // 6. Two chapters opened one right after the other: the place saved is the one on the screen.
    for (let i = 0; i < 6; i++) {
      await p.evaluate((i) => { const b = (a) => document.querySelector('.sb-tool[data-sb="' + a + '"]'); b(i % 2 ? 'prev' : 'next').click(); setTimeout(() => b(i % 2 ? 'prev' : 'next').click(), 15 * i); }, i);
      await p.waitForTimeout(1500);
      const w = await p.evaluate(async () => { const st = await import('/storage.js'); const l = await st.getLastPosition(); return [document.getElementById('header-title').textContent.trim(), 'Ezra ' + l.chapter]; });
      check(w[0] === w[1], '6: the screen shows ' + w[0] + ' and the place saved is ' + w[1]);
    }
    await at6();

    // 1. The last check is held back: covered, tapped and typed on, nothing happens.
    await ctx.addInitScript(() => { if (sessionStorage.getItem('hold') !== '1') return; const g = IDBObjectStore.prototype.getAll; IDBObjectStore.prototype.getAll = function () { const r = g.apply(this, arguments); if (this.name !== 'generalNotes' || window.__go) return r;
      const o = {}; const w = setInterval(() => { if (window.__go && r.readyState === 'done') { clearInterval(w); o.result = r.result; if (o.onsuccess) o.onsuccess(); } }, 50); return o; }; });
    await p.evaluate(() => sessionStorage.setItem('hold', '1'));
    await p.goto(U);
    check(await until(() => /Checking your writing/.test((document.querySelector('#boot-steps li:last-child') || {}).textContent || ''), 15000), '1: the opening screen does not say it is checking your writing');
    check(await p.evaluate(() => !!document.querySelector('.sb-tool')), '1: the app is not drawn under the opening screen');
    check(await p.evaluate(() => { for (const [x, y] of [[60, 20], [100, 300], [700, 400], [1300, 20]]) { const e = document.elementFromPoint(x, y); if (e && e !== document.documentElement && !e.closest('#boot')) return false; } return true; }), '1: part of the app can be tapped while the checks run');
    await p.mouse.click(100, 300); await p.keyboard.press('/'); await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    check(await p.evaluate(() => !document.querySelector('.overlay') && !!document.getElementById('boot') && !document.activeElement.closest('#app')), '1: a tap or a key reached the app while the checks were running');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/boot-busy.png' });
    // 4. Held too long: it can be opened by hand.
    check(await until(() => !!document.getElementById('boot-anyway'), 14000), '4: a check that hangs offers no "Open the app now"');
    await p.locator('#boot-anyway').click({ timeout: 3000 }).catch(() => {});
    check(await p.evaluate(() => !document.getElementById('boot') && !document.getElementById('app').inert), '4: "Open the app now" did not open the app');
    await p.evaluate(() => { sessionStorage.removeItem('hold'); window.__go = 1; });

    // 2. A normal opening.
    await p.goto(U);
    check(await until(() => !document.getElementById('boot'), 20000), '2: the opening screen never went away');
    let l = await p.evaluate(() => window.__lines);
    const v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version;
    const say = ['is-done: Your study is open, on this device only', 'is-done: Version ' + v + ', the newest', 'is-done: Bible text complete: 66 books, 31,102 verses', 'is-done: Ezra 6 is open, where you left off', 'is-done: 1 chapter outlined, '];
    say.forEach((x) => check(l.some((y) => y.startsWith(x)), '2: the opening screen should say "' + x.slice(9) + '" and says: ' + l.join(' | ')));
    check(/^is-done: Last backup: today/.test(l[l.length - 1]) && !l.some((x) => /^busy/.test(x)), '2: it opened before every line was finished: ' + l.join(' | '));
    check(await p.evaluate(() => { const e = document.elementFromPoint(100, 300); return !!e && !!e.closest('#app') && !document.getElementById('app').inert; }), '2: the app cannot be used after the opening screen');

    // 3. No answer from the internet.
    await ctx.route('**/version.json*', () => {});
    await p.goto(U);
    check(await until(() => !document.getElementById('boot'), 20000), '3: with no answer from the internet the app does not open');
    l = await p.evaluate(() => window.__lines);
    check(l.some((x) => /^is-warn: Version .*not compared/.test(x)), '3: it should say the version could not be compared: ' + l.join(' | '));
    await ctx.unroute('**/version.json*');

    // 5. A new service worker takes over while you are using an up-to-date page: no reload.
    await p.goto(U); await until(() => !document.getElementById('boot'), 20000);
    await p.evaluate(() => { window.__same = 1; if (navigator.serviceWorker) navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); }); await p.waitForTimeout(2500);
    check(await p.evaluate(() => window.__same === 1), '5: an update reloaded the page while it was in use');

    check(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
  } catch (e) {
    bad.push('the check itself failed: ' + e.message.split('\n').slice(0, 4).join(' '));
  } finally {
    await browser.close();
    server.close();
  }
  if (bad.length) {
    console.log('Opening screen broken:');
    bad.forEach((b) => console.log('  ' + b));
    process.exit(1);
  }
  console.log('ok: the opening screen lists every check with its result, holds the app until they are done, and opens with no internet or a hanging check too');
})();

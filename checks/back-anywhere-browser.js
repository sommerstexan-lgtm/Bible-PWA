// Check: whatever takes you away from the chapter you study, Back leads to the very box you were in (v8.49.4).
//  1. As the owner did it: writing in a word's box in Shape, a tap outside, Books, Joshua 1:4: Back, and the same box. For a
//     running clock, a paused one and none. 2. The same with every window closed by its × first. 3. After a restart on the way.
//  4. Books again from there: still the same Back. 5. Gone back by Books: Back does not name the chapter you are in.
//  6. Next, with the clock on the chapter: a way back; it is gone once the clock is on the next one. 7. Plain reading: Books
//     leaves a way back, Next does not. 8. Back stays in sight with the sidebar scrolled down.
//
// Needs Playwright with Chromium. Run:  node checks/back-anywhere-browser.js   (exit code 1 when wrong)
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

const VERSION = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version;
let version = VERSION; // what the site gives out

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  if (/\/(app\.js|sw\.js|index\.html|version\.json)$/.test(f)) { // the app, or the version after it
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)], 'Cache-Control': 'max-age=600' });
    res.end(fs.readFileSync(f, 'utf8').split(VERSION).join(version)); return;
  }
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
    const ready = async () => { await p.waitForTimeout(400); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 40000); await p.waitForTimeout(800); };
    const update = async (v) => { version = v; await p.reload(); await ready(); check(await p.evaluate(() => (document.body.innerText.match(/v\d+\.\d+\.\d+/) || [''])[0]) === 'v' + v, 'the update to ' + v + ' did not happen'); };
    const press = async (n) => { await p.locator('#sb-back-top').click({ timeout: 5000 }).catch(() => bad.push(n + ': Back cannot be tapped')); };
    const at = () => p.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(), t = document.querySelector('.shape-tray:not([hidden]) .tray-what b'); return { word: t ? t.textContent.replace(/[“”]/g, '') : '', f: a.dataset ? a.dataset.f : undefined, v: a.value, at: a.selectionStart, seen: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight }; });
    const saved = () => p.evaluate(async () => { const st = await import('/storage.js'); return JSON.stringify(await st.getKeyWords('ezr.4')); });
    const shut = async () => { for (let i = 0; i < 4 && await windows(); i++) { await p.evaluate(() => { const o = [...document.querySelectorAll('body > .overlay')].filter((x) => x.getClientRects().length).pop(); const x = o.querySelector('#shape-close, #cs-close, .search-close:not(#shape-min)'); if (x) x.click(); }); await p.waitForTimeout(600); } };

    const title = (t) => p.waitForFunction((t) => document.getElementById('header-title').textContent.trim() === t, t, { timeout: 9000 }).then(() => p.waitForTimeout(700)).then(() => true).catch(() => false);
    const go = async (book, ch, v, name) => { // by the Books button, as a person does
      await p.evaluate(() => (document.querySelector('#btn-nav')).click()); await until(() => !!document.querySelector('#book-list'));
      await p.evaluate((b) => document.querySelector('#book-list li.loaded[data-name="' + b + '"]').click(), book.toLowerCase()); await p.waitForTimeout(300);
      await p.evaluate((ch) => document.querySelector('#chapter-area button[data-ch="' + ch + '"]').click(), ch); await p.waitForTimeout(300);
      await p.evaluate((v) => document.querySelector(v ? '#vs-grid button[data-v="' + v + '"]' : '#vs-whole').click(), v);
      check(await title(book + ' ' + ch), name + ': Books did not go to ' + book + ' ' + ch);
    };
    const clock = (c) => p.evaluate((c) => { ['run', 'time', 'last'].forEach((k) => localStorage.removeItem('kjv-study-' + k));
      if (!c) return; localStorage.setItem('kjv-study-time', JSON.stringify({ [c.key]: 9000000 })); localStorage.setItem('kjv-study-last', JSON.stringify(c.key)); if (c.run) localStorage.setItem('kjv-study-run', JSON.stringify({ key: c.key, start: Date.now() })); }, c);
    const write = async () => {
      await tap('structure-shape'); await until(() => !!document.querySelector('.shape-row')); await p.waitForTimeout(500);
      if (!(await p.evaluate(() => !!document.querySelector('.shape-tray:not([hidden]) textarea.ws-ed-why')))) {
        await p.evaluate(() => document.querySelector('.shape-row').click()); await p.waitForTimeout(500);
        await p.evaluate(() => [...document.querySelectorAll('.shape-chip[data-stem]:not(.shape-rchip)')].pop().click()); await p.waitForTimeout(500);
        const add = p.locator('.shape-tray button', { hasText: /add to word study/i }); if (await add.count()) { await add.first().click(); await p.waitForTimeout(800); }
      }
      await p.locator('.shape-tray textarea.ws-ed-why').nth(1).click(); await p.keyboard.type('Here. '); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(500);
      return at();
    };
    const outside = async () => { for (let i = 0; i < 5 && await windows(); i++) { await p.mouse.click(1200, 640); await p.waitForTimeout(500); } };
    const same = async (n, was) => {
      check((await back()) === '← Back · Shape · ' + was.word, n + ': Back says “' + await back() + '”, not Shape · ' + was.word);
      await press(n); await until(() => document.activeElement.matches('.ws-ed-why'), 8000); await p.waitForTimeout(900);
      const now = await at(); check(await title('Ezra 4') && JSON.stringify(now) === JSON.stringify(was), n + ': not back in the same box: ' + JSON.stringify(now) + ' was ' + JSON.stringify(was));
      check((await back()) === '', n + ': Back stays: “' + await back() + '”');
    };
    // 1, 4
    for (const [n, c] of [['paused', { key: 'ezr:4' }], ['running', { key: 'ezr:4', run: true }], ['no clock', null]]) {
      await clock(c); const was = await write(); await outside();
      check((await windows()) === 0, '1 ' + n + ': a tap outside did not close the windows');
      await go('Joshua', 1, 4, '1 ' + n);
      if (process.env.SHOTS && n === 'paused') await p.screenshot({ path: process.env.SHOTS + '/anywhere.png' });
      if (n === 'paused') { // 8
        await p.evaluate(() => { const s = document.querySelector('.study-sidebar'); [s, ...s.querySelectorAll('*')].forEach((x) => { if (x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY)) x.scrollTop = 500; }); }); await p.waitForTimeout(300);
        check(await p.evaluate(() => { const b = document.getElementById('sb-back-top'), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + 20, r.top + 15)); }), '8: Back is out of sight when the sidebar is scrolled');
        if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/anywhere-scrolled.png' });
      }
      if (n === 'running') await go('Genesis', 15, 0, '4');
      await p.waitForTimeout(3300);
      await same('1 ' + n, was); await shut(); check((await windows()) === 0, '1 ' + n + ': windows left open'); await p.waitForTimeout(300);
    }
    // 2, 3
    await clock({ key: 'ezr:4' });
    { const was = await write(); await shut(); await go('Joshua', 1, 0, '2'); await restart(); await same('2', was); }
    // 5
    await shut(); await go('Joshua', 1, 0, '5'); await go('Ezra', 4, 0, '5');
    if (process.env.DBG) console.log('5', await p.evaluate(() => localStorage.getItem('kjv-back')));
    check(!/· Ezra 4|Joshua/.test(await back()), '5: in Ezra 4 Back says “' + await back() + '”');
    // 6
    await p.evaluate(() => { window.addEventListener('pagehide', () => localStorage.removeItem('kjv-back')); }); await restart(); await clock({ key: 'ezr:4', run: true });
    const next = () => p.evaluate(() => document.querySelector('.sb-tool[data-sb="next"]:not([hidden]), #btn-next').click());
    check(await title('Ezra 4'), '6: not in Ezra 4 but ' + await p.evaluate(() => document.getElementById('header-title').textContent));
    await next(); check(await title('Ezra 5') && (await back()) === '← Back · Ezra 4', '6: after Next Back says “' + await back() + '”');
    await clock({ key: 'ezr:5', run: true }); await p.waitForTimeout(3300); check((await back()) === '', '6: studying Ezra 5, Back says “' + await back() + '”');
    // 7
    await clock(null); await next(); await title('Ezra 6'); check((await back()) === '', '7: reading on, Back says “' + await back() + '”');
    await go('Joshua', 1, 0, '7'); check((await back()) === '← Back · Ezra 6', '7: after Books Back says “' + await back() + '”');
    await press('7'); check(await title('Ezra 6'), '7: Back did not return to Ezra 6');
    await go('Ezra', 10, 0, '7'); await press('7'); await title('Ezra 6'); await p.evaluate(() => { localStorage.removeItem('kjv-back'); }); await go('Ezra', 10, 0, '7'); await clock({ key: 'ezr:10', run: true });
    await next(); check(await title('Nehemiah 1') && (await back()) === '← Back · Ezra 10', '7: Next into the next book, Back says “' + await back() + '”');
    await press('7'); check(await title('Ezra 10') && (await back()) === '', '7: Back to Ezra 10 leaves “' + await back() + '”');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('No way back:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: from Books, Next or anywhere, Back leads to the box you were writing in');
})().catch((e) => { console.error(e); process.exit(1); });

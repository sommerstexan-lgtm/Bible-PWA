// Check: highlighting in the real app, in a browser, from tap to every place the verse is shown.
//
// Drives the app the way you study (Ezra 3, with a structure, a word study word and saved colors):
//   1. Tap verse 2's number: the tray opens and paints exactly your structure words and the tap's
//      own suggestions. Keep saves them on the right words, and verse 2 stays where it was.
//   2. Tap verse 8's number (nothing to paint): a note says so, the tray stays shut, nothing moves.
//   3. Tap verse 10's number: the tray lists your word study word under "Studied in this verse",
//      and the main page outlines it.
//   4. The status message never blocks the tray: after it shows, Keep / Clear / Done still take taps.
//   5. Saved colors show in Chapter study's section cards and in Shape, on the same words; the
//      Studied outline shows there too.
//   6. No errors on the page.
//
// Needs Playwright with Chromium (npm i playwright && npx playwright install chromium).
// Run:  node checks/highlight-browser.js     (exit code 1 when something is wrong)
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
const ok = [];
const check = (cond, good, wrong) => { if (cond) ok.push(good); else bad.push(wrong); };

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
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(250); } return false; };

    await p.goto(U);
    await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    const loaded = await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('ezr'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    if (!loaded) throw new Error('the KJV books did not load');

    // Your study of Ezra 3: a structure with quoted words, one word study word (B′), saved colors.
    const T = await p.evaluate(async () => {
      const st = await import('/storage.js');
      const E = (label, range) => ({ label, range, answers: ['', '', '', '', ''] });
      const shape = { center: 'X', elements: [E('A', '3:1'), E('B', '3:2-3'), E('X', '3:4-9'), E('B′', '3:10-11'), E('A′', '3:12-13')],
        groups: [{ labels: ['A', 'A′'], answers: ['', '', ''] }, { labels: ['B', 'B′'], answers: ['', '', ''] }] };
      await st.saveLiteraryStructure('ezr.3', 'A 3:1 "gathered"\nB 3:2-3 "builded" the "altar"\nX 3:4-9 "burnt offerings"\nB′ 3:10-11 "builders"\nA′ 3:12-13 "shout"', shape);
      await st.setKeyWords('ezr.3', [{ id: 'wsChk', kind: 'ws', text: 'trumpets', ck: 'ezr.3', scope: { type: 'sect', label: 'B′' }, rank: 'key' }]);
      const bk = await st.getBook('ezr');
      const T = {}; for (const v of bk.chapters[2].verses) T[v.number] = v.text;
      const i = T[11].indexOf('he is good');
      await st.setHighlights('ezr.3.11', [{ color: 'yg', start: i, end: i + 'he is good'.length }]);
      const j = T[4].indexOf('feast of tabernacles');
      await st.setHighlights('ezr.3.4', [{ color: 'orange', start: j, end: j + 'feast of tabernacles'.length }]);
      await st.saveLastPosition({ bookId: 'ezr', chapter: 3 });
      return T;
    });
    await p.goto(U);
    await until(() => !!document.querySelector('.verse-num[data-act-verse="ezr.3.2"]'), 30000);
    await p.waitForTimeout(1000);

    const top = (v) => p.evaluate((v) => Math.round(document.getElementById('v-ezr-3-' + v).getBoundingClientRect().top), v);
    const place = async (v) => { await p.evaluate((v) => document.getElementById('v-ezr-3-' + v).scrollIntoView({ block: 'center' }), v); await p.waitForTimeout(500); return top(v); };
    const painted = (v) => p.evaluate((v) => {
      const runs = []; let cur = null;
      for (const w of document.querySelectorAll('#v-ezr-3-' + v + ' .verse-text .tap-word')) {
        const bg = getComputedStyle(w).backgroundColor;
        const on = bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent';
        if (on) { if (cur && cur.bg === bg) cur.t += ' ' + w.textContent; else { cur = { bg, t: w.textContent }; runs.push(cur); } } else cur = null;
      }
      return runs.map((r) => r.t);
    }, v);
    const tap = async (v) => { await p.locator('.verse-num[data-act-verse="ezr.3.' + v + '"]').click(); await p.waitForTimeout(1200); };

    // 1. Verse 2: structure words and the tap's own suggestions, then Keep.
    await place(2);
    await tap(2);
    // The verse may lift once so the tray does not hide it; after that it must not move.
    const before2 = await top(2);
    const got2 = await painted(2);
    const want2 = ['builded', 'altar', 'burnt offerings'];
    check(JSON.stringify(got2) === JSON.stringify(want2), 'tap paints exactly ' + want2.join(', '), 'verse 2 tap painted [' + got2.join(' | ') + '], expected [' + want2.join(' | ') + ']');
    check(await p.locator('#color-tray').count() === 1, 'tray opens on tap', 'the tray did not open on verse 2');
    await p.locator('#color-tray-keep').click();
    await p.waitForTimeout(1200);
    const saved2 = await p.evaluate(async (t) => { const st = await import('/storage.js'); return (await st.getHighlights('ezr.3.2')).map((r) => t.slice(r.start, r.end)); }, T[2]);
    check(want2.every((w) => saved2.includes(w)) && saved2.length === want2.length, 'Keep saves on the same words', 'Keep saved [' + saved2.join(' | ') + '] on verse 2');
    const after2 = await top(2);
    const mainTop = await p.evaluate(() => Math.round(document.getElementById('main').getBoundingClientRect().top));
    check(Math.abs(after2 - before2) < 60 && after2 > mainTop - 40, 'verse stays put after Keep', 'verse 2 moved ' + (after2 - before2) + 'px after Keep (it should stay where it was)');
    check(JSON.stringify(await painted(2)) === JSON.stringify(want2), 'saved colors show on the main page', 'after Keep the main page shows [' + (await painted(2)).join(' | ') + ']');

    // 2. Verse 8: nothing to paint.
    const before8 = await place(8);
    await tap(8);
    check(await p.locator('#v-ezr-3-8 .suggest-empty-note').count() === 1 && await p.locator('#color-tray').count() === 0, 'nothing-to-paint note, tray shut', 'verse 8 (nothing to paint): note or tray wrong');
    check(Math.abs((await top(8)) - before8) < 60, 'verse stays put on an empty tap', 'verse 8 moved after an empty tap');

    // 3. Verse 10: Studied in this verse, outlined on the main page.
    await place(10);
    await tap(10);
    const studied = await p.evaluate(() => [...document.querySelectorAll('#color-tray .color-tray-studied-box .ctk-phrase')].map((x) => x.textContent));
    check(studied.join() === 'trumpets', 'tray lists word study words', 'verse 10 tray "Studied in this verse" shows [' + studied.join(', ') + '], expected trumpets');
    const outlined = await p.evaluate(() => [...document.querySelectorAll('#v-ezr-3-10 .tap-word.ws-studied')].map((x) => x.textContent));
    check(outlined.join() === 'trumpets', 'main page outlines studied words', 'verse 10 main page outlines [' + outlined.join(', ') + '], expected trumpets');

    // 4. The status message must not block the tray's buttons.
    await p.locator('#color-tray .color-tray-chip[data-color]').first().click();
    await p.waitForTimeout(300);
    const blocked = await p.evaluate(() => {
      const out = [];
      for (const id of ['color-tray-keep', 'color-tray-clear', 'color-tray-finish']) {
        const e = document.getElementById(id); if (!e) continue;
        const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (at !== e && !e.contains(at)) out.push(id + ' covered by ' + (at ? (at.id || at.className) : 'nothing'));
      }
      return out;
    });
    check(!blocked.length, 'status message never covers the tray', 'tray buttons blocked: ' + blocked.join('; '));
    const fin = p.locator('#color-tray-clear, #color-tray-finish').first();
    await fin.click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(800);
    check(await p.locator('#color-tray').count() === 0, 'tray closes', 'the tray did not close after Clear / Done');

    // 5. Chapter study cards and Shape show the saved colors and the Studied outline.
    const go = Buffer.from(JSON.stringify({ key: 'ezr.3', box: 'nothing' })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await p.goto(U + '#go=' + go);
    await until(() => !!document.querySelector('#cs-view-select'), 30000);
    await p.selectOption('#cs-view-select', 'structure');
    await until(() => document.querySelectorAll('.gfx-v').length > 0, 15000);
    await p.waitForTimeout(1500);
    const inCards = await p.evaluate(() => [...document.querySelectorAll('.gfx-v span.hl-saved')].map((x) => x.textContent.trim()));
    for (const w of ['builded', 'altar', 'burnt offerings', 'he is good', 'feast of tabernacles']) check(inCards.includes(w), 'cards show "' + w + '"', 'Chapter study cards do not show the saved color on "' + w + '" (found: ' + inCards.join(' | ') + ')');
    const cardStudied = await p.evaluate(() => [...document.querySelectorAll('.gfx-v .ws-studied')].map((x) => x.textContent.trim()));
    check(cardStudied.includes('trumpets'), 'cards outline studied words', 'Chapter study cards do not outline "trumpets" (found: ' + cardStudied.join(' | ') + ')');

    const shapeBtn = p.locator('#cs-shape-btn, #cs-steps >> text=Shape').first();
    if (await shapeBtn.count()) {
      await shapeBtn.click();
      await until(() => !!document.querySelector('.shape-panel'), 15000);
      // Open the B / B′ pair (verses 2 and 11 hold saved colors), wait for its verses, then the painter.
      await p.locator('.shape-panel .shape-row').filter({ hasText: '3:2' }).first().click();
      await until(() => /he is good/.test((document.querySelector('.shape-panel') || {}).textContent || ''), 20000);
      await p.waitForTimeout(1500);
      const inShape = await p.evaluate(() => {
        const ov = document.querySelector('.shape-panel');
        return ov ? [...ov.querySelectorAll('span.hl-saved')].map((x) => x.textContent.trim()) : ['(no Shape window)'];
      });
      check(['builded', 'altar', 'he is good'].every((w) => inShape.includes(w)), 'Shape shows saved colors', 'Shape cards show no saved colors (found: ' + inShape.join(' | ') + ')');
    } else bad.push('could not find Shape in Chapter study');

    // 6.
    check(!errs.length, 'no page errors', 'page errors: ' + errs.slice(0, 5).join(' / '));
  } catch (e) {
    bad.push('stopped early: ' + e.message.split('\n')[0]);
  } finally {
    await browser.close();
    server.close();
  }
  if (bad.length) {
    console.log('Highlighting in the browser:');
    bad.forEach((b) => console.log('  ' + b));
    process.exit(1);
  }
  console.log('ok: ' + ok.length + ' browser checks: tap, Keep, keeping your place, Studied, the tray, Chapter study cards and Shape');
})();

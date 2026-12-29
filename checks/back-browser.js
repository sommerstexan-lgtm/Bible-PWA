// Check: Back survives a restart (an update, a refresh, closing the app) and knows the study screens (v8.43.10).
//  1. Word study open at a word, in one of its notes: after a restart nothing opens by itself, Back at the top
//     of the sidebar names the word, and one tap opens it there, in that note, with what was typed.
//  2. The same when it is not used before a second restart. 3. Shape and Chapter study too.
//  4. Closed by you before the restart, or reached another way: no Back step to it. 5. Chapter steps are kept.
//
// Needs Playwright with Chromium. Run:  node checks/back-browser.js   (exit code 1 when wrong)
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
    check((await back()) === '', 'Back is shown with nowhere to go: ' + await back());

    // 1
    await tap('word-study');
    await until(() => !!document.querySelector('.wsg-word .wsg-head')); await p.waitForTimeout(500);
    const word = await p.evaluate(() => { const r = [...document.querySelectorAll('.wsg-word')].pop(); r.querySelector('.wsg-head').click(); return { id: r.dataset.id, t: r.querySelector('.wsg-text').textContent.replace(/\s*\([^)]*\)\s*$/, '').trim() }; });
    await until(() => !!document.querySelector('.wsg-ed-body textarea.ws-ed-why'));
    const box = p.locator('.wsg-ed-body textarea.ws-ed-why').last();
    const f = await box.getAttribute('data-f');
    await box.click(); await box.press('End'); await p.keyboard.type(' KEPT WORDS'); await p.waitForTimeout(1500);
    const same = async (n) => {
      check((await windows()) === 0, n + ': a window opened by itself');
      check((await back()) === '← Back · Word study · ' + word.t, n + ': Back says “' + await back() + '”, not Word study · ' + word.t);
    };
    await restart(); await same('1, restarted');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/back.png' });
    await restart(); await same('2, restarted twice');
    await p.locator('#sb-back-top').click();
    check(await until(() => !!document.querySelector('.wsg-ed-body textarea.ws-ed-why')), '1: Back did not open Word study');
    await p.waitForTimeout(1200);
    const at = await p.evaluate(() => { const a = document.activeElement; const r = document.querySelector('.wsg-ed-body').closest('.wsg-word'); const b = a.getBoundingClientRect(); return { id: r.dataset.id, f: a.dataset.f, v: a.value || '', seen: b.top >= 0 && b.top < innerHeight }; });
    check(at.id === word.id && at.f === f && at.seen, '1: Back opened another place: ' + JSON.stringify(at) + ' not ' + JSON.stringify([word, f]));
    check(/KEPT WORDS/.test(at.v), '1: what was typed is not in the note: ' + at.v);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/back-word.png' });

    // 4: closed by you: no step to it
    await p.evaluate(() => { document.querySelector('.wsg-close').click(); });
    await p.waitForTimeout(500);
    await p.evaluate(() => { const c = document.querySelector('#cs-close'); if (c) c.click(); });
    await until(() => ![...document.querySelectorAll('body > .overlay')].some((o) => o.getClientRects().length), 5000);
    await restart(); check((await back()) === '', '4: closed before the restart, but Back says “' + await back() + '”');

    // 3
    await tap('structure-shape'); await until(() => !!document.querySelector('.shape-panel')); await p.waitForTimeout(600);
    await restart(); check((await back()) === '← Back · Shape', '3: with Shape open, Back says “' + await back() + '”');
    await p.locator('#sb-back-top').click(); check(await until(() => !!document.querySelector('.shape-panel')), '3: Back did not open Shape');
    await p.evaluate(() => document.querySelectorAll('body > .overlay').forEach((o) => { const c = o.querySelector('.shape-panel') && o.querySelector('.search-close:not(#shape-min)'); if (c) c.click(); }));
    await p.waitForTimeout(600);
    await restart(); check((await back()) === '← Back · Chapter study', '3: with Chapter study open, Back says “' + await back() + '”');
    // reached from the sidebar instead: the step is used up
    await tap('chapter-study'); await until(() => !!document.querySelector('.cs-panel')); 
    check(await until(() => document.getElementById('sb-back-top').hidden, 6000), '4: Chapter study opened from the sidebar, but Back still points to it');

    // 5: a chapter step kept by a restart
    await p.evaluate(() => localStorage.setItem('kjv-back', 'x')); // unreadable: starts empty, no error
    await start();
    await p.evaluate(() => { window.addEventListener('pagehide', () => localStorage.setItem('kjv-back', JSON.stringify({ steps: [{ bookId: 'ezr', chapter: 3, label: 'Ezra 3' }, { bookId: 'nope' }], open: null }))); });
    await restart(); check((await back()) === '← Back · Ezra 3', '5: a chapter step is not kept: “' + await back() + '”');
    await p.locator('#sb-back-top').click();
    check(await until(() => /Ezra 3$/.test(document.getElementById('header-title').textContent.trim())), '5: Back did not go to Ezra 3');
    check(await until(() => document.getElementById('sb-back-top').hidden, 3000), '5: Back stays after its last step');

    // 6: studying Ezra 4 with the clock on it, two verses are looked up one after the other: Back is Ezra 4, not the first of them
    let lastQ = '';
    const look = async (q, key) => { await p.evaluate(() => document.getElementById('btn-search').click()); if (lastQ && q !== lastQ) { await p.waitForTimeout(1200); await p.evaluate(() => { const b = [...document.querySelectorAll('.search-panel button')].find((x) => /Back to books/.test(x.textContent)); if (b) b.click(); }); } await p.fill('#search-input', q); await until(() => !!document.querySelector('.search-panel .search-result, .search-panel [data-book]'), 8000); await p.waitForTimeout(900);
      lastQ = q; let hit = false;
      for (let i = 0; i < 8 && !(hit = await p.evaluate((k) => { const r = document.querySelector('.search-panel .search-result[data-key="' + k + '"]'); if (r) r.click(); return !!r; }, key)); i++) { await p.evaluate((b) => { const x = [...document.querySelectorAll('.search-panel [data-book], .search-panel [data-book-id], .search-panel button')].find((e) => new RegExp('^' + b).test(e.innerText.trim())); if (x) x.click(); }, { ezr: 'Ezra', neh: 'Nehemiah' }[key.slice(0, 3)]); await p.waitForTimeout(700); }
      if (!hit) bad.push('6: no search result ' + key + ' for ' + q);
      return p.waitForFunction((k) => !!document.getElementById('v-' + k.replace(/\./g, '-')), key, { timeout: 8000 }).then(() => p.waitForTimeout(500)).catch(() => bad.push('6: ' + key + ' could not be looked up')); };
    const at4 = () => until(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()), 8000);
    for (const [n, clock] of [['clock running', true], ['no clock', false]]) {
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); window.addEventListener('pagehide', () => localStorage.removeItem('kjv-back')); });
      await start(); await at4();
      await p.evaluate((on) => { if (on) localStorage.setItem('kjv-study-run', JSON.stringify({ key: 'ezr:4', start: Date.now() })); else localStorage.removeItem('kjv-study-run'); }, clock);
      await look('good hand', 'ezr.8.18'); check((await back()) === '← Back · Ezra 4', '6 ' + n + ': after one look-up Back says “' + await back() + '”');
      await look('good hand', 'neh.2.8'); check((await back()) === '← Back · Ezra 4', '6 ' + n + ': after two look-ups Back says “' + await back() + '”, not the chapter being studied');
      await p.locator('#sb-back-top').click(); check(await at4(), '6 ' + n + ': Back did not return to Ezra 4');
      check(await until(() => document.getElementById('sb-back-top').hidden, 3000), '6 ' + n + ': Back stays after its last step');
    }
    // 7: in Ezra 4, with it on the clock, a step to Ezra 8 left by an earlier version is gone by itself; a paused clock too
    for (const [n, run, left] of [['running', true, {}], ['paused', false, {}], ['paused, looked up', false, { to: 'ezr:4' }]]) {
      await p.evaluate(async ([run, left]) => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 });
        window.addEventListener('pagehide', () => localStorage.setItem('kjv-back', JSON.stringify({ steps: [Object.assign({ bookId: 'ezr', chapter: 8, label: 'Ezra 8' }, left)], open: null })));
        localStorage.setItem('kjv-study-time', JSON.stringify({ 'ezr:4': 14193000 })); localStorage.setItem('kjv-study-last', JSON.stringify('ezr:4'));
        if (run) localStorage.setItem('kjv-study-run', JSON.stringify({ key: 'ezr:4', start: Date.now() })); else localStorage.removeItem('kjv-study-run'); }, [run, left]);
      await start(); await at4(); await p.waitForTimeout(600);
      check((await back()) === '', '7 ' + n + ': in Ezra 4, the chapter being studied, Back says “' + await back() + '”');
    }
    // looked up from there, read for so long that the clock moved to it: the way back is kept
    await look('good hand', 'ezr.8.18'); await p.evaluate(() => localStorage.setItem('kjv-study-run', JSON.stringify({ key: 'ezr:8', start: Date.now() }))); await p.waitForTimeout(3500);
    check((await back()) === '← Back · Ezra 4', '7: the clock moved to the chapter looked up, and Back says “' + await back() + '”');
    await p.locator('#sb-back-top').click(); check(await at4(), '7: Back did not return to Ezra 4');
    await p.evaluate(() => { localStorage.removeItem('kjv-study-run'); localStorage.removeItem('kjv-study-time'); localStorage.removeItem('kjv-study-last'); });
    // 8: looked up from Ezra 4, then gone back to it another way: Back does not name the chapter you are in
    await look('good hand', 'ezr.8.18');
    check((await back()) === '← Back · Ezra 4', '8: Back says “' + await back() + '”');
    for (let c = 7; c >= 4; c--) { await p.evaluate(() => document.querySelector('.sb-tool[data-sb="prev"]:not([hidden]), #btn-prev').click()); await p.waitForTimeout(900); }
    check(await at4(), '8: not in Ezra 4'); check((await back()) === '', '8: in Ezra 4 Back says “' + await back() + '”');
    // a look-up within the chapter: Back names the verse
    await p.evaluate(() => document.getElementById('v-ezr-4-23').scrollIntoView()); await look('Mithredath', 'ezr.4.7');
    check(/^← Back · Ezra 4:\d+$/.test(await back()), '8: after a look-up within Ezra 4 Back says “' + await back() + '”');
    await p.locator('#sb-back-top').click(); await p.waitForTimeout(900); check((await back()) === '', '8: Back stays after a look-up within the chapter: “' + await back() + '”');
    // gone to Ezra 8 another way while Ezra 4 is on the clock: still Ezra 4
    await p.evaluate(() => localStorage.setItem('kjv-study-run', JSON.stringify({ key: 'ezr:4', start: Date.now() })));
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="next"]:not([hidden]), #btn-next').click()); await p.waitForTimeout(900);
    await look('good hand', 'neh.2.8'); check((await back()) === '← Back · Ezra 4', '6: from the next chapter, Back says “' + await back() + '”');
    await p.evaluate(() => localStorage.removeItem('kjv-study-run'));
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Back does not lead back:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Back survives restarts, names the study screen that was open, and reopens it at the same word and note; nothing opens by itself');
})().catch((e) => { console.error(e); process.exit(1); });

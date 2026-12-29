// Check: Back after a real version update (v8.46.3), with the service worker the app is updated by.
//  1. Writing in a word's card in Shape; the update comes just after typing: Back names the word. 2. Another update,
//     then a tap: the same box, cursor and words, saved. 3. Words changed since are not written over.
//  4. Steps kept by earlier versions still open, one after the other. NEVER change these to suit new code: they are
//     what is on the owner's device. 5. A fault on the way: Back stays. 6. A book that is not there.
//
// Needs Playwright with Chromium. Run:  node checks/back-update-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'allow' });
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
    const ready = async () => { await p.waitForTimeout(400); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 40000); await p.waitForTimeout(800); };
    const update = async (v) => { version = v; await p.reload(); await ready(); check(await p.evaluate(() => (document.body.innerText.match(/v\d+\.\d+\.\d+/) || [''])[0]) === 'v' + v, 'the update to ' + v + ' did not happen'); };
    const press = async (n) => { await p.locator('#sb-back-top').click({ timeout: 5000 }).catch(() => bad.push(n + ': Back cannot be tapped')); };
    const at = () => p.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(), t = document.querySelector('.shape-tray:not([hidden]) .tray-what b'); return { word: t ? t.textContent.replace(/[“”]/g, '') : '', f: a.dataset ? a.dataset.f : undefined, v: a.value, at: a.selectionStart, seen: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight }; });
    const saved = () => p.evaluate(async () => { const st = await import('/storage.js'); return JSON.stringify(await st.getKeyWords('ezr.4')); });
    const shut = async () => { for (let i = 0; i < 4 && await windows(); i++) { await p.evaluate(() => { const o = [...document.querySelectorAll('body > .overlay')].filter((x) => x.getClientRects().length).pop(); const x = o.querySelector('#shape-close, #cs-close, .search-close:not(#shape-min)'); if (x) x.click(); }); await p.waitForTimeout(600); } };

    // 1: Shape, the second box of a word's card, words typed right before a real update
    await tap('structure-shape'); await until(() => !!document.querySelector('.shape-row')); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('.shape-row').click()); await p.waitForTimeout(500);
    await p.evaluate(() => [...document.querySelectorAll('.shape-chip[data-stem]:not(.shape-rchip)')].pop().click()); await p.waitForTimeout(500);
    const add = p.locator('.shape-tray button', { hasText: /add to word study/i }); if (await add.count()) { await add.first().click(); await p.waitForTimeout(800); }
    await p.locator('.shape-tray textarea.ws-ed-why').nth(1).click(); await p.keyboard.type('Saved words. '); await p.waitForTimeout(6000);
    await p.keyboard.type('Typed just before the update.'); await p.keyboard.press('ArrowLeft');
    const was = await at();
    await update('90.0.1');
    check((await windows()) === 0, '1: a window opened by itself');
    check((await back()) === '← Back · Shape · ' + was.word, '1: Back says “' + await back() + '”, not Shape · ' + was.word);
    // 2: another update before it is used
    await update('90.0.2');
    check((await back()) === '← Back · Shape · ' + was.word, '2: after a second update Back says “' + await back() + '”');
    await press('2'); await until(() => document.activeElement.matches('.ws-ed-why')); await p.waitForTimeout(1500);
    const now = await at();
    check(now.seen && JSON.stringify(now) === JSON.stringify(was), '2: not back in the same box: ' + JSON.stringify(now) + ' was ' + JSON.stringify(was));
    check(/Saved words\. Typed just before the update\./.test(await saved()), '2: the last words typed were not saved');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/back-update.png' });
    // 3: the box changed since by another way: the kept words never write over it
    await p.evaluate(() => { const a = document.activeElement; if (a.setSelectionRange) a.setSelectionRange(a.value.length, a.value.length); }); await p.keyboard.type(' More.');
    version = '90.0.3'; await p.reload(); await ready();
    await p.evaluate(async () => { const st = await import('/storage.js'); const l = await st.getKeyWords('ezr.4'); l.forEach((x) => { if (/Saved words/.test(JSON.stringify(x.whyBy || {}))) Object.keys(x.whyBy).forEach((k) => { if (/Saved words/.test(x.whyBy[k])) x.whyBy[k] = 'Written anew.'; }); }); await st.setKeyWords('ezr.4', l); });
    await press('3'); await until(() => document.activeElement.matches('.ws-ed-why')); await p.waitForTimeout(1200);
    check((await at()).v === 'Written anew.', '3: kept words were put over newer ones: ' + (await at()).v);
    await shut();
    // 4: steps kept by the versions before (their exact words), under each other. They must open in every later version.
    const old = { steps: [{ bookId: 'ezr', chapter: 5, label: 'Ezra 5' }, { bookId: 'ezr', chapter: 3, study: { kind: 'shape' }, label: 'Shape' }], open: { bookId: 'ezr', chapter: 4, study: { kind: 'study', view: 'verses' }, label: 'Chapter study' } };
    const keep = async (v) => { await p.goto('http://127.0.0.1:' + server.address().port + '/version.json'); await p.waitForTimeout(1000); /* the page left saves its own steps as it goes */ await p.evaluate((v) => localStorage.setItem('kjv-back', JSON.stringify(v)), v); await p.goto(U); await ready(); };
    await keep(old);
    check((await back()) === '← Back · Chapter study', '4: an old step is not read: “' + await back() + '”');
    await press('4'); check(await until(() => !!document.querySelector('.cs-panel')), '4: an old Chapter study step did not open'); await p.waitForTimeout(800); await shut();
    check((await back()) === '← Back · Shape', '4: the step under it is gone: “' + await back() + '”');
    // 5: something goes wrong on the way: Back stays, and works when tapped again
    await p.evaluate(() => { const q = Element.prototype.animate; window._ael = document.createElement; let once = true; document.createElement = function (t) { if (once && String(t).toLowerCase() === 'div' && /openStructureShape|showOverlay|openChapterStudy/.test(new Error().stack)) { once = false; window._failed = true; throw new Error('planted'); } return window._ael.call(document, t); }; });
    await press('5'); await until(() => window._failed, 8000); await p.waitForTimeout(2500);
    const failed = await p.evaluate(() => { document.createElement = window._ael; return !!window._failed; });
    check(failed, '5: the planted fault was not reached');
    if (!(await p.evaluate(() => !!document.querySelector('.shape-panel')))) {
      check((await back()) === '← Back · Shape', '5: a fault on the way took Back away: “' + await back() + '”');
      await shut(); await press('5, again');
    }
    check(await until(() => !!document.querySelector('.shape-panel')), '5: tapped again, Back did not open Shape'); await p.waitForTimeout(800); await shut();
    check((await back()) === '← Back · Ezra 5', '5: the last step is gone: “' + await back() + '”');
    await press('5, Ezra 5'); check(await until(() => /Ezra 5$/.test(document.getElementById('header-title').textContent.trim())), '5: Back did not go to Ezra 5');
    // 6: a step to a book that is not there does not take the others with it
    await keep({ steps: [{ bookId: 'ezr', chapter: 2, label: 'Ezra 2' }, { bookId: 'zzz', chapter: 1, label: 'Gone' }], open: null });
    await press('6'); await p.waitForTimeout(400); await press('6'); await p.waitForTimeout(400);
    check((await back()) === '← Back · Ezra 2', '6: a step that cannot open blocks the others: “' + await back() + '”');
    const real = errs.filter((e) => !/planted/.test(e));
    check(!real.length, 'page errors: ' + real.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Back does not lead back:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: after a real version update Back names the word and opens the same box, cursor and unsaved words included; old steps still open, and a fault on the way never takes Back away');
})().catch((e) => { console.error(e); process.exit(1); });

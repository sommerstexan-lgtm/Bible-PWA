// Check: every floating "Back to …" button (back-pill.js, v8.52.0) has the way back and a ✕.
//  0. None is made by hand. 1. A General note's passage: ✕ puts it away for good, you stay where you were; the button still
//     goes back when tapped. 2. The narrator bar does not lie under it. 3. A long name, on a phone too: all on the screen, ✕ big
//     enough. 4. A box's "whole page" button, and Teaching point's: ✕ keeps the screen, the writing and the way in.
//
// Needs Playwright with Chromium. Run:  node checks/back-pill-browser.js   (exit code 1 when wrong)
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const bad = [];
const check = (cond, wrong) => { if (!cond) bad.push(wrong); };
{
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  check(!/className = '[^']*(read-back|land-back|reader-back|tp-return)/.test(app), '0: a floating Back button made by hand, without backPill: it has no ✕');
  check((app.match(/backPill\(\{/g) || []).length >= 4, '0: a floating Back button no longer comes from backPill');
}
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
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    const windows = () => p.evaluate(() => [...document.querySelectorAll('body > .overlay')].filter((o) => o.getClientRects().length).length);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });
      await start();
      if (await p.evaluate(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    const pill = () => p.evaluate(() => { const b = document.querySelector('.back-pill'); if (!b || !b.getClientRects().length) return null; const r = b.getBoundingClientRect(), x = b.querySelector('.back-pill-x').getBoundingClientRect(), n = document.getElementById('narr-bar');
      const on = (e) => { const q = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); };
      return { text: b.querySelector('.back-pill-go').textContent, in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, bottom: r.bottom, x: Math.min(x.width, x.height), free: on(b.querySelector('.back-pill-go')) && on(b.querySelector('.back-pill-x')), cut: b.querySelector('.back-pill-go').scrollWidth > b.querySelector('.back-pill-go').clientWidth + 1,
        narr: n && !n.hidden && n.getClientRects().length ? n.getBoundingClientRect().top : 0 }; });
    const where = () => p.evaluate(() => document.getElementById('header-title').textContent.trim() + ' @' + Math.round(document.getElementById('main').scrollTop));
    const shut = async () => { await p.locator('.back-pill-x').click(); await p.waitForTimeout(400); };
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/pill-' + n + '.png' }); };
    const T = 'Psalms 91 Protection From Satan - Daily Read';
    await p.evaluate(async (T) => { const st = await import('/storage.js'); await st.saveGeneralNote({ title: T, text: 'My words on this psalm.', category: '' }); }, T);
    const read = async () => { // the note, then 📖 Read
      await tap('general-notes'); await until(() => !!document.querySelector('.gn-list-panel #gn-list'), 10000); await p.waitForTimeout(600);
      await p.locator('#gn-list').getByText('Protection From Satan').first().click();
      const ok = await until(() => [...document.querySelectorAll('.gn-editor-overlay button')].some((b) => b.getClientRects().length && /^📖 Read Psalm/.test(b.textContent.trim())), 10000);
      check(ok, '1: the note has no 📖 Read button'); if (!ok) return;
      await p.evaluate(() => [...document.querySelectorAll('.gn-editor-overlay button')].find((b) => b.getClientRects().length && /^📖 Read Psalm/.test(b.textContent.trim())).click());
      await until(() => !!document.querySelector('.back-pill'), 10000); await p.waitForTimeout(900);
    };
    // 1
    await read();
    let s = await pill();
    check(s && s.text === '← Back to the note: ' + T && s.in && s.free, '1: no button back to the note, or not free: ' + JSON.stringify(s));
    await p.evaluate(() => { document.getElementById('main').scrollTop = 300; }); await p.waitForTimeout(300);
    const at = await where(); await shut();
    check(!(await pill()), '1: ✕ does not close it'); check(await where() === at, '1: ✕ moved you: ' + at + ' then ' + await where());
    check(!(await windows()), '1: ✕ opened something'); await p.waitForTimeout(1500); check(!(await pill()), '1: it came back by itself');
    await p.evaluate(() => document.getElementById('btn-next') && document.getElementById('btn-next').click()); await p.waitForTimeout(600); check(!(await pill()), '1: it came back in the next chapter');
    await read(); await p.locator('.back-pill-go').click();
    check(await until(() => [...document.querySelectorAll('.overlay textarea, .overlay')].some((e) => /My words on this psalm/.test(e.value || e.innerText || '')), 10000), '1: the button does not go back to the note'); check(!(await pill()), '1: still there after going back');
    await start();
    // 2 and 3
    await read(); await p.evaluate(() => document.getElementById('btn-listen').click());
    check(await until(() => { const b = document.getElementById('narr-bar'); return b && !b.hidden && b.getClientRects().length; }, 10000), '2: the narrator bar did not open'); await p.waitForTimeout(600);
    for (const [n, w, h] of [['pc', 1366, 700], ['tablet', 800, 1000], ['phone', 360, 740]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); s = await pill();
      check(s && s.narr && s.bottom <= s.narr, '2 ' + n + ': it lies over the narrator bar: ' + JSON.stringify(s));
      check(s && s.in && s.free && !s.cut, '3 ' + n + ': not all on the screen: ' + JSON.stringify(s)); check(s && s.x >= 44, '3 ' + n + ': ✕ is too small to tap: ' + (s && s.x));
      await shot(n);
    }
    await shut(); check(!(await pill()), '2: ✕ does not close it over the narrator'); await p.setViewportSize({ width: 1366, height: 700 });
    // 4
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); }); await start();
    await tap('chapter-study'); await until(() => !!document.querySelector('#cs-tp-btn'), 15000); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#cs-tp-btn').click()); await until(() => !!document.querySelector('.tf-full'), 10000); await p.evaluate(() => document.querySelector('.tf-full').click()); await until(() => !!document.querySelector('.tp-overlay .wsg-min')); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('.tp-overlay .wsg-min').click()); await p.waitForTimeout(400); s = await pill();
    check(s && /Back to Teaching point/.test(s.text) && s.in && s.free, '4: no way back to a minimized Teaching point: ' + JSON.stringify(s)); await shot('tp'); await shut();
    check(!(await pill()) && await p.evaluate(() => !!document.querySelector('#cs-tp-btn').getClientRects().length), '4: ✕ at Teaching point closed more than the button');
    await p.evaluate(() => document.querySelector('#cs-tp-btn').click()); await until(() => !!document.querySelector('.tf-full'), 10000); await p.evaluate(() => document.querySelector('.tf-full').click()); check(await until(() => { const o = document.querySelector('.tp-overlay:not(.is-minimized)'); return !!o && !!o.getClientRects().length; }), '4: Teaching point does not open again after ✕');
    await p.evaluate(() => document.querySelector('.tp-overlay .gdc-close').click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('#cs-stw-btn').click()); await p.waitForTimeout(1200);
    const goAt = `[...document.querySelectorAll('.stw-go')].find((b) => /Main point|In one sentence|sentence/i.test((b.closest('li, .stw-row, .stw-item, div') || b).textContent))`;
    const go = await until('!!' + goAt, 8000); if (go) await p.evaluate(goAt + '.click()');
    check(go, '4: Still to write has no Go button');
    if (go && await until(() => !!document.querySelector('.cs-focus-all'), 10000)) {
      await p.evaluate(() => { const t = document.querySelector('#cs-body textarea.cs-struct-answer:focus') || [...document.querySelectorAll('#cs-body textarea')].find((x) => x.getClientRects().length); t.focus(); t.value = 'Words being typed'; t.dispatchEvent(new Event('input', { bubbles: true })); window._t = t; });
      await p.evaluate(() => document.querySelector('.cs-focus-all').click()); await p.waitForTimeout(500); s = await pill();
      check(s && s.in && s.free, '4: no way back once the whole page shows: ' + JSON.stringify(s)); await shot('box');
      await p.evaluate(() => window._t.focus()); await shut();
      check(!(await pill()) && await p.evaluate(() => window._t.isConnected && window._t.value === 'Words being typed' && document.activeElement === window._t && !!window._t.getClientRects().length), '4: ✕ at a box lost the words, the cursor or the page');
    } else check(false, '4: Still to write did not open a box alone');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Floating Back buttons:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every floating Back button goes back, closes with ✕ without touching anything else, and stays off the narrator bar');
})().catch((e) => { console.error(e); process.exit(1); });

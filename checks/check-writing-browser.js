// Check: Check your writing keeps its list while you fix (v8.43.13).
//  1. A small thing fixed: Small things stays open, the list stays where it was, that line is gone, one less.
//  2. Every fix is kept, also two in one box. 3. Fix it in its box, and back: the same place.
//  4. Fix all: nothing small left, every note right; Undo puts them back.
//
// Needs Playwright with Chromium. Run:  node checks/check-writing-browser.js   (exit code 1 when wrong)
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
    // Notes with short verses in many boxes.
    const N = 12;
    await p.evaluate(async (N) => { const st = await import('/storage.js');
      const r = await st.getLiteraryStructureUser('ezr.4'); const s = r.structure;
      const W = ['bread', 'water', 'stone', 'timber', 'silver', 'gold', 'wheat', 'salt', 'wine', 'oil', 'peace', 'joy']; // no two boxes alike
      let n = 0; s.elements.forEach((e, i) => { e.answers = (e.answers || []).slice(); while (e.answers.length < 5) e.answers.push(''); for (let k = 0; k < 2 && n < N; k++) { n++; e.answers[k + 1] = 'The writer of part ' + (i + 1) + ' in place ' + (k + 1) + ' says it here (v' + (i + 1) + '). Then ' + W[n - 1] + ' is said once more there (v' + (i + 2) + '), “in the days of Artaxerxes” (Ezra 4:7).'; } });
      await st.saveLiteraryStructure('ezr.4', r.outlineText, s); }, N);
    await start();
    await tap('check-writing');
    check(await until(() => !!document.querySelector('.rc-overlay .rc-tips'), 20000), 'no Small things to tidy: ' + await p.evaluate(() => (document.querySelector('.rc-overlay') || {}).innerText));
    await p.evaluate(() => { document.querySelector('.rc-tips').open = true; });
    const see = () => p.evaluate(() => { const o = document.querySelector('.rc-overlay'); const b = o && o.querySelector('.gdc-body'); const t = o && o.querySelector('.rc-tips'); return { n: o ? o.querySelectorAll('.rc-tips .rc-fix-here').length : -1, open: !!(t && t.open), top: b ? Math.round(b.scrollTop) : -1 }; });
    const settled = (n) => until(`(() => { const o = document.querySelector('.rc-overlay'); return !!o && !o.querySelector('.gdc-body').inert && !o.querySelector('.rc-busy') && o.querySelectorAll('.rc-tips .rc-fix-here').length === ${n}; })()`, 15000);
    const first = await see();
    check(first.n >= 2 * N, 'only ' + first.n + ' small things were found');
    // 1, 2: the two in a box in the middle
    let left = first.n;
    for (let i = 0; i < 2; i++) {
      const before = await p.evaluate(() => { const b = [...document.querySelectorAll('.rc-tips .rc-box')][5]; const f = b.querySelector('.rc-fix-here'); f.scrollIntoView({ block: 'center' }); return { top: Math.round(document.querySelector('.rc-overlay .gdc-body').scrollTop), t: Date.now() }; });
      await p.evaluate(() => [...document.querySelectorAll('.rc-tips .rc-box')][5].querySelector('.rc-fix-here').click());
      left--;
      check(await settled(left), '1: the line fixed is not off the list: ' + JSON.stringify(await see()) + ', not ' + left);
      const a = await see();
      check(a.open, '1: Small things was folded by a fix');
      check(Math.abs(a.top - before.top) < 260 && a.top > 100, '1: the list moved from ' + before.top + ' to ' + a.top);
    }
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/tidy.png' });
    // 3
    const was = await p.evaluate(() => { const b = [...document.querySelectorAll('.rc-tips .rc-box')][7]; b.scrollIntoView({ block: 'center' }); const t = Math.round(document.querySelector('.rc-overlay .gdc-body').scrollTop); b.querySelector('.rc-open').click(); return t; });
    check(await until(() => !document.querySelector('.rc-overlay') && [...document.querySelectorAll('button')].some((b) => b.getClientRects().length && /Back to Check your writing/.test(b.textContent))), '3: no way back from the box');
    await p.waitForTimeout(1200);
    await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length && /Back to Check your writing/.test(b.textContent)).pop().click());
    check(await settled(left), '3: the list did not come back'); await p.waitForTimeout(300);
    const b3 = await see(); check(b3.open && Math.abs(b3.top - was) < 60, '3: back at another place: ' + JSON.stringify(b3) + ', not ' + was);
    // 4
    const notes = () => p.evaluate(async () => { const st = await import('/storage.js'); return JSON.stringify((await st.getLiteraryStructureUser('ezr.4')).structure.elements.map((e) => e.answers)); });
    await p.evaluate(() => document.querySelector('.rc-all').click());
    check(await until(() => !!document.querySelector('.rc-undo-all'), 20000), '4: Fix all did not finish');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/tidy-all.png' });
    check((await see()).n === 0, '4: small things left after Fix all: ' + (await see()).n);
    await p.waitForTimeout(1500);
    let all = await notes();
    check(!/\(v\d/.test(all) && (all.match(/\(Ezra 4:\d+\)/g) || []).length === 3 * N && /\(Ezra 4:3\)\. Then \w+ is said once more there \(Ezra 4:4\),/.test(all), '4: the notes are not right: ' + all.slice(0, 600));
    await p.evaluate(() => document.querySelector('.rc-undo-all').click());
    check(await settled(left), '4: Undo did not put them back: ' + JSON.stringify(await see())); await p.waitForTimeout(1500);
    all = await notes(); check((all.match(/\(v\d+\)/g) || []).length === 2 * N - 2, '4: after Undo the notes are not as they were');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Check your writing:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: a fix leaves the list open and in place, one line shorter; back from a box is the same place; Fix all writes every short verse out and can be undone');
})().catch((e) => { console.error(e); process.exit(1); });

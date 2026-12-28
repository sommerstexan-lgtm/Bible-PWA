// Check: a mistake shows under the box while you write, not hours later in Check your writing (v8.54.0).
// Typed letter by letter in Word study: each kind is shown with its fix, a right sentence is never interrupted, no more than three small
// things at once, "It is right" holds, and the question about meaning is copied with the box's verses.
//
// Needs Playwright with Chromium. Run:  node checks/live-slips-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.route('https://claude.ai/**', (r) => r.fulfill({ body: 'stand-in' }));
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
    const open = async () => {
      await tap('word-study'); await until(() => !!document.querySelector('.wsg-word .wsg-head')); await p.waitForTimeout(500);
      await p.evaluate(() => { if (!document.querySelector('.wsg-ed-body')) [...document.querySelectorAll('.wsg-word')].pop().querySelector('.wsg-head').click(); });
      await until(() => !!document.querySelector('.wsg-ed-body textarea.ws-ed-why'));
      return p.locator('.wsg-ed-body textarea.ws-ed-why').last();
    };
    const at = (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((x) => x.getClientRects().length).map((x) => x.textContent), sel);
    const warn = () => at('.rc-strip .rc-issue p:first-child');
    const says = async (re, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if ((await warn()).some((x) => re.test(x))) return true; await p.waitForTimeout(150); } return false; };
    let box = await open(); await box.click(); await box.fill('');
    const clear = async () => { await box.click(); await box.fill(''); await p.waitForTimeout(1000); };
    // 1. Typed by hand (examples made up), each mistake is shown under the box with nothing tapped; the fix puts it right and the line goes.
    const CASES = [
      ['They wrote "Esarhaddon king of Assur, which brought us up hither". ', /no verse is named/, /hither" \(Ezra 4:2\)/],
      ['They said "we seek your God (Ezra 4:3) as ye do" (Ezra 4:2). ', /inside this quotation/, /"we seek your God as ye do" \(Ezra 4:2\)/],
      ['The enemies had more then the people had. ', /more than/, /more than the people/],
      ['We hear that Era told the people to wait. ', /did you mean Ezra/, /that Ezra told/],
      ['They carried a large of amount of silver. ', /too many/, /a large amount of silver/],
      ['He said "which brought us up hither. ', /never closed/, /"which brought us up hither"/]
    ];
    for (const [t, why, after] of CASES) {
      await clear(); await p.keyboard.type(t, { delay: 12 });
      check(await says(why), 'not shown while writing: ' + t + '| shown: ' + (await warn()).join(' / '));
      const n = (await warn()).findIndex((x) => why.test(x));
      if (n < 0) continue;
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/live-' + CASES.findIndex((c) => c[0] === t) + '.png' });
      await p.locator('.rc-strip .rc-issue:visible').nth(n).locator('.rc-fix').first().click(); await p.waitForTimeout(700);
      check(after.test(await box.inputValue()), 'the fix makes: ' + await box.inputValue());
      check(!(await warn()).some((x) => why.test(x)), 'fixed, but still shown: ' + t);
    }
    // 2. Nothing is said of a sentence while it is being written
    await clear(); const early = [];
    for (const w of 'They wrote "Esarhaddon king of Assur, which brought us up hither" (Ezra 4:2)'.split(' ')) { await p.keyboard.type(w + ' ', { delay: 25 }); await p.waitForTimeout(750); early.push(...await warn()); }
    check(!early.length, 'interrupted in the middle of a right sentence: ' + [...new Set(early)].join(' / '));
    // 3. Three small things at most, the rest one tap away; nothing lies over them
    await clear(); await box.fill('i saw it. i heard it. i knew it. i wrote it. i kept it. '); await p.waitForTimeout(3200);
    check((await warn()).length === 3, 'not three small things but ' + (await warn()).length);
    await p.locator('.rc-strip .rc-fix:visible').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    const over = await p.evaluate(() => { const b = [...document.querySelectorAll('.rc-strip button')].filter((x) => x.getClientRects().length); return b.filter((x) => { const r = x.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h && (h.closest('.wc-float') || h.closest('.fv-float') || h.closest('.ask-float')); }).map((x) => x.textContent); });
    check(!over.length, 'a button of the box lies over: ' + over.join(', '));
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/live-three.png' });
    await p.locator('.rc-strip .rc-all:visible').click(); await p.waitForTimeout(400);
    check((await warn()).length === 6, 'Show more shows ' + (await warn()).length + ' of 6');
    // 4. "It is right" takes a small thing off, off the button's count too, and for good
    await clear(); await p.keyboard.type('They wrote "Esarhaddon king of Assur, which brought us up hither". ', { delay: 12 }); await says(/no verse is named/);
    await p.locator('.rc-strip .rc-right:visible').first().click(); await p.waitForTimeout(600); await p.keyboard.type('So. '); await p.waitForTimeout(3200);
    check(!(await warn()).length, '“It is right” did not hold: ' + (await warn()).join(' / '));
    check(!/to look at/.test((await at('.wc-float')).join()), 'the button still counts what was settled: ' + (await at('.wc-float')).join());
    // 5. The question about meaning holds the box and its verses, and is copied before the page opens
    await clear(); await p.keyboard.type('The adversaries wanted to build with the people of God but their offer was not a true one at all. ', { delay: 5 }); await p.waitForTimeout(1200);
    await p.evaluate(() => document.querySelector('.wc-float').click()); await p.waitForTimeout(600);
    const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), p.locator('.wc-pop [data-gc="mean"]').click()]);
    check(!!pop && /^https:\/\/claude\.ai\/new$/.test(pop.url()), 'Claude did not open, or the address holds more than it should: ' + (pop && pop.url()));
    if (pop) await pop.close();
    await p.bringToFront(); const q = await p.evaluate(() => navigator.clipboard.readText());
    check(/The adversaries wanted to build/.test(q) && /THE VERSES \(KJV\)\n4:\d+ /.test(q) && /do not say/.test(q), 'the question copied is: ' + q.slice(0, 300));
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('While you write:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: mistakes show under the box as they are written, each with its fix, and a right sentence is never interrupted');
})().catch((e) => { console.error(e); process.exit(1); });

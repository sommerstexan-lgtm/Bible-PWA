// Check: ☀ Daily listening (daily-listen.js, v8.53.0).
//  1. From the clock row: chapters, a verse and a range are added, a wrong or double one is not. 2. One tap reads the ticked ones in
//     their order, in text order whatever the Order setting; the verse read is lit and on the screen; your chapter never moves.
//  3. A verse tapped is read from there; closing goes on reading, and Daily shows the words again. 4. Order, ticks, taking off with Undo;
//     all kept after a restart and in a backup. 5. From a verse's Tools. 6. On any screen size nothing runs off, buttons can be tapped.
//
// Needs Playwright with Chromium. Run:  node checks/daily-browser.js   (exit code 1 when wrong)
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
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', '1'); localStorage.setItem('kjv-narrator-voice', 'Test voice'); localStorage.setItem('kjv-narrator-order', 'structure'); } } catch (_) {}
      const v = { name: 'Test voice', lang: 'en-US', localService: true, default: true }; window._heard = []; window._ms = 250; let cur = null; // a voice of our own: says nothing, and tells what it was given
      const syn = { speaking: false, pending: false, paused: false, getVoices: () => [v], addEventListener() {}, removeEventListener() {}, pause() {}, resume() {},
        speak(u) { window._heard.push(u.text); syn.speaking = true; const me = cur = setTimeout(() => { if (cur !== me) return; syn.speaking = false; if (u.onend) u.onend({}); }, window._ms); }, cancel() { clearTimeout(cur); cur = null; syn.speaking = false; } };
      Object.defineProperty(window, 'speechSynthesis', { get: () => syn, configurable: true });
      window.SpeechSynthesisUtterance = function (t) { this.text = t; }; }); // its own check: keyverse-browser.js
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
    const q = (f, a) => p.evaluate(f, a);
    const sun = async () => { await q(() => document.querySelector('.tb-daily').click()); await p.waitForTimeout(350); };
    const rows = () => q(() => [...document.querySelectorAll('.daily-list li')].map((l) => (l.querySelector('input').checked ? '' : '-') + l.querySelector('label span').textContent));
    const put = async (t, press = true) => { await p.locator('#daily-in').fill(t); const s = await q(() => ({ off: document.querySelector('.daily-put').disabled, see: document.querySelector('.daily-see').textContent })); if (press && !s.off) await p.locator('.daily-put').click(); await p.waitForTimeout(150); return s; };
    const row = (n, d) => p.locator('.daily-list li').nth(n).locator('[data-d="' + d + '"]').click();
    const where = () => q(() => document.getElementById('header-title').textContent.trim() + ' @' + Math.round(document.getElementById('main').scrollTop) + ' ' + ((document.getElementById('sb-back-top') || {}).textContent || ''));
    const now = () => q(() => { const e = document.querySelectorAll('.daily-now'); if (e.length !== 1) return { n: e.length }; const r = e[0].getBoundingClientRect(), b = document.querySelector('.daily-body').getBoundingClientRect(); return { n: 1, key: e[0].dataset.vkey, on: r.top >= b.top - 2 && r.top < b.bottom - 20 }; });
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/daily-' + n + '.png' }); };
    await q(() => { document.getElementById('main').scrollTop = 400; }); await p.waitForTimeout(400);
    const home = await where();
    // 1
    await sun(); check(await q(() => /Nothing here yet/.test(document.querySelector('.daily-body').textContent) && document.getElementById('daily-in').value === 'Ezra 4'), '1: an empty list does not offer the chapter you are in');
    await put('ps 91'); await put('John 3:16'); await put('Prov 3:5-6'); check((await rows()).join('|') === 'Psalms 91|John 3:16|Proverbs 3:5–6', '1: not added as typed: ' + await rows());
    let s = await put('Ps 91'); check(s.off && /already/.test(s.see), '1: the same one twice: ' + JSON.stringify(s));
    s = await put('hello there'); check(s.off && /Not a chapter/.test(s.see), '1: words that are no verse: ' + JSON.stringify(s));
    s = await put('Ps 23:40'); check(s.off && /There is no/.test(s.see), '1: a verse that does not exist: ' + JSON.stringify(s));
    await p.locator('#daily-in').fill('ps 23'); await p.locator('.daily-f').selectOption('2'); await p.locator('.daily-t').selectOption('4');
    check(await q(() => document.getElementById('daily-in').value) === 'Psalms 23:2-4', '1: choosing the verses: ' + await q(() => document.getElementById('daily-in').value)); await p.locator('.daily-put').click(); await p.waitForTimeout(150);
    check((await rows()).join('|') === 'Psalms 91|John 3:16|Proverbs 3:5–6|Psalms 23:2–4', '1: a range chosen is not added: ' + await rows());
    await put('Ruth; Ps 1'); check((await rows()).slice(4).join('|') === 'Ruth|Psalms 1', '1: a whole book, or two at once: ' + await rows()); await row(5, 'out'); await row(4, 'out');
    // 4: order, ticks, off and back
    await row(3, 'up'); await row(2, 'up'); check((await rows()).join('|') === 'Psalms 91|Psalms 23:2–4|John 3:16|Proverbs 3:5–6', '4: the order: ' + await rows());
    await row(3, 'out'); check((await rows()).length === 3, '4: ✕ does not take it off'); await p.locator('.daily-undo').click(); await p.waitForTimeout(150); check((await rows()).join('|') === 'Psalms 91|Psalms 23:2–4|John 3:16|Proverbs 3:5–6', '4: Undo: ' + await rows());
    await p.locator('.daily-list input').nth(0).uncheck(); await p.waitForTimeout(150); check(/Listen to 3 of 4/.test(await q(() => document.querySelector('.daily-go').textContent)), '4: the button does not say how many'); await shot('list');
    // 2
    await q(() => { window._heard = []; }); await p.locator('.daily-go').click();
    const seen = []; let off = 0;
    for (let i = 0; i < 80; i++) { const n = await now(); if (n.n > 1) off++; if (n.n === 1 && seen[seen.length - 1] !== n.key) { seen.push(n.key); await p.waitForTimeout(60); } if (await q(() => /Hear it again/.test((document.querySelector('.daily-pp') || {}).textContent || ''))) break; await p.waitForTimeout(60); }
    check(seen.join(' ') === 'psa.23.2 psa.23.3 psa.23.4 jhn.3.16 pro.3.5 pro.3.6' || seen.length === 6 && /23\.2 .*23\.3 .*23\.4 .*3\.16 .*3\.5 .*3\.6$/.test(seen.join(' ')), '2: not lit one after another: ' + seen); check(!off, '2: two verses lit at once');
    const heard = await q(() => window._heard.join(' ¦ ')); check(/green pastures/.test(heard) && /God so loved the world/.test(heard) && /Trust in the Lord/i.test(heard) && !/secret place/.test(heard), '2: what was read: ' + heard.slice(0, 300));
    check(await q(() => document.getElementById('narr-continue').hidden), '2: it offers to go on into another chapter'); check(await where() === home, '2: your place moved: ' + home + ' then ' + await where());
    // a chapter with an outline of yours, in structure order everywhere else
    await p.locator('.daily-edit').click(); await put('Ezra 4'); await q(() => { window._heard = []; window._ms = 40; }); await row(4, 'one'); const nums = []; let lost = 0;
    for (let i = 0; i < 200; i++) { const n = await now(); if (n.n === 1) { const v = Number(n.key.split('.')[2]); if (nums[nums.length - 1] !== v) nums.push(v); } if (await q(() => /Hear it again/.test(document.querySelector('.daily-pp').textContent))) break; await p.waitForTimeout(25); }
    check(nums.length > 12 && nums.every((x, i) => !i || x > nums[i - 1]), '2: not in the order of the text: ' + nums);
    check(await q(() => { const t = window._heard.filter((x) => !/^Ezra/.test(x)); const v = [...document.querySelectorAll('.daily-v')].map((e) => e.textContent.replace(/^\s*\d+\s*/, '').slice(0, 12)); return t.length === v.length; }), '2: the verses heard are not the verses shown');
    // 3
    await q(() => { window._ms = 700; }); await p.locator('.daily-v').nth(14).click(); await p.waitForTimeout(500); let n = await now(); for (let i = 0; i < 12 && !n.on; i++) { await p.waitForTimeout(60); n = await now(); } check(n.n === 1 && /\.(15|16)$/.test(n.key) && n.on, '3: a verse tapped after the end: ' + JSON.stringify(n));
    await p.locator('.daily-v[data-u="19"]').click(); await p.waitForTimeout(900); n = await now(); check(n.n === 1 && /\.(20|21)$/.test(n.key) && n.on, '3: a verse tapped while reading: ' + JSON.stringify(n));
    await p.locator('.daily-pp').click(); await p.waitForTimeout(200); check(/Go on/.test(await q(() => document.querySelector('.daily-pp').textContent)), '3: Pause'); const at = (await now()).key; await p.waitForTimeout(900); check((await now()).key === at, '3: it read on while paused'); await shot('read');
    await p.locator('.daily-pp').click(); await p.waitForTimeout(200); await p.locator('.daily-overlay .search-close').click(); const h0 = await q(() => window._heard.length); await p.waitForTimeout(1600); check(await q(() => window._heard.length) > h0, '3: closing stopped the reading');
    await sun(); n = await now(); check(n.n === 1 && n.on, '3: Daily does not show the words being read: ' + JSON.stringify(n)); await q(() => document.getElementById('narr-stop').click()); await p.waitForTimeout(200); check((await now()).n === 0 && /▶ Listen/.test(await q(() => document.querySelector('.daily-pp').textContent)), '3: stopped, and still lit');
    await p.locator('.daily-overlay .search-close').click(); check(await where() === home, '3: your place moved: ' + await where());
    // 4: a restart, a backup
    await start(); await sun(); check((await rows()).join('|') === '-Psalms 91|Psalms 23:2–4|John 3:16|Proverbs 3:5–6|Ezra 4', '4: not kept after a restart: ' + await rows());
    check(await q(async () => { const st = await import('/storage.js'); const b = await st.exportAllData(); const was = localStorage.getItem('kjv-daily-listen'); localStorage.removeItem('kjv-daily-listen'); await st.importAllData({ format: b.format, version: b.version, localStore: { 'kjv-daily-listen': b.localStore['kjv-daily-listen'] } }); return !!was && localStorage.getItem('kjv-daily-listen') === was; }), '4: not in the backup');
    await p.locator('.daily-overlay .search-close').click();
    // 5
    await q(() => { const v = [...document.querySelectorAll('.verse')].find((x) => /\.4\.3$/.test(x.dataset.key)); v.querySelector('[data-act="tools"]').click(); }); await p.waitForTimeout(400);
    await q(() => { const v = [...document.querySelectorAll('.verse')].find((x) => /\.4\.3$/.test(x.dataset.key)); v.querySelector('[data-act="daily"]').click(); }); await p.waitForTimeout(400);
    check(await q(() => document.getElementById('daily-in').value === 'Ezra 4:3' && document.activeElement.id === 'daily-in' && document.querySelector('.daily-f').value === '3'), '5: Tools does not offer the verse');
    await p.locator('.daily-t').selectOption('5'); await p.locator('.daily-put').click(); await p.waitForTimeout(200); check((await rows()).pop() === 'Ezra 4:3–5', '5: a range from Tools: ' + await rows());
    // 6
    for (const [nm, w, h] of [['pc', 1366, 768], ['tablet', 800, 1000], ['phone', 390, 780], ['small', 360, 640]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400);
      const r = await q(() => { const o = [...document.querySelectorAll('.daily-overlay button, .daily-overlay input, .daily-overlay select, .daily-overlay h2')].filter((e) => e.getClientRects().length).map((e) => [e, e.getBoundingClientRect()]); const sun = document.querySelector('.tb-daily').getBoundingClientRect();
        return { off: o.filter(([, b]) => b.left < 0 || b.right > innerWidth + 1).map(([e]) => e.className || e.id || e.tagName), small: o.filter(([e, b]) => e.tagName === 'BUTTON' && Math.min(b.width, b.height) < 40).map(([e]) => e.className + e.textContent), sun: sun.left >= 0 && sun.right <= innerWidth && sun.width >= 28 && sun.height >= 30, bar: document.getElementById('time-bar').scrollWidth - innerWidth }; });
      check(!r.off.length, '6 ' + nm + ': off the screen: ' + r.off); check(!r.small.length, '6 ' + nm + ': too small to tap: ' + r.small); check(r.sun, '6 ' + nm + ': ☀ is not on the screen'); check(r.bar <= 1, '6 ' + nm + ': the clock row runs off by ' + r.bar); await shot(nm);
    }
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Daily listening:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: your daily readings are kept, read in order with the verse lit on the screen, and your place never moves');
})().catch((e) => { console.error(e); process.exit(1); });

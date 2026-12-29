// Check: 💬 Ask Claude is on every box that asks for commentary, empty ones too (v8.55.0).
// "How they correspond" stood empty, he could not write it, and the box had no way to ask for help. What is copied must hold the box's
// question, its own verses by section, and what he wrote; the address opened must hold nothing.
//
// Needs Playwright with Chromium. Run:  node checks/ask-claude-browser.js   (exit code 1 when wrong)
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
    const say = (q) => p.evaluate((q) => { const x = document.querySelector(q); return !x || x.hidden || !x.getClientRects().length ? '' : x.textContent + '|' + [x.getBoundingClientRect()].map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round).join()).join(); }, q);
    // Tap 💬 on a box: what was copied, and where it went.
    const ask = async (sel) => {
      const b = p.locator(sel).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await p.waitForTimeout(500);
      if (!(await say('.ask-float'))) { check(false, 'no 💬 Ask Claude on ' + sel); return ''; }
      const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), p.locator('.ask-float').click()]);
      check(!!pop && /^https:\/\/claude\.ai\/new$/.test(pop.url()), sel + ': Claude did not open, or the address holds more than it should: ' + (pop && pop.url()));
      if (pop) await pop.close();
      await p.bringToFront(); return p.evaluate(() => navigator.clipboard.readText());
    };
    const has = (q, re, what) => check(re.test(q), what + ': ' + q.slice(0, 700));
    const show = () => p.evaluate(() => { document.querySelectorAll('#cs-body details').forEach((d) => { d.open = true; }); document.querySelectorAll('#cs-body .cs-gated').forEach((w) => { w.classList.remove('cs-gated'); const n = w.querySelector('.cs-gate-note'); if (n) n.remove(); }); });
    await tap('chapter-study'); await until(() => !!document.querySelector('#cs-body')); await p.waitForTimeout(800);
    await p.evaluate(() => { const s = document.getElementById('cs-view-select'); s.value = 'structure'; s.dispatchEvent(new Event('change')); });
    await until(() => !!document.querySelector('#cs-body .cs-struct-answer')); await p.waitForTimeout(800); await show();
    // 1. "How they correspond", empty: the button is there at once, and asks for a first draft with both sides' verses, each under its letter
    const pair = '#cs-body textarea[data-kind="group"][data-gi="0"][data-pi="0"]';
    let q = await ask(pair);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/ask-pair.png' });
    has(q, /WHAT THE BOX ASKS\nHow they correspond — what do these sections share\?/, '1: the question is not in it');
    has(q, /I could not write this one/, '1: an empty box does not ask for a draft');
    has(q, /\nA\nEzra 4:1 [\s\S]*Ezra 4:3 [\s\S]*\n\nA′\nEzra 4:24 /, '1: the two sides are not under their letters');
    check(!/Ezra 4:4 /.test(q) && !/REST OF THE CHAPTER/.test(q), '1: verses the box is not about are sent');
    // 2. The same box, written: his words, to be corrected
    await p.locator(pair).fill('Both speak of the house of God and a king of Persia.');
    q = await ask(pair); has(q, /WHAT I WROTE\nBoth speak of the house of God and a king of Persia\./, '2: his words are not in it'); has(q, /note corrected/, '2: it does not ask for a corrected note');
    check((await p.locator(pair).inputValue()) === 'Both speak of the house of God and a king of Persia.', '2: asking changed the box');
    // 3. Toward the center needs the center
    q = await ask('#cs-body textarea[data-kind="group"][data-gi="0"][data-pi="2"]'); has(q, /REST OF THE CHAPTER \(KJV\)\nEzra 4:4 [\s\S]*Ezra 4:12 /, '3: the center is not sent');
    // 4. Every box of the literary structure has it, each with its own question
    const n = await p.evaluate(() => document.querySelectorAll('#cs-body textarea.cs-struct-answer').length); let without = 0; const asked = new Set();
    for (let i = 0; i < n; i++) { const b = p.locator('#cs-body textarea.cs-struct-answer').nth(i); if (!(await b.isVisible())) continue; await b.click(); await p.waitForTimeout(160); if (!(await say('.ask-float'))) without++; asked.add(await b.getAttribute('data-kind')); }
    check(n > 10 && !without && asked.has('el') && asked.has('group'), '4: ' + without + ' of ' + n + ' boxes have no 💬 (' + [...asked] + ')');
    // 5. On a phone the three buttons stand side by side, on the screen and off his words
    for (const [w, h] of [[390, 760], [360, 640], [1366, 700]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await p.locator(pair).scrollIntoViewIfNeeded(); await p.locator(pair).click(); await p.waitForTimeout(700);
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/ask-' + w + '.png' });
      const r = await p.evaluate((s) => { const b = (x) => { const e = document.querySelector(x), c = e.getBoundingClientRect(); return e.hidden ? null : { l: c.left, t: c.top, r: c.right, b: c.bottom }; }; return { a: b('.ask-float'), f: b('.fv-float'), t: b(s), mini: document.querySelector('.ask-float').classList.contains('wc-mini') }; }, pair);
      check(r.a && r.a.l >= 0 && r.a.r <= r.f.l + 1 && r.a.b <= h, '5: at ' + w + ' the buttons are not side by side: ' + JSON.stringify(r));
      check(r.mini || /Claude/.test(await say('.ask-float')), '5: at ' + w + ' the button has no name');
      if (w === 390) check(!r.mini, '5: on a phone 💬 has lost its name');
      check(!r.a || r.a.t >= r.t.b || r.a.b <= r.t.t || r.mini, '5: at ' + w + ' it lies over what he writes');
    }
    // 6. The teaching point and the chapter's point: the whole chapter
    await p.evaluate(() => document.querySelector('#cs-tp-btn').click()); await until(() => !!document.querySelector('.tf-full'), 10000); await p.evaluate(() => document.querySelector('.tf-full').click()); await until(() => !!document.querySelector('.tp-panel')); await p.waitForTimeout(600);
    for (const s of ['.tp-text', '.tp-point']) if (await p.locator(s).first().isVisible().catch(() => false)) { q = await ask(s); has(q, /Ezra 4:1 [\s\S]*Ezra 4:24 /, '6: ' + s + ' does not send the chapter'); }
    // 7. A word's note names the word and its section's verses
    await start(); await tap('word-study'); await until(() => !!document.querySelector('.wsg-word .wsg-head')); await p.waitForTimeout(500);
    await p.evaluate(() => { if (!document.querySelector('.wsg-ed-body')) [...document.querySelectorAll('.wsg-word')].pop().querySelector('.wsg-head').click(); });
    await until(() => !!document.querySelector('.wsg-ed-body textarea.ws-ed-why')); q = await ask('.wsg-ed-body textarea.ws-ed-why:visible');
    has(q, /WHAT THE BOX ASKS\nMy note on the word “[^”]+”: /, '7: the word is not named');
    // 7b. The General Note editor has its own, under the note: the chapter in its title; no chapter, and it says what to do
    await start(); await p.evaluate(async () => { const st = await import('/storage.js'); window._gn = Object.keys(st).filter((k) => /GeneralNote/.test(k)).join(); });
    await tap('general-notes').catch(() => {}); await p.waitForTimeout(800);
    await p.evaluate(() => { const b = [...document.querySelectorAll('.overlay button')].find((x) => /New note|\+ New/i.test(x.textContent) && x.getClientRects().length); if (b) b.click(); });
    if (await until(() => !!document.querySelector('#gn-text'), 6000)) {
      const gn = async (title) => { await p.locator('#gn-title').fill(title); await p.locator('#gn-text').fill('The work of God ceased for a time.'); await p.evaluate(() => navigator.clipboard.writeText('')); const w = ctx.waitForEvent('page', { timeout: 2500 }).catch(() => null); await p.locator('.ask-claude-btn').click(); const pop = await w; if (pop) await pop.close(); await p.bringToFront(); return p.evaluate(() => navigator.clipboard.readText()); };
      q = await gn('Ezra 4 The work ceased'); has(q, /my note on Ezra 4 [\s\S]*The work of God ceased for a time\.[\s\S]*Ezra 4:24 /, '7b: the note is not sent with its chapter');
      check(!(await gn('Thoughts')), '7b: a note with no chapter in its title was sent');
    } else check(false, '7b: the General Note editor did not open');
    // 8. The other addresses in the app ask nothing of a box with no passage: a search or an outline has no 💬
    await start(); await tap('find-verses'); await until(() => !!document.querySelector('#fv-in')); await p.locator('#fv-in').click(); await p.waitForTimeout(400); check(!(await say('.ask-float')), '8: 💬 stands on a search box');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Ask Claude:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every commentary box, written or empty, can be taken to Claude with its question, its verses and his words');
})().catch((e) => { console.error(e); process.exit(1); });

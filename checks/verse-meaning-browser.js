// Check: the Hebrew word over a note writes its meaning into that note (v8.58.0, verse-meaning.js).
//
// Needs Playwright with Chromium. Run:  node checks/verse-meaning-browser.js   (exit code 1 when wrong)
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
      for (const k of ['ezr.10']) { await st.saveLiteraryStructure(k, F.outlineText, F.structure); await st.setKeyWords(k, F.wordStudy.map((w) => Object.assign({}, w, { ck: k }))); }
      await st.saveLastPosition({ bookId: 'ezr', chapter: 10 });
    }, F);

    const start = async () => { await p.goto(U); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const restart = async () => { await p.waitForTimeout(300); await p.reload(); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    const back = () => p.evaluate(() => { const b = document.getElementById('sb-back-top'); return b.getClientRects().length ? b.textContent : ''; });
    const windows = () => p.evaluate(() => [...document.querySelectorAll('body > .overlay')].filter((o) => o.getClientRects().length).length);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 10 }); });
      await start();
      if (await p.evaluate(() => /Ezra 10$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    // His own case: the word was kept as "trespassed" (Ezra 10:2); in 10:10 and 10:19 the KJV has "trespass", another Hebrew word.
    const OLD = '“trespassed” (Hebrew \'ashmah, H819) means here: guiltiness, guilt, offense, sin, wrong-doing. Ezra replies to Shechaniah.';
    const seed = (scope, by) => p.evaluate(async ([scope, by]) => { const st = await import('/storage.js'), stem = (await import('/structure-shape.js')).stem || (await import('/analyze.js')).stem;
      const el = (label, range) => ({ label, range, note: 'x', answers: ['', '', '', '', ''] });
      await st.saveLiteraryStructure('ezr.10', 'A 1-5 x\nX 6-17 x\nA′ 18-44 x', { type: 'concentric', center: 'X', elements: [el('A', '1-5'), el('X', '6-17'), el('A′', '18-44')], groups: [{ labels: ['A', 'A′'], answers: ['', '', ''] }], v: 3 });
      await st.setKeyWords('ezr.10', [{ id: 'ws1', kind: 'ws', text: 'trespassed', stem: stem('trespassed'), ck: 'ezr.10', scope, tag: '', why: '', whyBy: by || {}, split: true, createdAt: '2026-12-28T00:00:00.000Z' }]); }, [scope, by]);
    const openWord = async () => { await start(); await tap('word-study'); await until(() => !!document.querySelector('.wsg-word .wsg-head')); await p.waitForTimeout(900);
      await p.evaluate(() => { if (!document.querySelector('.wsg-ed-body .ws-ed-why')) document.querySelector('.wsg-word .wsg-head').click(); }); await until(() => !!document.querySelector('.wsg-ed-body .vm-chip'), 20000);
      await p.evaluate(() => document.querySelectorAll('.wsg-ed-body details.ws-ed-by').forEach((d) => { d.open = true; })); await p.waitForTimeout(400); };
    const val = (f) => p.evaluate((f) => { const t = document.querySelector('.wsg-ed-body textarea.ws-ed-why[data-f="' + f + '"]'); return t ? t.value : null; }, f);
    const stored = () => p.evaluate(async () => { const e = (await (await import('/storage.js')).getKeyWords('ezr.10'))[0]; return { by: e.whyBy || {}, why: e.why || '' }; });
    const chip = (f) => p.locator('.wsg-ed-body .vm-chip[data-at="s:' + f + '"]').first();
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/vm-' + n + '.png' }); };
    const LINE = /^“trespass” \(Hebrew 'ashmah, H819\) means here: [^.]+\./;

    // 1. Tap the Hebrew word over the X note: this verse, this verse's word, and its meanings
    await seed({ type: 'chapter' }, { X: OLD }); await openWord(); await chip('X').scrollIntoViewIfNeeded(); await shot('chip'); await chip('X').click(); await p.waitForTimeout(400); await shot('card');
    const card = await p.evaluate(() => { const c = document.querySelector('.vm-card'); return c ? { t: c.innerText, n: c.querySelectorAll('.vm-add').length, after: !!c.closest('.ws-ed-sect').querySelector('textarea[data-f="X"]') } : null; });
    check(card && /“trespass” in Ezra 10:10/.test(card.t) && /the X note/.test(card.t) && card.n >= 1 && card.after, '1: the card does not speak of this verse: ' + JSON.stringify(card));
    check(!/In your note/.test(card.t), '1: a line with the wrong word counts as right');
    // 2. One tap: in that note, with the verse's word, over the old line; what he wrote after it stays; saved
    await p.locator('.vm-card .vm-add').first().click(); await p.waitForTimeout(300);
    let v = await val('X'); check(LINE.test(v) && / Ezra replies to Shechaniah\.$/.test(v) && !/trespassed/.test(v) && v.split('means here').length === 2, '2: the X note holds: ' + v);
    check((await val('A')) === '' && (await val('A′')) === '' && (await val('')) === '', '2: another note was written in');
    check(await p.evaluate(() => document.activeElement === document.querySelector('.wsg-ed-body textarea[data-f="X"]')), '2: the cursor is not in the note'); await shot('added');
    await p.waitForTimeout(1200); check(LINE.test((await stored()).by.X || ''), '2: not saved: ' + JSON.stringify(await stored()));
    // 3. The cursor was in another box: still the note under the word; that other box is left alone. The other Hebrew word, in A
    await p.locator('.wsg-ed-body textarea[data-f="A"]').click(); await p.keyboard.type('Mine.'); await chip('A′').click(); await p.locator('.vm-card .vm-add').first().click(); await p.waitForTimeout(300);
    v = await val('A′'); check(LINE.test(v), '3: the A′ note holds: ' + v); check((await val('A')) === 'Mine.', '3: written where the cursor was: ' + await val('A'));
    await chip('A').click(); await p.waitForTimeout(200); await p.locator('.vm-card .vm-add').first().click(); await p.waitForTimeout(300);
    v = await val('A'); check(/“trespassed” \(Hebrew ma`al, H4603\) means here: /.test(v) && /Mine\./.test(v), '3: A has another Hebrew word, and its note holds: ' + v);
    // 3b. Typing, then the word at once: the save that follows (it draws the window again) neither eats the tap nor closes the card
    for (const wait of [0, 300, 900]) { await p.locator('.wsg-ed-body textarea[data-f="A"]').click(); await p.keyboard.type(' x'); await p.waitForTimeout(wait);
      await p.evaluate(() => document.querySelector('.wsg-ed-body .vm-chip[data-at="s:X"]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(80); const r = await chip('X').boundingBox(); await p.mouse.move(r.x + 20, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(250); await p.mouse.up(); await p.waitForTimeout(1500);
      check(await p.evaluate(() => document.querySelectorAll('.vm-card').length === 1), '3b: the card is not there (' + wait + ' ms after typing)');
      await p.locator('.vm-own').click(); await p.keyboard.type('gui'); await p.waitForTimeout(1300); check(await p.evaluate(() => (document.querySelector('.vm-own') || {}).value) === 'gui', '3b: words typed in the card were lost'); await p.locator('.vm-card .ws-ed-lex-x').click(); await p.waitForTimeout(150); }
    // 4. In his own words; and Ctrl+Z takes it out
    await chip('X').click(); await p.locator('.vm-card .vm-own').fill('the guilt of all Israel'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); v = await val('X');
    check(/^“trespass” \(Hebrew 'ashmah, H819\) means here \(in my words\): the guilt of all Israel\. Ezra replies/.test(v), '4: his own words: ' + v);
    await p.keyboard.press('Control+z'); await p.waitForTimeout(200); check(!/in my words/.test(await val('X')) && /Ezra replies/.test(await val('X')), '4: Ctrl+Z does not take it out: ' + await val('X'));
    // 5. The meaning kept with the word, at the top: into the note he names, never "the box you were last in"
    await p.evaluate(() => document.querySelector('.wsg-ed-body .ws-ed-lex[data-at="mean"][data-sid="H819"]').click()); await p.locator('.wsg-ed-body .ws-ed-lex-sense').first().click(); await p.waitForTimeout(700);
    check(!(await p.evaluate(() => !!document.querySelector('.wsg-ed-body .ws-mean-add'))), '5: a button still writes into the last box'); await shot('top');
    const names = await p.evaluate(() => [...document.querySelectorAll('.wsg-ed-body .vm-put')].map((b) => b.dataset.f + ':' + b.textContent)); check(names.length === 3 && /^X:.*the X note/.test(names[0]) && /across the chapter/.test(names[2]), '5: ' + names.join(' | '));
    await p.locator('.wsg-ed-body .vm-put[data-f=""]').click(); await p.waitForTimeout(300); check(LINE.test(await val('')), '5: the chapter note holds: ' + await val(''));
    // 6. A word kept for one section has the button over its one note; a phone holds it
    await seed({ type: 'sect', label: 'X' }); await p.setViewportSize({ width: 390, height: 760 }); await openWord(); await chip('X').click(); await p.waitForTimeout(400); await chip('X').scrollIntoViewIfNeeded(); await shot('phone');
    check(await p.evaluate(() => [...document.querySelectorAll('.vm-card, .vm-card button, .vm-chip')].every((x) => x.getBoundingClientRect().right <= innerWidth + 1)), '6: it does not fit a phone');
    await p.locator('.vm-card .vm-add').first().click(); await p.waitForTimeout(1300); check(LINE.test(await val('')) && LINE.test((await stored()).why), '6: one section: ' + await val(''));
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('A word’s meaning:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: tap the Hebrew word over a note, tap its meaning, and it is in that note, with the verse’s own word, once, and saved');
})().catch((e) => { console.error(e); process.exit(1); });

// Check: the ✓ on Chapter study's Check button (v8.45.0, check-mark.js).
//  1. Nothing written: ✏️ Start writing, to Still to write (or the outline when there is none), never a ✓. 2. Just before Wrap up; after a check it says how many are left, and every
//     one can be settled. 3. All settled: ✓ Checked; ← Back ends in Chapter study.
//  7. A wrong verse: it and the right one are shown to read, the fix beside its verse.
//  4. Remembered over a restart; gone when a word is changed. 5. Each chapter has its own.
//
// Needs Playwright with Chromium. Run:  node checks/check-mark-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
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
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });
      await start();
      if (await p.evaluate(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    // Two boxes written, nothing else: a wrong verse and a point with no scripture in one, a right one in the other.
    const write = (a, b) => p.evaluate(async ([a, b]) => { const st = await import('/storage.js');
      const r = await st.getLiteraryStructureUser('ezr.4'); const s = r.structure;
      s.elements.forEach((e, i) => { e.answers = [i === 0 ? a : i === 1 ? b : '', '', '', '', '']; });
      (s.groups || []).forEach((g) => { g.answers = []; }); s.partAnswers = {}; s.partPairAnswers = {}; delete s.teaching; delete s.teachingPoint; delete s.tp;
      await st.saveLiteraryStructure('ezr.4', r.outlineText, s); await st.setKeyWords('ezr.4', []); }, [a, b]);
    const tile = () => p.evaluate(() => { const b = document.getElementById('cs-check-btn'); return b && b.getClientRects().length ? { lab: b.querySelector('.sd-lab').textContent, sub: b.querySelector('.sd-sub').textContent, ok: b.classList.contains('chk-ok'), todo: b.classList.contains('chk-todo') } : null; });
    const says = async (re, what) => { const t = Date.now(); let x; while (Date.now() - t < 12000) { x = await tile(); if (x && re.test(x.lab + ' | ' + x.sub)) return; await p.waitForTimeout(150); } check(false, what + ': ' + JSON.stringify(x)); };
    const ready = () => until(() => { const o = document.querySelector('.rc-overlay'); return !!o && !o.querySelector('.rc-busy') && !o.querySelector('.gdc-body').inert; }, 30000);
    const right = 'The people of the land wrote against them “in the days of Artaxerxes” (Ezra 4:7).';
    // 1
    await write('', ''); await start(); await tap('chapter-study');
    await says(/^✏️ Start writing/, '1: an empty chapter');
    if (process.env.SHOTS) for (const [n, w] of [['pc', 1366], ['phone', 390]]) { await p.setViewportSize({ width: w, height: 768 }); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTS + '/mark-start-' + n + '.png' }); }
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.evaluate(() => document.getElementById('cs-check-btn').click());
    check(await until(() => !!document.querySelector('.stw-overlay .stw-row, .stw-overlay .stw-group'), 10000), '1: Start writing does not open Still to write');
    await p.evaluate(() => document.querySelector('.stw-back').click()); await p.waitForTimeout(300);
    await tap('check-writing');
    check(await until(() => !!document.querySelector('.rc-overlay .rc-start-go') && !document.querySelector('.rc-allok'), 15000), '1: from the sidebar it does not say there is nothing to check yet');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/mark-start-list.png' });
    await p.evaluate(() => document.querySelector('.rc-start-go').click());
    check(await until(() => !document.querySelector('.rc-overlay') && !!document.querySelector('.stw-overlay'), 10000), '1: its Start writing goes nowhere');
    check(!(await tile()).ok, '1: ✓ on a chapter with nothing written');
    // 2
    await write('The enemies stopped the work on the house of God and it was still for years (Ezra 4:99).\nThe Lord always keeps watch over his people when their enemies rise up against them.', right);
    await start(); await tap('chapter-study');
    await says(/^Check \| not checked yet/, '2: before the check');
    check(await p.evaluate(() => { const w = document.querySelector('#cs-steps .gdc-bar-wrap'); return w.previousElementSibling && w.previousElementSibling.id === 'cs-check-btn'; }), '2: Check is not just before Wrap up');
    await p.evaluate(() => document.getElementById('cs-check-btn').click());
    check(await ready(), '2: Check did not open');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/mark-list.png' });
    const listed = await p.evaluate(() => document.querySelectorAll('.rc-overlay .rc-err-t, .rc-overlay .rc-tip-t').length);
    check(listed >= 2, '2: only ' + listed + ' listed');
    check(await p.evaluate(() => [...document.querySelectorAll('.rc-overlay .rc-tip-t')].every((x) => { let e = x.nextElementSibling; while (e && e.className !== 'rc-err-t' && e.className !== 'rc-tip-t') { if (e.querySelector('button')) return true; e = e.nextElementSibling; } return false; })), '2: something listed has no way to settle it');
    await says(new RegExp('^Check · ' + listed + ' to fix'), '2: the count on the button');
    if (process.env.SHOTS) { await p.evaluate(() => document.querySelector('.rc-back').click()); await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/mark-todo.png' }); await p.evaluate(() => document.getElementById('cs-check-btn').click()); await ready(); }
    // 3: settle them all: It is right / Leave it as it is
    for (let i = 0; i < listed + 2 && await p.evaluate(() => !!document.querySelector('.rc-overlay .rc-right')); i++) {
      await p.evaluate(() => document.querySelector('.rc-overlay .rc-right').click()); await p.waitForTimeout(300); await ready();
    }
    await says(/^✓ Checked \| nothing to fix/, '3: no ✓ when everything is settled');
    check((await tile()).ok, '3: the ✓ is not green');
    await p.evaluate(() => document.querySelector('.rc-back').click()); await p.waitForTimeout(400);
    check(await p.evaluate(() => !document.querySelector('.rc-overlay') && !!document.getElementById('cs-check-btn').getClientRects().length), '3: ← Back does not end in Chapter study');
    for (const [n, w, h] of [['pc', 1366, 768], ['tablet', 1000, 700], ['narrow', 740, 900], ['phone', 390, 800]]) { // its name whole, at any width
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400);
      const over = await p.evaluate(() => { const b = document.getElementById('cs-check-btn').getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(document.querySelector('#cs-check-btn .sd-lab')); const t = r.getBoundingClientRect(); return t.left < b.left || t.right > b.right || t.top < b.top || t.bottom > b.bottom; });
      check(!over, '3: “✓ Checked” does not fit its button (' + n + ')');
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/mark-ok-' + n + '.png' });
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    // 4: kept over a restart; gone at a changed word, in the box itself, and back when it is put back
    await start(); await tap('chapter-study'); await says(/^✓ Checked/, '4: the ✓ is not remembered');
    await p.evaluate(() => { const v = document.getElementById('cs-view-select'); v.value = 'structure'; v.dispatchEvent(new Event('change', { bubbles: true })); });
    check(await until(() => [...document.querySelectorAll('textarea.cs-struct-answer')].some((t) => /Artaxerxes/.test(t.value)), 10000), '4: the box is not shown');
    const type = (from, to) => p.evaluate(([from, to]) => { const t = [...document.querySelectorAll('textarea.cs-struct-answer')].find((x) => x.value.includes(from)); t.value = t.value.replace(from, to); t.dispatchEvent(new Event('input', { bubbles: true })); }, [from, to]);
    await type('wrote against', 'spoke against'); await says(/^Check \| changed: check again/, '4: ✓ on writing changed since');
    await type('spoke against', 'wrote against'); await says(/^✓ Checked/, '4: the same words again have no ✓');
    // 5: another chapter has its own
    await p.evaluate(() => document.getElementById('cs-close').click()); await p.waitForTimeout(800);
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 5 }); });
    await start(); await tap('chapter-study'); await says(/^(Check \| not checked yet|✏️ Start writing)/, '5: another chapter shows this one’s ✓');
    // 6: no outline yet: Start writing goes to the outline
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 8 }); });
    await start(); await tap('chapter-study'); await says(/^✏️ Start writing/, '6: a chapter with no outline');
    await p.waitForTimeout(800);
    check(!/everything written/.test(await p.evaluate(() => document.getElementById('cs-stw-btn').textContent)), '6: Still to write says an empty chapter is all written');
    await p.evaluate(() => document.getElementById('cs-check-btn').click());
    check(await until(() => document.getElementById('cs-view-select').value === 'structure' && !document.querySelector('.stw-overlay'), 10000), '6: Start writing does not go to the outline');
    if (process.env.SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/mark-start-outline.png' }); }
    // 7: the verse named and the verse with the words are both there to read, its button beside it
    await write('They wrote to the king “in the days of Artaxerxes” (Ezra 4:9), as the enemies did before.', '');
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });
    await start(); await tap('chapter-study'); await says(/^Check \|/, '7: before the check');
    await p.evaluate(() => document.getElementById('cs-check-btn').click()); await ready();
    const vp = await p.evaluate(() => { const o = document.querySelector('.rc-overlay'); const t = (q) => [...o.querySelectorAll(q)].map((x) => x.textContent); return { named: t('.vp-row.is-named .vp-t'), there: t('.vp-row.is-there .vp-t'), mark: t('.vp-row.is-there .rc-mark'), btn: t('.vp-row.is-there .rc-fix-here') }; });
    check(vp.named.length === 1 && /^Ezra 4:9 Then wrote Rehum/.test(vp.named[0]), '7: the verse named is not shown: ' + JSON.stringify(vp));
    check(/^Ezra 4:7 And in the days of Artaxerxes/.test(vp.there[0] || '') && vp.mark[0] === 'in the days of Artaxerxes' && /Use Ezra 4:7/.test(vp.btn[0] || ''), '7: the right verse is not shown, marked, with its button: ' + JSON.stringify(vp));
    if (process.env.SHOTS) for (const [n, w] of [['phone', 390], ['pc', 1366]]) { await p.setViewportSize({ width: w, height: 768 }); await p.evaluate(() => document.querySelector('.rc-box').scrollIntoView()); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTS + '/proof-' + n + '.png' }); }
    await p.evaluate(() => document.querySelector('.vp-row.is-there .rc-fix-here').click());
    check(await until(() => !document.querySelector('.rc-overlay .vp'), 15000), '7: Use Ezra 4:7 did not settle it');
    // 1b (v8.53.3): right writing is not listed under "To look at": quotations in a row, each with its verse, and the same verse quoted in two boxes; a real copy is
    const orange = async () => { await start(); await tap('chapter-study'); await until(() => !!document.getElementById('cs-check-btn'), 10000); await tap('check-writing'); await ready(); return p.evaluate(() => [...document.querySelectorAll('.rc-overlay .rc-err-t')].map((e) => e.textContent)); };
    const twice = '"Then the prophets, Haggai the prophet, and Zechariah the son of Iddo, prophesied unto the Jews" (Ezra 5:1).';
    await write('They came back "come out of the captivity, offered burnt offerings unto the God of Israel, twelve bullocks for all Israel," (Ezra 8:35) "they delivered the king\'s commissions unto the king\'s lieutenants" (Ezra 8:36), and "to the governors on this side the river:" (Ezra 8:36).\n' + twice, 'God sent them help. ' + twice);
    let o1 = await orange(); check(!o1.length, '1b: right writing called wrong: ' + o1.join(' | '));
    await write('God moved the heart of the king to help his people finish the house. They were glad.', 'God moved the heart of the king to help his people finish the house. It took years.');
    o1 = await orange(); check(o1.some((x) => /also in/.test(x)), '1b: your own sentence in two boxes is no longer found: ' + o1.join(' | '));
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('The ✓ on Check:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Check is just before Wrap up, counts what is left, has its ✓ only when all is settled and nothing changed since, chapter by chapter');
})().catch((e) => { console.error(e); process.exit(1); });

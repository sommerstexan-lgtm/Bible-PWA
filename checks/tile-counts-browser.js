// Check: the numbers on Chapter study's buttons are the ones their own screens say (study-counts.js, v8.53.2), at every step of writing.
//  1. The words themselves, in every state. 2. A study written box by box: after each one Shape, Word study and Still to write are
//     compared with what they say when opened. 3. The number moves while you type. 4. Work done never shows as "0 of".
//
// Needs Playwright with Chromium. Run:  node checks/tile-counts-browser.js   (exit code 1 when wrong)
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
    { // 1
      const { shapeSub, pairToWrite, wordsSub } = await import('file://' + path.join(root, 'study-counts.js'));
      const U = (...d) => ['A / A′', 'B / B′', 'C / C′'].map((name, i) => ({ name, done: d[i], total: 3 }));
      for (const [u, here, want] of [[U(0, 0, 0), '', 'Start with A / A′'], [U(2, 0, 0), 'A', 'A / A′ · 2 of 3'], [U(3, 0, 0), 'A', '1 of 3 pairs done'], [U(0, 2, 0), 'A', 'B / B′ · 2 of 3'], [U(1, 0, 2), 'C′', 'C / C′ · 2 of 3'], [U(3, 3, 1), '', 'C / C′ · 1 of 3'], [U(3, 3, 3), 'B', '✓ 3 of 3 pairs']]) check(shapeSub(u, here) === want, '1: ' + JSON.stringify(u.map((x) => x.done)) + ' says ' + shapeSub(u, here));
      for (let n = 1; n < 64; n++) { const u = U(n & 3, (n >> 2) & 3, n >> 4), t = shapeSub(u, ''); check(!/\b0 of/.test(t), '4: work done, and it says ' + t); const q = pairToWrite(u, ''); check(!q || q.done < q.total, '1: a finished pair is offered'); }
      check(wordsSub({ items: [], done: 0 }) === 'No words yet' && wordsSub({ items: [1, 2], done: 1 }) === '1 of 2 words' && wordsSub({ items: [1, 2], done: 2 }) === '✓ 2 of 2 words', '1: the words’ count');
    }
    await p.evaluate(async () => { const st = await import('/storage.js'); const r = await st.getLiteraryStructureUser('ezr.4'), s = r.structure; s.elements.forEach((e) => { e.answers = ['', '', '', '', '']; }); s.groups.forEach((g) => { g.answers = ['', '', '', '', '']; }); await st.saveLiteraryStructure('ezr.4', r.outlineText, s);
      const kw = ['letter', 'king', 'Jerusalem', 'city'].map((t, i) => ({ id: 'tw' + i, kind: 'ws', text: t, stem: t.toLowerCase(), scope: { type: 'chapter' }, tag: '', why: '', whyBy: {}, rank: 'key', ck: 'ezr.4', createdAt: '2026-12-26T00:00:0' + i + 'Z' })); await st.setKeyWords('ezr.4', kw); });
    const start = async () => { for (let i = 0; i < 4; i++) { await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); }); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(400); if (await p.evaluate(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()))) break; }
      await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]:not([hidden])').click()); await until(() => !!document.querySelector('#cs-shape-btn'), 15000); await p.waitForTimeout(1200); };
    const sub = (id) => p.evaluate((id) => document.querySelector(id + ' .sd-sub').textContent, id);
    const shut = (sel) => p.evaluate((sel) => { document.querySelectorAll(sel).forEach((o) => { const b = o.querySelector('.close, .gdc-close'); if (b) b.click(); else o.remove(); }); }, sel);
    // what each screen says when its button is pressed
    const compare = async (n) => {
      const cut = await p.evaluate(() => ['#cs-shape-btn', '#cs-ws-btn', '#cs-stw-btn'].map((i) => document.querySelector(i + ' .sd-sub')).filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent)); check(!cut.length, '2 ' + n + ': cut off on its button: ' + cut);
      const t = { shape: await sub('#cs-shape-btn'), words: await sub('#cs-ws-btn'), stw: await sub('#cs-stw-btn') };
      await p.evaluate(() => localStorage.removeItem('kjv-shape-place')); // Shape goes back where you left it: here it opens fresh
      await p.evaluate(() => document.querySelector('#cs-shape-btn').click()); await until(() => !!document.querySelector('.shape-write-n'), 10000); await p.waitForTimeout(300);
      const sh = await p.evaluate(() => document.querySelector('.shape-write-h').textContent); const m = sh.match(/for (.*?) (\d+) of (\d+) boxes written(?: · chapter: (\d+) of (\d+))?/) || [];
      const q = t.shape.match(/^(.*) · (\d+) of (\d+)$/), k = t.shape.match(/^(\d+) of (\d+) pairs done$/);
      const ok = q ? m[1] === q[1] && m[2] === q[2] && m[3] === q[3] : k ? k[1] === m[4] && k[2] === m[5] : /^Start with/.test(t.shape) ? m[1] === t.shape.slice(11) && m[2] === '0' && m[4] === '0' : /^✓ \d+ of \d+ pairs$/.test(t.shape) && m[4] === m[5];
      check(ok, '2 ' + n + ': the Shape button says “' + t.shape + '”, Shape says “' + sh + '”');
      await p.evaluate(() => { const o = document.querySelector('.shape-write-h').closest('.overlay'); const b = o.querySelector('.search-close, .close'); b.click(); }); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('#cs-ws-btn').click()); await until(() => !!document.querySelector('.wsg-overlay .wsg-count') && /\d of/.test(document.querySelector('.wsg-overlay .wsg-count').textContent), 10000);
      const wc = await p.evaluate(() => document.querySelector('.wsg-overlay .wsg-count').textContent.replace(/\D+/g, ' ').trim()); check(t.words.replace(/\D+/g, ' ').trim() === wc, '2 ' + n + ': the Word study button says “' + t.words + '”, Word study says ' + wc); await shut('.wsg-overlay'); await p.waitForTimeout(200);
      await p.evaluate(() => document.querySelector('#cs-stw-btn').click()); await until(() => !!document.querySelector('.stw-count') && /\d/.test(document.querySelector('.stw-count').textContent), 10000);
      const sc = (await p.evaluate(() => document.querySelector('.stw-count').textContent)).match(/(\d+) of (\d+)/) || [], left = sc[2] - sc[1]; check(left ? t.stw === left + ' left to write' : /everything written/.test(t.stw), '2 ' + n + ': the Still to write button says “' + t.stw + '”, Still to write says ' + sc[0]); await shut('.stw-overlay'); await p.waitForTimeout(200);
      return t;
    };
    const write = async (f) => { await p.evaluate(async (f) => { const st = await import('/storage.js'); const r = await st.getLiteraryStructureUser('ezr.4'), s = r.structure; if (f.el) s.elements.find((e) => e.label === f.el).answers[0] = 'It says this.'; if (f.gi != null) s.groups[f.gi].answers[3] = 'Together they say this.'; await st.saveLiteraryStructure('ezr.4', r.outlineText, s); if (f.w != null) { const k = await st.getKeyWords('ezr.4'); k[f.w].why = 'It matters for this.'; await st.setKeyWords('ezr.4', k); } }, f); await start(); };
    await start(); let t = await compare('nothing written'); check(/^Start with A \/ A′$/.test(t.shape), '2: nothing written: ' + t.shape);
    await write({ el: 'A', w: 0 }); await compare('A'); await write({ el: 'A′' }); t = await compare('A and A′');
    check(t.shape === 'A / A′ · 2 of 3', '2: the owner’s case, both Main points and no sentence yet: ' + t.shape); check(/^1 of 4 words$/.test(t.words), '2: one word written of four: ' + t.words); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/tiles.png' });
    // 3: the sentence typed in its box: the button moves with it, with nothing saved or reopened
    const typed = await p.evaluate(() => { document.querySelector('#cs-shape-btn').click(); return true; }); await until(() => [...document.querySelectorAll('.shape-wr')].length > 2, 10000);
    await p.evaluate(() => { const r = [...document.querySelectorAll('.shape-wr')].find((x) => /In one sentence/.test(x.textContent)); (r.querySelector('button') || r).click(); });
    check(typed && await until(() => document.activeElement && document.activeElement.matches('textarea.cs-struct-answer'), 10000), '3: Shape did not open the sentence’s box'); check(await sub('#cs-shape-btn') === 'A / A′ · 2 of 3', '3: in the box, before a word is typed: ' + await sub('#cs-shape-btn'));
    await p.keyboard.type('Both name those who go up.'); check(await until(() => /^1 of 3 pairs done$/.test(document.querySelector('#cs-shape-btn .sd-sub').textContent), 5000), '3: typed, and the button still says ' + await sub('#cs-shape-btn'));
    await p.waitForTimeout(1500); await start(); await compare('A / A′ finished');
    await write({ el: 'C′', w: 1 }); t = await compare('C′ before B'); check(/^C \/ C′ · 1 of 3$/.test(t.shape), '2: begun out of order: ' + t.shape);
    for (const x of [{ el: 'C' }, { gi: 2 }, { el: 'B' }, { el: 'B′' }, { gi: 1, w: 2 }]) await write(x); await write({ w: 3 }); t = await compare('all pairs'); check(t.shape === '✓ 3 of 3 pairs' && /^✓ 4 of 4 words$/.test(t.words), '2: all written: ' + JSON.stringify(t));
    // on every screen size, each of the words a button can say is whole
    for (const w of [1920, 1536, 1401, 1366, 1301, 1240, 1100, 911, 800, 390]) { await p.setViewportSize({ width: w, height: 768 }); await p.waitForTimeout(500);
      const cut = await p.evaluate(() => { const e = document.querySelector('#cs-shape-btn .sd-sub'), k = document.querySelector('#cs-ws-btn .sd-sub'), out = []; const t = (el, x) => { const was = el.textContent; el.textContent = x; if (el.scrollWidth > el.clientWidth) out.push(x + ' (' + el.scrollWidth + ' in ' + el.clientWidth + ')'); el.textContent = was; };
        ['Start with A / A′', 'A / A′ · 2 of 3', 'C / C′ · 1 of 3', '1 of 3 pairs done', '✓ 3 of 3 pairs'].forEach((x) => t(e, x)); ['No words yet', '12 of 18 words', '✓ 18 of 18 words'].forEach((x) => t(k, x)); return out; }); check(!cut.length, '2: cut off at ' + w + ' wide: ' + cut.join('; ')); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/tiles-' + w + '.png' }); }
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Chapter study’s buttons:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every number on Chapter study’s buttons is the one its own screen says, at every step of writing');
})().catch((e) => { console.error(e); process.exit(1); });

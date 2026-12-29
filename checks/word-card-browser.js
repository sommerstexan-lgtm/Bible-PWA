// Check: a word tapped while you study (v8.67.0, word-card.js): what it means here comes first, its Hebrew beside it, everything he needs in sight
//  without scrolling on his Chromebook, the rest folded; it goes into his note, or is kept as a key word once; and he is back in his verse.
//
// Needs Playwright with Chromium. Run:  node checks/word-card-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 599 }, serviceWorkers: 'block' });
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
      await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 }));
      await st.saveLiteraryStructure('ezr.4', F.outlineText, F.structure); await st.setKeyWords('ezr.4', F.wordStudy.map((w) => Object.assign({}, w, { ck: 'ezr.4' })));
      await st.saveLastPosition({ bookId: 'ezr', chapter: 10 });
    }, F);
    const start = async (c) => { for (let i = 0; i < 4; i++) { await p.evaluate(async (c) => (await import('/storage.js')).saveLastPosition({ bookId: 'ezr', chapter: c }), c).catch(() => {}); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(500); if (await p.evaluate((c) => document.querySelector('.chapter-bar-title').textContent.includes('Ezra ' + c), c)) return; } };
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
    await start(10); await p.evaluate(() => document.querySelector('.verse-actions [data-act="note"][data-key="ezr.10.3"]').click()); await p.waitForSelector('.vn-panel #note-text'); await p.waitForTimeout(600);
    const tap = async (w) => { const r = await p.evaluate((w) => { const el = document.querySelector('.vn-verse'), t = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = t.nextNode())) { const i = n.nodeValue.indexOf(w); if (i >= 0) { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + w.length); const b = g.getClientRects()[0]; return [b.x + b.width / 2, b.y + b.height / 2]; } } }, w); await p.mouse.click(r[0], r[1]); await p.waitForSelector('.wk-card', { timeout: 60000 }); await p.waitForTimeout(700); };
    const see = () => p.evaluate(() => { const o = document.querySelector('.gl-heb-pop'), q = o.querySelector('.panel').getBoundingClientRect(), t = (s) => (o.querySelector(s) || {}).textContent || ''; const vis = (s) => [...o.querySelectorAll(s)].every((e) => { const b = e.getBoundingClientRect(); return b.width && b.bottom <= Math.min(q.bottom, innerHeight) + 1 && b.right <= q.right + 1 && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2).closest('.gl-heb-pop'); });
      return { h: [...o.querySelectorAll('.wk h3')].map((x) => x.textContent), here: t('.wk-here'), also: t('.wk-also'), heb: t('.wk section:nth-child(2)'), on: t('.wk-cell.is-on b'), cells: o.querySelectorAll('.wk-cell').length, seen: vis('.wk section, .gl-heb-bar button'), shown: o.innerText, folded: !o.querySelector('.wk-more').open, more: o.querySelector('.wk-more').textContent, wide: o.querySelector('.panel').scrollWidth <= o.querySelector('.panel').clientWidth + 1 }; });
    // 1: the meaning first; all he needs in sight; the rest folded, and still there
    await tap('covenant'); let c = await see(); await shot('word-card');
    check(c.h[0] === 'What it means here' && c.h[1] === 'The Hebrew word' && /“covenant”/.test(c.here), '1: the meaning in this verse is not first: ' + JSON.stringify(c.h) + c.here);
    check(/H1285/.test(c.heb) && /basic meaning: .*alliance/.test(c.heb) && c.on === 'covenant' && c.cells >= 3, '1: the Hebrew, or the words beside it: ' + c.heb + ' / ' + c.on);
    check(c.seen, '1: something of the card is out of sight'); check(c.folded && !/not in the KJV word list|Easton|Brown-Driver/.test(c.shown), '1: the rest is not folded: ' + c.shown);
    check(/Easton/.test(c.more) && /Brown-Driver-Briggs/.test(c.more) && /in Ezra/.test(c.more) && /My meaning|Add my meaning/.test(c.more), '1: something was lost from the card');
    // 2: kept as a key word, once, with nothing to write; the note stays
    const kept = () => p.evaluate(async () => (await (await import('/storage.js')).getKeyWords('ezr.10')).filter((k) => k.kind === 'ws' && /covenant/i.test(k.text)).map((k) => k.rank)); await p.click('.wk-keep'); await p.waitForTimeout(700);
    check((await kept()).join() === 'key' && await p.evaluate(() => /A key word/.test(document.querySelector('.wk-keep').textContent)), '2: not kept once: ' + await kept());
    await p.click('.gl-heb-back'); await p.waitForTimeout(300); check(await p.evaluate(() => !!document.querySelector('.vn-panel') && !document.querySelector('.gl-heb-pop')), '2: not back in the note');
    await tap('covenant'); check(await p.evaluate(() => document.querySelector('.wk-keep').disabled), '2: opened again, it offers to keep it twice');
    // 3: into the note, where the cursor was
    await p.click('.gl-heb-use'); await p.waitForTimeout(400); const v = await p.evaluate(() => document.querySelector('#note-text').value); check(/^covenant \(H1285 .*‘covenant, alliance, pledge’\)$/.test(v), '3: not in the note: ' + v);
    // 4: the same Hebrew word elsewhere in the book, each verse in full; a word of old English says what it means
    await tap('tremble'); c = await see(); await shot('word-other'); check(/Ezra 9:4/.test(c.also), '4: where else: ' + c.also);
    await p.click('.gl-heb-back'); await p.waitForTimeout(300); const old = await p.evaluate(async () => { const g = await import('/kjv-glossary.js').catch(() => null), st = await import('/storage.js'), b = await st.getBook('ezr'); if (!g || !g.lookupAt) return null; for (const v of b.chapters.find((x) => Number(x.number) === 10).verses) for (const m of v.text.matchAll(/[A-Za-z]+/g)) { const h = g.lookupAt(v.text, m.index, m[0]); if (h && h.entry && h.entry.meaning && h.start === m.index) return { v: v.number, w: m[0], m: h.entry.meaning }; } return null; });
    if (old) { await p.evaluate(() => document.querySelector('.vn-panel .close').click()); await p.waitForTimeout(500); await p.evaluate((n) => document.querySelector('.verse-actions [data-act="note"][data-key="ezr.10.' + n + '"]').click(), old.v); await p.waitForSelector('.vn-panel #note-text'); await p.waitForTimeout(500); await tap(old.w); c = await see(); await shot('word-old'); check(/means/.test(c.here) && c.here.includes(old.m.slice(0, 12)), '4: an old word does not say its meaning first: ' + JSON.stringify(old) + c.here); } else check(false, '4: no old word found to try');
    // 5: a phone
    await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(400); await shot('word-phone'); check((await see()).wide, '5: runs off the side of a phone');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('A word tapped:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: a word tapped says what it means here first, all he needs in sight, goes into his note or his key words once, and leads back to his verse');
})().catch((e) => { console.error(e); process.exit(1); });

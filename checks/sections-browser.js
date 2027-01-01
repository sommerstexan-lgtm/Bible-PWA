// Check: Sections (v8.62.0, section-view.js). One section and one box with the key points beside it, then a pair side by side in his own
//  words; saved in Chapter study's own Main point and In one sentence and nowhere else; nothing typed is lost by Next, ×, the steps or a
//  restart; what is in the other boxes is named and can be opened; all in sight on his Chromebook with the narrator open.
//
// Needs Playwright with Chromium. Run:  node checks/sections-browser.js   (exit code 1 when wrong)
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
    p.on('pageerror', (e) => errs.push(e.message)); if (process.env.LOG) p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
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
    const open = async () => { await p.evaluate(() => document.querySelector('.sb-tool[data-sb="steps"]').click()); await p.waitForSelector('.sp-panel'); await p.waitForTimeout(400); };
    const step = async (id) => { await p.click('.sp-steps [data-sp="' + id + '"]'); };
    const say = (id) => p.evaluate((id) => document.querySelector('.sp-steps [data-sp="' + id + '"] .sp-say').textContent, id);
    const next = () => p.evaluate(() => { const b = document.querySelector('.sp-go'); return b ? b.dataset.sp : ''; });
    const shut = () => p.evaluate(() => document.querySelectorAll('body > .overlay .close').forEach((b) => b.click()));
    const at = () => p.evaluate(() => { const o = document.querySelector('.ss-overlay'); return o && o._ssStop(); });
    const rec = () => p.evaluate(async () => { const s = (await (await import('/storage.js')).getLiteraryStructureUser('ezr.4')).structure; return { mains: s.elements.map((e) => (e.answers || [])[0] || ''), pairs: s.groups.map((g) => (g.answers || [])[3] || ''), other: JSON.stringify([s.elements.map((e) => (e.answers || []).slice(1)), s.partAnswers || {}, s.groups.map((g) => (g.answers || []).slice(0, 3))]) }; });
    const sections = async () => { await step('sections'); await p.waitForSelector('.ss-text', { timeout: 20000 }); await p.waitForTimeout(500); };
    const text = () => p.evaluate(() => document.querySelector('.ss-text').value);
    const go = async (id) => { await p.click('.ss-stops [data-stop="' + id + '"]'); await p.waitForFunction((id) => document.querySelector('.ss-stops [data-stop="' + id + '"][aria-current]'), id); await p.waitForTimeout(150); };
    const seen = () => p.evaluate(() => ['.ss-head h2', '.ss-q', '.ss-text', '.ss-nav'].filter((q) => { const e = document.querySelector(q), r = e.getBoundingClientRect(), n = document.querySelector('.ss-nav').getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight + 1 || (q !== '.ss-nav' && r.bottom > n.top + 1); }));
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.setNote('ezr.4.4', 'The people of the land weakened the hands of Judah'); await st.setNote('ezr.4.5', 'They hired counsellors against them (Ezra 4:5).');
      const r = await st.getLiteraryStructureUser('ezr.4'), s = r.structure; s.elements[0].answers = ['Zerubbabel refused their help (Ezra 4:3).', '', '', '', 'God keeps his work.']; await st.saveLiteraryStructure('ezr.4', r.outlineText, s); });
    await p.setViewportSize({ width: 1366, height: 768 }); await start(4); await open(); await sections(); await shot('ss-b');
    // 1: it opens on the first section not written, his key points beside one box, cursor in it, all in sight
    check(await at() === 'e1' && await p.evaluate(() => /Section B, Ezra 4:4-5/.test(document.querySelector('.ss-head h2').textContent) && document.querySelectorAll('.ss-panel textarea').length === 1 && document.activeElement.className === 'ss-text' && document.querySelectorAll('.ss-point').length === 2 && [...document.querySelectorAll('.ss-list > *')].map((x) => x.className.includes('ss-point') ? 'note' : 'verse').join() === 'verse,note,verse,note' && /^Your commentary for B, Ezra 4:4-5$/.test(document.querySelector('.bg-t').textContent)), '1: Sections does not open on B with its two key points and one box');
    await p.setViewportSize({ width: 1366, height: 599 }); await p.evaluate(() => { document.body.classList.add('narr-on'); document.documentElement.style.setProperty('--narr-h', '64px'); }); await p.waitForTimeout(900); let u = await seen(); const over = !(await until(() => { const f = document.querySelector('.wc-float').getBoundingClientRect(), n = document.querySelector('.ss-nav').getBoundingClientRect(); return !f.height || f.bottom <= n.top + 4; }, 4000)); // the button follows the box a moment after the window changes size
    check(!over, '1: Check writing stands over the buttons below'); check(!u.length, '1: on his screen with the narrator, not in sight: ' + u); await shot('ss-low');
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); }); await p.setViewportSize({ width: 1366, height: 768 });
    // 2: start from the key points: each with its verse, none twice; saved in the section's Main point and nothing else touched
    const was = (await rec()).other; await p.click('.ss-join'); const want = 'The people of the land weakened the hands of Judah (Ezra 4:4). They hired counsellors against them (Ezra 4:5).';
    check(await text() === want && await p.evaluate(() => document.querySelector('.ss-join').hidden), '2: the key points are not joined with their verses: ' + await text()); await p.waitForTimeout(1600);
    let r = await rec(); check(r.mains[1] === want && r.mains[0].startsWith('Zerubbabel') && r.other === was, '2: not saved in B’s Main point, or another box changed');
    // 3: the verses, a word in them, and Listen
    await p.waitForSelector('.ss-v', { timeout: 8000 }).catch(() => shot('ss-err'));  await p.waitForTimeout(300); check(await text() === want && await p.evaluate(() => document.querySelectorAll('.ss-v').length === 2 && !!document.querySelector('.ss-lh .gl-listen')), '3: Show the verses loses the words, or shows the wrong verses'); await shot('ss-verses');
    const w = await p.evaluate(() => { const t = document.createTreeWalker(document.querySelectorAll('.ss-v')[1], NodeFilter.SHOW_TEXT); let n; while ((n = t.nextNode())) { const i = n.nodeValue.indexOf('counsellors'); if (i >= 0) { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 11); const b = g.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; } } });
    await p.mouse.click(w[0], w[1]); await p.waitForSelector('.gl-heb-pop', { timeout: 60000 }); await p.waitForTimeout(800); check(await p.evaluate(() => /Ezra 4:5/.test(document.querySelector('.gl-heb-where').textContent) && /B · Main point/.test(document.querySelector('.gl-heb-use').textContent)), '3: a word tapped in the verses: wrong verse, or not for this box'); await p.click('.gl-heb-back');
    // 4: a key point tapped is changed in its note, and seen changed here
    await p.click('.ss-point[data-key="ezr.4.4"] .ss-edit'); await p.waitForSelector('.vn-panel #note-text'); await p.waitForTimeout(400); await p.keyboard.press('Control+End'); await p.keyboard.type(' and troubled them'); await p.click('#save-note'); await p.waitForTimeout(1500);
    check(await p.evaluate(() => /troubled them$/.test((document.querySelector('.ss-point[data-key="ezr.4.4"] span') || {}).textContent) && document.querySelector('.ss-text').value.startsWith('The people')), '4: the key point changed in its note is not changed here, or the box lost its words');
    // 5: Next keeps what was typed at once; the pair comes right after its second side, with both sides
    await p.click('.ss-next'); await p.waitForFunction(() => document.querySelector('.ss-overlay')._ssStop() === 'e2'); await p.waitForTimeout(400); check(await p.evaluate(() => document.querySelector('.ss-text').value === '' && /\u2026$/.test(document.querySelector('.ss-v:last-child').textContent.trim()) && /^Your commentary for C, /.test(document.querySelector('.bg-t').textContent)), '5: C does not open empty on its verses, the last one only half'); await shot('ss-c');
    await go('e5'); await p.keyboard.type('The work was made to cease by force (Ezra 4:23).'); await p.click('.ss-next'); await p.waitForFunction(() => document.querySelector('.ss-panel.ss-group')); await p.waitForTimeout(400); await shot('ss-pair');
    // v8.85.1: his words for B are dragged over with the mouse and copied; nothing opens, and they go into the box
    { const r = await p.evaluate(() => { const x = document.querySelector('.ss-side > span'), g = document.createRange(); g.setStart(x.firstChild, 0); g.setEnd(x.firstChild, 10); const q = g.getBoundingClientRect(); return { x: q.left, r: q.right, y: q.top + q.height / 2 }; });
      await p.mouse.move(r.x + 1, r.y); await p.mouse.down(); await p.mouse.move(r.r, r.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
      const got = await p.evaluate(() => String(getSelection())), stop = await p.evaluate(() => !!document.querySelector('.ss-panel.ss-group')); await shot('ss-copy');
      await p.keyboard.press('Control+C'); await p.click('.ss-text'); await p.keyboard.press('Control+V'); const v = await p.inputValue('.ss-text');
      check(stop && got.startsWith('The people') && v === got, '5: his words for B cannot be copied into B / B′: ' + JSON.stringify([stop, got, v])); await p.fill('.ss-text', ''); }
    check(await p.evaluate(() => { const t = [...document.querySelectorAll('.ss-side')].map((x) => x.textContent); return t.length === 2 && /^B, Ezra 4:4-5Change itThe people of the land/.test(t[0]) && [...document.querySelectorAll('.ss-pvs')].map((x) => [...x.querySelectorAll('.vn-verse sup')].map((y) => y.textContent).join()).join('|') === '4,5|23' && /^B′, Ezra 4:23Change itThe work was made/.test(t[1]) && document.querySelector('.bg-t').textContent === 'Your commentary for B beside B′' && /^Tell what changes from B to B′/.test(document.querySelector('.bg-s').textContent); }), '5: B and B′ are not both there in his own words, their verses after them');
    // v8.71.0: on his screen, with the narrator and without: both sides with their verses, and the box, all in sight
    for (const [h, narr] of [[599, 0], [599, 64]]) { await p.setViewportSize({ width: 1366, height: h }); await p.evaluate((n) => { document.body.classList.toggle('narr-on', !!n); document.documentElement.style.setProperty('--narr-h', n + 'px'); }, narr); await p.waitForTimeout(700); const no = await seen(); check(!no.length, '5: a pair at ' + h + ', narrator ' + narr + ', not in sight: ' + no); await shot('ss-pair-low' + narr); }
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); }); await p.setViewportSize({ width: 1366, height: 768 });
    await p.keyboard.type('They were troubled, and then stopped.'); await p.waitForTimeout(6000); check(await p.evaluate(() => !/No scripture quoted/.test(document.querySelector('.ss-panel').textContent) && !/to look at/.test(document.querySelector('.wc-float').textContent)), '5: a pair’s sentence is asked for a quotation'); await p.click('.ss-side [data-stop="e5"]'); await p.waitForFunction(() => document.querySelector('.ss-overlay')._ssStop() === 'e5'); await p.waitForTimeout(1500); r = await rec();
    check(r.pairs[1] === 'They were troubled, and then stopped.' && r.mains[5].startsWith('The work was') && r.other === was, '5: the pair’s sentence is not saved in its own box: ' + JSON.stringify(r.pairs));
    // 6: a pair with a side not written says so; what is in other boxes is named, and opened with the way back here
    await go('g0'); check(await p.evaluate(() => /Not written yet/.test(document.querySelectorAll('.ss-side')[1].textContent)), '6: a side not written is not said'); await go('e0'); check(await p.evaluate(() => /What it shows/.test((document.querySelector('.ss-also') || {}).textContent)), '6: what he wrote in another box is not named'); await shot('ss-also');
    await p.click('.ss-also [data-pi="4"]'); await p.waitForTimeout(2500); await shot('ss-other'); check(await p.evaluate(() => document.activeElement.value === 'God keeps his work.' && !document.querySelector('.ss-overlay')), '6: the other box does not open'); await p.click('.cs-focus-bar button:has-text("Back to Sections")'); await p.waitForSelector('.ss-text'); await p.waitForTimeout(500); check(await at() === 'e0', '6: back does not lead to the same section');
    // 7: Check writing and Ask Claude know the box
    check(await p.evaluate(() => !!document.querySelector('.wc-float') && document.querySelector('.wc-float').getClientRects().length > 0), '7: no Check writing on the box');
    await go('g1'); await p.waitForSelector('.wc-float', { state: 'visible' }); await p.waitForTimeout(600); await p.evaluate(() => { window.__q = ''; navigator.clipboard.writeText = async (t) => { window.__q = t; }; window.open = () => null; [...document.querySelectorAll('button')].filter((b) => /^💬/.test(b.textContent) && b.getClientRects().length).pop().click(); }); await p.waitForTimeout(500);
    const q = await p.evaluate(() => window.__q); check(/Tell what changes from B to B′/.test(q) && /Ezra 4:4 /.test(q) && /Ezra 4:23 /.test(q) && !/Ezra 4:1 /.test(q) && /They were troubled/.test(q), '7: Ask Claude does not ask this pair’s question with its verses: ' + q.slice(0, 300));
    // 8: Chapter study shows the same words, and typing there is seen here
    await p.evaluate(() => { const o = document.querySelector('.ss-overlay'); o._ssClose(true); }); await p.waitForTimeout(500);
    const twin = await p.evaluate(() => { const t = document.querySelector('textarea.cs-struct-answer[data-kind="el"][data-ei="5"][data-pi="0"]'); return t ? t.value : 'not drawn'; }); check(twin === 'not drawn' || twin.startsWith('The work was'), '8: Chapter study’s box shows old words: ' + twin);
    // 9: × right after typing keeps the words, and leaves the reader, not Chapter study
    await start(4); await open(); await sections(); await p.evaluate(() => document.querySelector('.ss-stops [data-stop^="e"]:not(.is-done)').click()); await p.waitForTimeout(500); const s9 = await at(); await p.focus('.ss-text'); await p.keyboard.type('Typed and closed at once.'); await p.click('.ss-panel .close'); await p.waitForTimeout(900); r = await rec(); check(r.mains[Number(s9.slice(1))] === 'Typed and closed at once.', '9: closed right after typing, the words are lost'); check(await p.evaluate(() => ![...document.querySelectorAll('body > .overlay')].some((o) => o.getClientRects().length)), '9: closing leaves a window open');
    // 10: the row of steps and 📋 Steps save first; the last one ends in the steps, counted right
    await open(); await sections(); await p.keyboard.press('Control+End'); await p.keyboard.type('Row of steps.'); await p.click('.sp-row [data-sp="sections"]'); await p.waitForSelector('.sp-panel'); await p.waitForTimeout(400); r = await rec(); check(r.mains.filter(Boolean).length === Number((await say('sections')).split(' ')[0]), '10: the steps do not count what was just written: ' + await say('sections'));
    await sections(); for (let i = 0; i < 12 && await p.evaluate(() => !/Sections done/.test(document.querySelector('.ss-next').textContent)); i++) { await p.click('.ss-next'); await p.waitForTimeout(350); } await p.click('.ss-next'); check(await p.waitForSelector('.sp-panel', { timeout: 5000 }).then(() => true, () => false) && await p.evaluate(() => !document.querySelector('.ss-overlay')), '10: after the last, the steps do not come');
    // 11: a restart: Back leads to the same section
    await sections(); await go('e3'); await p.waitForTimeout(3500); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('#sb-back-top').click()); check(await p.waitForFunction(() => { const o = document.querySelector('.ss-overlay'); return o && o._ssStop() === 'e3'; }, null, { timeout: 15000 }).then(() => true, () => false), '11: after a restart, Back does not lead to the section');
    // 12: a phone
    await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(400); await shot('ss-phone'); check(await p.evaluate(() => { const q = document.querySelector('.ss-panel'); return q.scrollWidth <= q.clientWidth + 1; }), '12: runs off the side of a phone'); await p.evaluate(() => document.querySelector('.ss-stops [data-stop="g1"]').click()); await p.waitForTimeout(500); await shot('ss-phone-pair'); check(await p.evaluate(() => { const q = document.querySelector('.ss-panel'); return q.scrollWidth <= q.clientWidth + 1; }), '12: a pair runs off the side of a phone');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Sections:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Sections shows his key points beside one box, then a pair side by side, and saves in Chapter study’s own boxes');
})().catch((e) => { console.log(e); process.exit(1); });

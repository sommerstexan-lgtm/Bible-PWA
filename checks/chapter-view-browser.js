// Check: Chapter study (v8.69.0, chapter-view.js): a section of scripture beside everything he wrote about it, each with Edit, and nothing he wrote left out
//  or changed by looking; every Edit ends in its own box with the way back here; × leaves the reader; the screen with all the boxes is one tap away.
//
// Needs Playwright with Chromium. Run:  node checks/chapter-view-browser.js   (exit code 1 when wrong)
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

    // Something in every kind of box.
    const W = { sum: 'Point of A. The enemies came.', words: 'Words of A here.', part: 'A smaller part written.', pair: 'What ties A to its partner.', corr: 'How they correspond here.', tp: 'What we learn from it.\n\nWhat scripture says: The work ceased.', kw: 'Why this word matters.', note: 'His key point for verse one.' };
    await p.evaluate(async (W) => { const st = await import('/storage.js'), r = await st.getLiteraryStructureUser('ezr.4'), s = r.structure;
      s.elements.forEach((e, i) => { e.answers = [i === 0 ? W.sum : 'Point of ' + e.label + '.', i === 0 ? W.words : '', '', '', '']; }); s.groups.forEach((g, i) => { g.answers = i === 0 ? [W.corr, '', '', W.pair] : ['', '', '', '']; }); s.partAnswers = { 'X.1': [W.part] }; s.teaching = { text: W.tp };
      await st.saveLiteraryStructure('ezr.4', r.outlineText, s); const k = (await st.getKeyWords('ezr.4'))[0]; await st.setKeyWords('ezr.4', [Object.assign({}, k, { rank: 'key', why: W.kw, whyBy: {} })]); await st.setNote('ezr.4.1', W.note, []); await st.setNote('ezr.4.7', 'A point for verse seven.', []); }, W);
    const all = () => p.evaluate(async () => { const st = await import('/storage.js'); return JSON.stringify([(await st.getLiteraryStructureUser('ezr.4')).structure, await st.getKeyWords('ezr.4'), (await st.getNotesForChapter('ezr', 4)).map((n) => n.text)]); });
    const tool = async () => { await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]').click()); await p.waitForSelector('.cv-panel .cv-item, .cv-panel .cv-empty', { timeout: 20000 }); await p.waitForTimeout(500); };
    const see = () => p.evaluate(() => { const o = document.querySelector('.cv-panel'); return o ? { t: o.innerText, items: [...o.querySelectorAll('.cv-item')].map((x) => x.querySelector('b').textContent), vs: [...o.querySelectorAll('.cv-left .vn-verse sup')].map((x) => x.textContent).join(), on: (o.querySelector('.ss-stops [aria-current]') || {}).textContent, beside: (() => { const a = o.querySelector('.cv-left').getBoundingClientRect(), b = o.querySelector('.cv-right').getBoundingClientRect(); return a.right <= b.left && b.top < innerHeight; })(), wide: o.scrollWidth <= o.clientWidth + 1 } : null; });
    const edit = async (name) => {  if (!(await p.evaluate((n) => [...document.querySelectorAll(".cv-item")].some((x) => x.querySelector("b").textContent === n), name))) { check(false, "3: nothing to edit named " + name + " in " + JSON.stringify((await see() || {}).items)); return; } await p.evaluate((name) => { const it = [...document.querySelectorAll('.cv-item')].find((x) => x.querySelector('b').textContent === name); it.querySelector('.cv-edit').click(); }, name); await p.waitForTimeout(1500); };
    await start(4); const was = await all(); await tool(); let v = await see(); await shot('cv-a');
    // 1: everything he wrote about A, with its verses beside it
    check(v.beside && v.vs === '1,2,3' && v.on === 'A', '1: not section A beside what he wrote: ' + JSON.stringify(v.vs) + v.on);
    for (const [k, w] of Object.entries(W)) if (k !== 'part') check(v.t.includes(w.split('\n')[0]), '1: what he wrote is not shown (' + k + '): ' + w);
    check(!/not written|still to write|0 of/i.test(v.t), '1: it asks for something: ' + v.t.slice(0, 300));
    // 2: another section: its own; and looking changes nothing
    await p.click('.cv-panel .ss-stops [data-stop="e2"]'); await p.waitForTimeout(500); v = await see(); check(/A point for verse seven/.test(v.t) && !v.t.includes(W.sum) && v.t.includes('What we learn from it.'), '2: section C: ' + v.items.join());
    await p.click('.cv-panel .ss-stops [data-stop="e3"]'); await p.waitForTimeout(500); check((await see()).t.includes(W.part), '2: a smaller part of X is left out');
    await p.click('.cv-panel .ss-stops [data-stop="e0"]'); await p.waitForTimeout(500); check((await all()) === was, '2: looking changed what he wrote');
    // 3: Edit: each ends where it can be changed, and the way back leads here
    const items = (await see()).items;
    await edit('Your note'); check(await p.evaluate(() => (document.querySelector('.vn-panel #note-text') || {}).value) === W.note, '3: Key point'); await p.evaluate(() => { const t = document.querySelector('#note-text'); t.value += ' More.'; t.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(1200); await p.evaluate(() => document.querySelector('.vn-panel .close').click());
    check(await until(() => /verse one\. More\./.test((document.querySelector('.cv-panel') || {}).innerText || ''), 8000), '3: the key point changed is not shown');
    for (const [name, sel, w] of [['A', '.ss-text', W.sum], [items.find((x) => /^A to A/.test(x) && !/·/.test(x)), '.ss-text', W.pair], ['Teaching point', '.tf-learn', 'What we learn from it.'], [items.find((x) => /^Key word/.test(x)), '.kw-text', W.kw]]) {
      await edit(name); const got = await p.evaluate((sel) => (document.querySelector('.ss-overlay ' + sel) || {}).value, sel); check(got === w, '3: Edit on ' + name + ' opens: ' + got); await shot('cv-edit');
      await p.evaluate(() => { const o = [...document.querySelectorAll('.ss-overlay')].pop(); o.querySelector('.ss-prev').click(); }); check(await until(() => !!document.querySelector('.cv-panel .cv-item') && document.querySelectorAll('.ss-overlay').length === 1, 10000), '3: no way back from ' + name); await p.waitForTimeout(400); }
    for (const name of ['X.1', 'A · Words', items.find((x) => /How they correspond/.test(x))]) { await p.click('.cv-panel .ss-stops [data-stop="' + (name === 'X.1' ? 'e3' : 'e0') + '"]'); await p.waitForTimeout(500); await edit(name); const w = name === 'A · Words' ? W.words : name === 'X.1' ? W.part : W.corr;
      check(await until(`[...document.querySelectorAll('textarea')].some((t) => t.getClientRects().length && t.value === ${JSON.stringify(w)})`, 10000), '3: Edit on ' + name + ' does not open its box');
      await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length && /Back to Chapter study/.test(b.textContent)).pop().click()); check(await until(() => !!document.querySelector('.cv-panel .cv-item'), 10000), '3: no way back from ' + name); await p.waitForTimeout(400); }
    // 4: × leaves the reader, with no window under it; and Back after another chapter leads to the same section
    await p.click('.cv-panel .close'); await p.waitForTimeout(600); check(await p.evaluate(() => ![...document.querySelectorAll('body > .overlay')].some((o) => o.getClientRects().length)), '4: × leaves a window open');
    await tool(); await p.click('.cv-panel .ss-stops [data-stop="e2"]'); await p.waitForTimeout(3500); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('#sb-back-top').click());
    check(await until(() => (document.querySelector('.cv-panel .ss-stops [aria-current]') || {}).textContent === 'C', 15000), '4: after a restart Back does not lead to the same section');
    // 5: all the boxes; no outline; a phone
    await p.click('.cv-all'); check(await until(() => !document.querySelector('.cv-panel') && [...document.querySelectorAll('.cs-panel')].some((o) => o.getClientRects().length), 15000), '5: All the boxes does not open');
    // 5b (v8.69.2): left there, after a restart Back leads to Chapter study beside his notes, not to the screen of boxes, and is used up; so does the button under a verse, at its section
    await p.waitForTimeout(3500); await start(4); await p.evaluate(() => document.querySelector('#sb-back-top').click()); check(await until(() => !!document.querySelector('.cv-panel .cv-item') && ![...document.querySelectorAll('.cs-panel')].some((o) => o.getClientRects().length), 15000), '5b: Back leads to the screen of boxes'); await p.click('.cv-panel .close'); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('.verse-actions [data-act="chapter-summary"][data-key="ezr.4.7"]').click()); check(await until(() => (document.querySelector('.cv-panel .ss-stops [aria-current]') || {}).textContent === 'C', 10000), '5b: Chapter study under verse 7 does not open at section C');
    await start(10); await tool(); v = await see(); await shot('cv-none'); check(/no outline yet/.test(v.t) && v.vs.split(',').length === 44, '5: a chapter with no outline: ' + v.t.slice(0, 200));
    await p.setViewportSize({ width: 390, height: 780 }); await start(4); await tool(); await shot('cv-phone'); check((await see()).wide, '5: runs off the side of a phone');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Chapter study:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Chapter study shows a section beside everything he wrote about it, each a tap from its box and back, and looking changes nothing');
})().catch((e) => { console.error(e); process.exit(1); });

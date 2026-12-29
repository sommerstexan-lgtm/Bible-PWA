// Check: half a verse (v8.69.1, verse-halves.js): Nehemiah 1:11a (B′) and 11b (A′) each show only what he wrote about their own half; and the
//  sidebar can be scrolled to its end, also after looking for a tool, with the narrator bar open.
//
// Needs Playwright with Chromium. Run:  node checks/verse-halves-browser.js   (exit code 1 when wrong)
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

    const O = 'A 1-4 "in Shushan the palace"\nB 5-6a "Let thine ear now be attentive"\nC 6b-7 "confess the sins"\nX 8-9 "Remember, I beseech thee"\nC′ 10 "whom thou hast redeemed"\nB′ 11a "let now thine ear be attentive"\nA′ 11b "the king\'s cupbearer"';
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.setNote('neh.1.11', "I am the king's cupbearer.", []); await st.setNote('neh.1.6', 'He prayed day and night. He confessed the sins of Israel.', []); });
    const neh = async () => { for (let i = 0; i < 4; i++) { await p.evaluate(async () => (await import('/storage.js')).saveLastPosition({ bookId: 'neh', chapter: 1 })); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); if (await p.evaluate(() => /Nehemiah 1/.test(document.getElementById('header-title').textContent))) return; } };
    await neh(); await p.evaluate(() => document.querySelector('.sb-tool[data-sb="edit-structure"]').click()); await p.waitForSelector('body > .overlay textarea'); await p.fill('body > .overlay textarea', O); await p.click('text=Save outline'); await p.waitForTimeout(1500); await neh();
    // 1: his own case: B′ (11a) shows its verse, not the key point about 11b; A′ (11b) shows it
    await p.evaluate(() => document.querySelector('#sb-steps [data-step="sections"]').click()); await p.waitForSelector('.ss-panel .ss-stops');
    const left = async (name) => { await p.evaluate((n) => [...document.querySelectorAll('.ss-stops button')].find((b) => b.textContent === n).click(), name); await p.waitForTimeout(600); return p.evaluate(() => document.querySelector('.ss-left').innerText); };
    let t = await left('B′'); await shot('half-b'); check(!/cupbearer/.test(t) && /prayer of thy servant/.test(t), '1: B′ (11a) shows: ' + t);
    t = await left('A′'); check(/11b/.test(t) && /I am the king's cupbearer\./.test(t), '1: A′ (11b) shows: ' + t);
    // 2: a key point about both halves: each sentence with its own
    t = await left('B'); check(/He prayed day and night/.test(t) && !/confessed/.test(t), '2: B (5-6a) shows: ' + t); t = await left('C'); check(/confessed the sins/.test(t) && !/day and night/.test(t), '2: C (6b-7) shows: ' + t);
    await p.click('.ss-panel .close'); await p.waitForTimeout(500);
    // 3: Chapter study the same; and the key point itself is whole
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]').click()); await p.waitForSelector('.cv-panel .ss-stops'); await p.waitForTimeout(500);
    const right = async (id) => { await p.click('.cv-panel [data-stop="' + id + '"]'); await p.waitForTimeout(500); return p.evaluate(() => document.querySelector('.cv-right').innerText); };
    check(!/cupbearer/.test(await right('e5')) && /cupbearer/.test(await right('e6')), '3: Chapter study shows it with the wrong half'); await p.click('.cv-panel .close');
    check(await p.evaluate(async () => (await (await import('/storage.js')).getNoteRecord('neh.1.6')).text === 'He prayed day and night. He confessed the sins of Israel.'), '3: the key point was changed');
    // 4: what words can and cannot tell
    const r4 = await p.evaluate(async () => { const { pointFor } = await import('/verse-halves.js'), full = "Let him hear the prayer of thy servant. For I was the king's cupbearer.", at = full.indexOf('For'), f = (x, h) => pointFor(x, { number: 11, fullText: full, keep: h === 'a' ? [0, at] : [at, full.length] }); return [f('He waits.', 'a'), f('He waits.', 'b'), f('The servant who prayed was the cupbearer.', 'a'), f('The servant who prayed was the cupbearer.', 'b'), f('11b: his work.', 'a'), f('', 'a')]; });
    check(JSON.stringify(r4) === JSON.stringify(['He waits.', 'He waits.', 'The servant who prayed was the cupbearer.', 'The servant who prayed was the cupbearer.', '', '']), '4: ' + JSON.stringify(r4));
    // 5: the sidebar with the narrator bar open: its last row, and what is found, can be reached
    await p.evaluate(() => { document.querySelector('#btn-listen').click(); }); await until(() => !document.getElementById('narr-bar').hidden, 10000); await p.waitForTimeout(800); await p.evaluate(() => document.querySelectorAll('body > .overlay').forEach((o) => o.remove()));
    await p.click('#sb-find'); await p.keyboard.type('dic'); await p.waitForTimeout(400); await p.mouse.move(100, 350); await shot('side-find');
    const s5 = () => p.evaluate(() => { const s = document.getElementById('study-sidebar'), top = document.getElementById('narr-bar').getBoundingClientRect().top, b = [...s.querySelectorAll('button')].filter((x) => x.checkVisibility()), last = b[b.length - 1].getBoundingClientRect(), f = s.querySelector('#sb-results .sb-tool'); return { end: s.getBoundingClientRect().bottom <= top + 1, last: last.bottom <= top + 1, found: !!f && f.getBoundingClientRect().bottom <= top + 1 }; });
    let q = await s5(); check(q.end && q.found, '5: what is found is not in sight: ' + JSON.stringify(q)); for (let i = 0; i < 15; i++) await p.mouse.wheel(0, 300); await p.waitForTimeout(600); q = await s5(); check(q.last, '5: with words in Find a tool the end cannot be reached');
    await p.fill('#sb-find', ''); await p.waitForTimeout(300); check(await p.evaluate(() => !!document.getElementById('sb-steps').getClientRects().length), '5: the steps do not come back'); for (let i = 0; i < 25; i++) await p.mouse.wheel(0, 300); await p.waitForTimeout(600); check((await s5()).last, '5: the last row stays under the narrator bar');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Half a verse:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: a split verse shows with each section only what he wrote about its own half; the sidebar scrolls to its end over the narrator bar');
})().catch((e) => { console.error(e); process.exit(1); });

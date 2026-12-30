// Check: a step opens where he was in it, and closing it leaves a way back (v8.75.0, step-place.js).
//  The owner closed his note on Nehemiah 3:26 and Verses opened at verse 12, one he had left blank. His case, then the same for every step.
//
// Needs Playwright with Chromium. Run:  node checks/step-place-browser.js   (exit code 1 when wrong)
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
    p.on('pageerror', (e) => errs.push(e.message)); if (process.env.LOG) p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('ezr'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ezra-4-structure.json'), 'utf8'));
    await p.evaluate(async (F) => {
      const st = await import('/storage.js'); await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 }));
      F.structure.elements.forEach((e) => { e.answers = ['', '', '', '', '']; }); await st.saveLiteraryStructure('ezr.4', F.outlineText, F.structure);
      for (let v = 1; v <= 19; v++) if (v !== 12) await st.setNote('ezr.4.' + v, 'Point ' + v + '.');
      await st.setNote('ezr.5.9', 'One note from long ago.');
      await st.setKeyWords('ezr.4', ['adversaries', 'build'].map((t, i) => ({ id: 'k' + i, kind: 'ws', ck: 'ezr.4', text: t, phrase: t, scope: { type: 'chapter' }, why: '', rank: 'key' })));
    }, F);
    const start = async (c) => { for (let i = 0; i < 4; i++) { await p.evaluate(async (c) => (await import('/storage.js')).saveLastPosition({ bookId: 'ezr', chapter: c }), c).catch(() => {}); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(600); if (await p.evaluate((c) => document.querySelector('.chapter-bar-title').textContent.includes('Ezra ' + c), c)) return; } };
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/pl-' + n + '.png' }); };
    const step = async (id, sel) => { await p.evaluate((id) => document.querySelector('#sb-steps [data-step="' + id + '"]').click(), id); await p.waitForSelector(sel, { timeout: 20000 }); await p.waitForTimeout(500); };
    const verse = () => p.evaluate(() => ((document.querySelector('.vn-panel h2') || {}).textContent || 'none').replace(/^Ezra /, ''));
    const pill = () => p.evaluate(() => [...document.querySelectorAll('.step-back .back-pill-go')].map((b) => b.textContent).join('|'));
    const side = (id) => p.evaluate((id) => (document.querySelector('#sb-steps [data-step="' + id + '"] small') || {}).textContent || '', id);
    await p.setViewportSize({ width: 1366, height: 599 }); await start(4);
    // 1: his chapter, with no place kept yet (as after the update): the verse he had come to, not the one he left blank
    await step('verses', '.vn-panel'); check(await verse() === '4:19', '1: with verse 12 left blank it opens at ' + await verse());
    await p.click('.vn-nav [data-vn-go="20"]'); await p.waitForTimeout(600); await p.click('#note-text'); await p.keyboard.type('Half a thought');
    // 2: closed with ×: the way back is on the screen, and leads to the verse and the words; so does the step, and the sidebar names it
    await p.click('.vn-panel .close'); await p.waitForTimeout(700); await shot('pill');
    check(await pill() === '← Back to Ezra 4:20', '2: closed, the way back is: ' + (await pill() || 'none')); check(await side('verses') === '4:20', '2: the sidebar does not say where he is: ' + await side('verses'));
    await p.click('.step-back .back-pill-go'); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400); check(await verse() === '4:20' && await p.inputValue('#note-text') === 'Half a thought' && !(await pill()), '2: the way back opens ' + await verse());
    await p.click('.vn-panel .close'); await p.waitForTimeout(400); await step('verses', '.vn-panel'); check(await verse() === '4:20' && !(await pill()), '2: the step opens ' + await verse() + ', or the button stays');
    // a tap outside, and the narrator bar
    await p.evaluate(() => { document.body.classList.add('narr-on'); document.documentElement.style.setProperty('--narr-h', '64px'); }); await p.mouse.click(15, 300); await p.waitForTimeout(700);
    if (await verse() === 'none') check(await pill() === '← Back to Ezra 4:20' && await p.evaluate(() => document.querySelector('.step-back').getBoundingClientRect().bottom <= innerHeight - 64), '2: a tap outside closed it with no way back above the narrator bar');
    else { await p.click('.vn-panel .close'); await p.waitForTimeout(400); }
    await p.click('.step-back .back-pill-x'); check(!(await pill()), '2: ✕ does not take it away'); await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); });
    // 3: the app started again: still there
    await start(4); await step('verses', '.vn-panel'); check(await verse() === '4:20', '3: after a restart it opens ' + await verse());
    // a look at another verse's note from the reader does not move his place; writing there does
    await p.click('.vn-panel .close'); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('.verse-actions [data-act="note"][data-key="ezr.4.3"]').click()); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('#sb-steps [data-step="verses"]').click()); await p.waitForFunction(() => /4:20/.test((document.querySelector('.vn-panel h2') || {}).textContent), null, { timeout: 8000 }).catch(() => {}); check(await verse() === '4:20', '3: a look at verse 3 moved his place: ' + await verse());
    // 4: Sections: the section he was in, from the step, from the button, and after a restart
    await step('sections', '.ss-text'); const stop = await p.evaluate(() => { const b = document.querySelectorAll('.ss-stops [data-stop^="e"]')[2]; b.click(); return b.dataset.stop; }); await p.waitForTimeout(600); const here = () => p.evaluate(() => (document.querySelector('.ss-stops [aria-current]') || document.querySelector('.ss-stops .is-here') || {}).dataset?.stop || document.querySelector('.ss-text')?.dataset.ei);
    const at = await here(); await p.click('.ss-overlay .close'); await p.waitForTimeout(600); await shot('sect'); check(await p.evaluate(() => { const t = document.getElementById('app-status-toast'), b = document.querySelector('.step-back'); return !t || t.hidden || !b || t.getBoundingClientRect().bottom <= b.getBoundingClientRect().top; }), '4: the message stands behind the button'); check(/^← Back to Section /.test(await pill()), '4: Sections closed: ' + (await pill() || 'no way back')); await p.click('.step-back .back-pill-go'); await p.waitForSelector('.ss-text'); await p.waitForTimeout(500); check(await here() === at, '4: back leads to ' + await here() + ', not ' + at);
    await p.click('.ss-overlay .close'); await start(4); await step('sections', '.ss-text'); check(await here() === at, '4: after a restart Sections opens ' + await here() + ', not ' + at + ' (' + stop + ')');
    // 5: Key words: the word that was open; Teaching point
    await step('words', '.kw-panel'); await p.click('.kw-word[data-id="k1"]'); await p.waitForSelector('.kw-text'); await p.click('.kw-panel .close'); await p.waitForTimeout(400); check(await pill() === '← Back to Key words', '5: Key words closed: ' + (await pill() || 'no way back')); await p.click('.step-back .back-pill-go'); await p.waitForSelector('.kw-text'); check(await p.evaluate(() => document.querySelector('.kw-word.is-on').dataset.id === 'k1'), '5: not the word that was open');
    await step('teaching', '.tf-panel'); await p.click('.tf-panel .close'); await p.waitForTimeout(400); check(await pill() === '← Back to Teaching point', '5: Teaching point closed: ' + (await pill() || 'no way back')); await p.click('.step-back .back-pill-go'); check(await p.waitForSelector('.tf-panel', { timeout: 15000 }).then(() => true, () => false), '5: the way back to Teaching point does not open it'); await p.click('.tf-panel .close');
    // 6: another chapter: the button goes; a chapter not begun begins at verse 1, whatever single note it has
    await p.evaluate(() => document.getElementById('btn-next') ? document.getElementById('btn-next').click() : null); await start(5); check(!(await pill()), '6: the button follows to another chapter'); await step('verses', '.vn-panel'); check(await verse() === '5:1', '6: a chapter not begun opens at ' + await verse()); await p.click('.vn-panel .close');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Where he was:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every step opens where he was in it, also after a restart, and closing one leaves the way back');
})().catch((e) => { console.log(e); process.exit(1); });

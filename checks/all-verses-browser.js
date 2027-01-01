// Check: every verse with its note on one page (v8.76.0, all-verses-view.js).
//  The owner, at the 21st of 32 verses: "having to tap one at a time is a pain". The notes are the same ones: none is changed by looking, none is lost.
//
// Needs Playwright with Chromium. Run:  node checks/all-verses-browser.js   (exit code 1 when wrong)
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
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.setNote('ezr.4.7', 'Seven.  \nTwo lines.', ['img1'], '4:7-8'); await st.setNote('ezr.4.11', '11a: The copy of the letter.\n11b: They call themselves servants.'); await st.setNote('ezr.4.17', '', []); await st.setNote('ezr.4.18', '', []); await st.saveSharedNote({ id: null, text: 'One note for two verses.', verseKeys: ['ezr.4.17', 'ezr.4.18'], imageIds: [] }); });
    const notes = () => p.evaluate(async () => { const st = await import('/storage.js'); return JSON.stringify([(await st.getNotesForChapter('ezr', 4)).map((n) => [n.key, n.text, n.imageIds, n.range]), (await st.getAllSharedNotes()).map((n) => [n.verseKeys, n.text])]); });
    const note = (v) => p.evaluate(async (v) => { const st = await import('/storage.js'), s = await st.findSharedNoteForVerse('ezr.4.' + v), r = await st.getNoteRecord('ezr.4.' + v); return s ? s.text : r ? r.text : ''; }, v);
    const box = (s) => '.av-row[data-stop="' + s + '"] textarea', now = () => p.evaluate(() => { const a = document.activeElement.closest('.av-row'); return (document.querySelector('.av-nums [aria-current]') || {}).textContent + '/' + (a ? a.dataset.stop : 'none'); });
    await p.setViewportSize({ width: 1366, height: 599 }); await start(4); const before = await notes();
    // 1: from a verse's note, one tap: every verse, at that verse, his note beside it; opened and left, no note is changed
    await step('verses', '.vn-panel'); await p.click('.vn-all'); await p.waitForSelector('.av-panel'); await p.waitForTimeout(700); await shot('all');
    check(await now() === '19/19', '1: it opens at ' + await now());
    check(await p.evaluate(() => { const c = [...document.querySelectorAll('.av-nums button')].map((b) => b.textContent); return c.includes('1') && c.includes('24') && c.includes('11a') && c.includes('11b') && !c.includes('11') && c.length === document.querySelectorAll('.av-row').length; }), '1: not every verse is there');
    for (const narr of [false, true]) {
      await p.evaluate((on) => { document.body.classList.toggle('narr-on', on); if (on) document.documentElement.style.setProperty('--narr-h', '64px'); else document.documentElement.style.removeProperty('--narr-h'); window.dispatchEvent(new Event('resize')); }, narr); await p.waitForTimeout(400); await p.click('.av-nums [data-go="13"]'); await p.waitForTimeout(400); await shot('all-' + narr);
      const v = await p.evaluate(() => { const l = document.querySelector('.av-list').getBoundingClientRect(), n = document.querySelector('.av-panel .ss-nav').getBoundingClientRect(), k = document.querySelector('.av-nums'); return { rows: [...document.querySelectorAll('.av-row')].filter((r) => { const a = r.getBoundingClientRect(); return a.top >= l.top - 2 && a.bottom <= l.bottom + 2; }).length, nav: n.bottom <= innerHeight - (document.body.classList.contains('narr-on') ? 64 : 0) && l.bottom <= n.top + 1, nums: k.scrollHeight <= k.clientHeight + 1 }; });
      check(v.rows >= 2 && v.nav && v.nums, '1: on his screen' + (narr ? ', narrator' : '') + ': ' + JSON.stringify(v));
    }
    await p.click('.av-panel .close'); await p.waitForTimeout(900); check(await notes() === before, '1: opened and left, a note was changed'); check(/Back to Ezra 4:19$/.test(await pill()), '1: closed, the way back is ' + (await pill() || 'none'));
    // 2: write, Tab, write, a number, write, closed at once: all kept; the step opens this page at that verse, after a restart too
    await step('verses', '.av-panel'); check(await now() === '19/19', '2: the step opens at ' + await now()); await p.click('.av-nums [data-go="13"]'); await p.keyboard.type(' Thirteen more.'); await p.keyboard.press('Tab'); check(await now() === '14/14', '2: Tab leads to ' + await now()); await p.keyboard.type(' Fourteen more.');
    await p.click('.av-nums [data-go="22"]'); await p.keyboard.type('Verse twenty-two.'); check(await p.evaluate(() => document.querySelector('.av-nums [data-go="22"]').classList.contains('is-done')), '2: a verse written does not turn green'); await p.click('.av-panel .close'); await p.waitForTimeout(900);
    check(await note(13) === 'Point 13. Thirteen more.' && await note(14) === 'Point 14. Fourteen more.' && await note(22) === 'Verse twenty-two.', '2: not kept: ' + [await note(13), await note(14), await note(22)].join(' | '));
    await start(4); await step('verses', '.av-panel'); check(await now() === '22/22', '2: after a restart it opens at ' + await now());
    // 3: the picture and the range of a note stay; half a verse keeps the other half; a note of two verses is one note
    await p.click(box(7)); await p.keyboard.press('Control+End'); await p.keyboard.type(' More.'); await p.click(box('11b')); await p.keyboard.press('Control+End'); await p.keyboard.type(' More.'); await p.click(box(17)); await p.keyboard.press('Control+End'); await p.keyboard.type(' More.'); await p.keyboard.press('Tab'); await p.waitForTimeout(700);
    const r7 = await p.evaluate(async () => { const r = await (await import('/storage.js')).getNoteRecord('ezr.4.7'); return JSON.stringify([r.text, r.imageIds, r.range]); }); check(r7 === JSON.stringify(['Seven.  \nTwo lines. More.', ['img1'], '4:7-8']), '3: the note on verse 7 is now ' + r7);
    check(await note(11) === '11a: The copy of the letter.\n11b: They call themselves servants. More.', '3: verse 11 is now ' + await note(11)); check(await note(17) === 'One note for two verses. More.' && await p.inputValue(box(18)) === 'One note for two verses. More.' && await note(18) === await note(17), '3: a note two verses share is not one note any more');
    // 4: one verse by itself over the page, and back
    await p.click('.av-row[data-stop="19"] .av-one'); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400); await p.click('#note-text'); await p.keyboard.press('Control+End'); await p.keyboard.type(' From its own window.'); await p.click('.vn-panel .close'); await p.waitForFunction(() => /own window/.test(document.querySelector('.av-row[data-stop="19"] textarea').value), null, { timeout: 8000 }).catch(() => {}); check(/own window/.test(await p.inputValue(box(19))) && !(await pill()), '4: what was written in the verse’s own window is not on the page');
    // scrolled by hand: the number follows; a word tapped opens its card
    await p.evaluate(() => { document.activeElement.blur(); document.querySelector('.av-list').scrollTop = 0; }); await p.waitForTimeout(500); check(/^1\//.test(await now()), '4: scrolled to the top, the number says ' + await now());
    // 5: Back to one at a time, remembered
    await p.click('.av-nums [data-go="20"]'); await p.keyboard.type(' On.'); await p.click('.av-panel .ss-prev'); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400); check(await verse() === '4:20' && !(await p.$('.av-panel')), '5: one at a time opens ' + await verse()); await p.click('.vn-panel .close'); await p.waitForTimeout(300); await step('verses', '.vn-panel'); check(await verse() === '4:20', '5: his choice is not remembered'); await p.click('.vn-panel .close');
    // 6: what happened to him: a sentence begun in verse 12, All verses, verse 10 looked at to copy a name: every way back is verse 12
    const foot = () => p.evaluate(() => [...document.querySelectorAll('.av-panel .ss-nav > button')].filter((b) => b.getClientRects().length).map((b) => b.textContent).join('|'));
    const caret = (s) => p.evaluate((s) => document.querySelector(s).selectionStart + '/' + document.querySelector(s).value.length, s);
    await start(4); await step('verses', '.vn-panel'); await p.click('.vn-all'); await p.waitForSelector('.av-panel'); await p.waitForTimeout(400); await p.click('.av-nums [data-go="12"]'); await p.keyboard.type('They say that he'); await p.click('.av-panel .ss-prev'); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(500);
    check(await verse() === '4:12' && await caret('#note-text') === '16/16', '6: verse 12 opens as ' + await verse() + ', cursor ' + await caret('#note-text'));
    const look = { scroll: () => p.evaluate(() => { const l = document.querySelector('.av-list'), r = document.querySelector('.av-row[data-stop="9"]'); document.activeElement.blur(); l.scrollTop += r.getBoundingClientRect().top - l.getBoundingClientRect().top; }), number: () => p.click('.av-nums [data-go="9"]'), box: async () => { await p.click('.av-nums [data-go="9"]'); await p.click(box(9)); await p.keyboard.press('Control+a'); }, words: async () => { await look.scroll(); await p.waitForTimeout(300); await p.evaluate(() => { const r = document.createRange(), n = [...document.querySelector('.av-row[data-stop="9"] .vn-verse').childNodes].find((x) => /Shimshai/.test(x.nodeValue || '')), i = n.nodeValue.indexOf('Shimshai'); r.setStart(n, i); r.setEnd(n, i + 19); getSelection().removeAllRanges(); getSelection().addRange(r); }); } };
    for (const how of Object.keys(look)) {
      await p.click('.vn-all'); await p.waitForSelector('.av-panel'); await p.waitForTimeout(400); check(await now() === '12/12' && await foot() === 'One verse at a time|Verses done ›', '6: ' + how + ': before looking: ' + await now() + ' ' + await foot());
      await p.evaluate((s) => document.querySelector(s).setSelectionRange(4, 4), box(12)); await look[how](); await p.waitForTimeout(500); if (how === 'scroll') await shot('away');
      check(/^9\//.test(await now()) && await foot() === 'Verse 12 by itself|← Back to verse 12|Verses done ›', '6: ' + how + ': looking at 9: ' + await now() + ' ' + await foot());
      if (how === 'words') { await shot('away-words'); check(await p.evaluate(() => { const f = document.querySelector('.ph-float'), a = f && f.getBoundingClientRect(); return !!a && a.width > 0 && [...document.querySelectorAll('.av-panel .ss-nav > button')].every((b) => { const c = b.getBoundingClientRect(); return c.right <= a.left || c.left >= a.right || c.bottom <= a.top || c.top >= a.bottom; }); }), '6: Find this phrase is missing or lies over a button'); }
      await p.click('.av-back'); await p.waitForTimeout(400); check(await now() === '12/12' && await caret(box(12)) === '4/16' && await foot() === 'One verse at a time|Verses done ›', '6: ' + how + ': back in the page: ' + await now() + ', cursor ' + await caret(box(12)) + ' ' + await foot());
      await look[how](); await p.waitForTimeout(500); await p.click('.av-panel .close'); await p.waitForTimeout(600); check(/Back to Ezra 4:12$/.test(await pill()), '6: ' + how + ': after × the way back is ' + await pill());
      await p.click('.step-back .back-pill-go'); await p.waitForSelector('.av-panel'); await p.waitForTimeout(400); check(await now() === '12/12', '6: ' + how + ': the green button leads to ' + await now());
      await look[how](); await p.waitForTimeout(500); await p.click('.av-panel .ss-prev'); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400); check(await verse() === '4:12' && await caret('#note-text') === '16/16', '6: ' + how + ': by itself opens ' + await verse() + ', cursor ' + await caret('#note-text'));
    }
    // written in the other verse: that one is his now; and on a phone both buttons fit
    await p.click('.vn-all'); await p.waitForSelector('.av-panel'); await p.waitForTimeout(400); await look.number(); await p.keyboard.type(' More.'); check(await foot() === 'One verse at a time|Verses done ›', '6: after writing in 9: ' + await foot());
    await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(300); await look.number(); await p.click('.av-nums [data-go="20"]'); await p.waitForTimeout(400); await shot('away-phone');
    check(await p.evaluate(() => { const b = [...document.querySelectorAll('.av-panel .ss-nav > button')]; return b.length === 3 && b.every((x) => { const a = x.getBoundingClientRect(); return a.width > 40 && a.left >= 0 && a.right <= innerWidth && a.bottom <= innerHeight && x.scrollWidth <= x.clientWidth + 1; }); }), '6: on a phone the buttons do not fit');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('All verses:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every verse stands with its note on one page; writing, Tab and the numbers work, and every note is kept whole');
})().catch((e) => { console.log(e); process.exit(1); });

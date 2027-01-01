// Check: Chapter points (v8.84.0, chapter-points.js). The owner's Nehemiah 1-6 never showed: the list read only the optional point in 2
//  sentences. Every lesson shows, in order, on the book in the reader; the words have the screen; Edit leads to the box and back.
//
// Needs Playwright with Chromium. Run:  node checks/chapter-points-browser.js   (exit code 1 when wrong)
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
    p.on('pageerror', (e) => errs.push(e.message)); if (process.env.LOG) p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('ezr'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    await p.evaluate(async () => {
      const st = await import('/storage.js');
      const make = (t) => ({ type: 'chiasm', center: '', v: 1, elements: ['A', 'B', 'A′'].map((label, i) => ({ label, range: ['1', '2', '3'][i], note: 'Made up', answers: ['', '', '', '', ''] })), groups: [], teaching: t });
      const put = (k, t) => st.saveLiteraryStructure(k, 'A 1 Made up\nB 2 Made up\nA′ 3 Made up', make(t));
      const long = (n) => 'Lesson ' + n + ': seek God first, and ask him for the strength to finish the work he gave you, whatever the enemy says of it.';
      await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 }));
      for (const c of [10, 1, 2, 3, 4, 5]) await put('neh.' + c, { text: long(c) + '\n\nWhat scripture says: "The joy of the Lord" (Nehemiah 8:10), for ' + c + '.', point: '', checks: {} }); // as the Teaching point step keeps it
      await put('neh.6', { text: 'What scripture says: only the verses, no lesson yet.', point: '', checks: {} }); await put('neh.7', {});
      await put('ezr.3', { text: 'The long lesson of Ezra 3.', point: 'The short point of Ezra 3.', checks: {} }); await put('ezr.4', { text: 'An old lesson, in one piece.', point: '', checks: {} });
      await put('jhn.3', { text: 'A lesson from John.', point: '', checks: {} });
      await st.saveGeneralNote({ title: 'Nehemiah 4 — Made-up name', category: 'Chapter overviews', text: 'x' });
      await st.saveLastPosition({ bookId: 'neh', chapter: 7 });
    });
    const start = async () => { await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(600); };
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
    const open = async () => { await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-points"]').click()); await p.waitForSelector('.cpl-row'); await p.waitForTimeout(300); };
    const rows = () => p.evaluate(() => [...document.querySelectorAll('.cpl-row h4')].map((h) => h.textContent.trim()).join('|'));
    const text = (b, c) => p.evaluate(([b, c]) => { const r = document.querySelector('.cpl-row[data-b="' + b + '"][data-c="' + c + '"]'); return r ? r.querySelector('.cpl-text').textContent + '~' + ((r.querySelector('.cpl-more') || {}).textContent || '') : 'none'; }, [b, c]);
    const row = (c) => '.cpl-row[data-b="neh"][data-c="' + c + '"] ';
    const reader = () => p.evaluate(() => document.querySelector('.chapter-bar-title').textContent);
    await start();
    // 1: what happened to him: lessons written in the Teaching point step, and the list had none of Nehemiah
    await open(); await shot('cpl');
    check(await rows() === 'Nehemiah 1|Nehemiah 2|Nehemiah 3|Nehemiah 4 Made-up name|Nehemiah 5|Nehemiah 10', '1: in Nehemiah it shows: ' + await rows());
    check(/^Lesson 2: .*of it\.~What scripture says"The joy.*for 2\.$/.test(await text('neh', 2)), '1: Nehemiah 2 reads: ' + await text('neh', 2));
    check(await p.evaluate(() => [...document.querySelectorAll('.cpl-books button')].map((b) => b.textContent).join('|')) === 'All 9|Ezra 2|Nehemiah 6|John 1', '1: the books: ' + await p.evaluate(() => document.querySelector('.cpl-books').textContent));
    check(await p.evaluate(() => [...document.querySelectorAll('.cpl-write')].map((b) => b.textContent).join('|')) === 'Nehemiah 6|Nehemiah 7', '1: with no lesson yet: ' + await p.evaluate(() => (document.querySelector('.cpl-without') || {}).textContent));
    // 2: his screen, with the narrator bar too: the words have it, the search box is one he can read, nothing cut off at the side
    for (const narr of [false, true]) {
      await p.evaluate((on) => { document.body.classList.toggle('narr-on', on); if (on) document.documentElement.style.setProperty('--narr-h', '64px'); else document.documentElement.style.removeProperty('--narr-h'); }, narr); await p.waitForTimeout(200); if (narr) await shot('cpl-narr');
      const v = await p.evaluate(() => { const l = document.querySelector('.cpl-list').getBoundingClientRect(), P = document.querySelector('.cpl-panel').getBoundingClientRect(), q = document.querySelector('.cpl-q').getBoundingClientRect(), t = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize); return { list: l.height / P.height, end: P.bottom, q: q.height, qw: q.width, fq: t('.cpl-q'), ft: t('.cpl-text'), rows: [...document.querySelectorAll('.cpl-row .cpl-text')].filter((r) => r.getBoundingClientRect().bottom <= l.bottom).length, side: document.querySelector('.cpl-list').scrollWidth - document.querySelector('.cpl-list').clientWidth }; });
      check(v.list > 0.66 && v.end <= 599 - (narr ? 64 : 0) && v.q >= 44 && v.q <= 60 && v.qw >= 200 && v.fq >= 16 && v.ft >= v.fq && v.rows >= 2 && v.side <= 0, '2: on his screen' + (narr ? ', narrator' : '') + ': ' + JSON.stringify(v));
    }
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); });
    // 3: every book; the short point where he wrote one; an old lesson whole; the search
    await p.click('.cpl-books [data-book=""]'); check(/^Ezra 3\|Ezra 4\|Nehemiah 1\|.*\|John 3$/.test(await rows()), '3: all: ' + await rows());
    check(await text('ezr', 3) === 'The short point of Ezra 3.~Your teaching pointThe long lesson of Ezra 3.' && await text('ezr', 4) === 'An old lesson, in one piece.~', '3: Ezra reads: ' + await text('ezr', 3) + ' / ' + await text('ezr', 4));
    await p.fill('.cpl-q', 'made-up name'); check(await rows() === 'Nehemiah 4 Made-up name', '3: the search finds ' + await rows()); await p.fill('.cpl-q', 'zzz'); check(await p.evaluate(() => /None of your points/.test(document.querySelector('.cpl-list').textContent)), '3: nothing found is not said'); await p.fill('.cpl-q', '');
    // 4: Edit: to the box, a word added, back to the same place, the reader where it was
    await p.click('.cpl-books [data-book="neh"]'); await p.evaluate(() => { document.querySelector('.cpl-row[data-c="5"]').scrollIntoView({ block: 'center' }); }); const top = await p.evaluate(() => document.querySelector('.cpl-list').scrollTop);
    await p.click(row(5) + '.cpl-edit'); await p.waitForSelector('.tf-learn', { timeout: 20000 }); await p.waitForTimeout(500); check(/Nehemiah 5/.test(await p.textContent('.tf-panel h2')) && /Chapter points/.test(await p.textContent('.tf-panel .ss-prev')), '4: Edit opens ' + await p.textContent('.tf-panel h2') + ', back: ' + await p.textContent('.tf-panel .ss-prev'));
    await p.click('.tf-learn'); await p.keyboard.press('Control+End'); await p.keyboard.type(' Added.'); await p.click('.tf-panel .ss-prev'); await p.waitForSelector('.cpl-row', { timeout: 20000 }); await p.waitForTimeout(600); await shot('cpl-back');
    check(/ Added\.~/.test(await text('neh', 5)) && Math.abs(await p.evaluate(() => document.querySelector('.cpl-list').scrollTop) - top) < 3 && /Nehemiah 7/.test(await reader()), '4: back: ' + await text('neh', 5) + ', at ' + await p.evaluate(() => document.querySelector('.cpl-list').scrollTop) + ' of ' + top + ', reader ' + await reader());
    check(await p.evaluate(() => { const r = document.querySelector('.cpl-q').getBoundingClientRect(); return document.elementFromPoint(r.x + 20, r.y + 20) === document.querySelector('.cpl-q') && !/minimized/.test((document.getElementById('app-status-toast') || {}).textContent || ''); }), '4: something lies over the list');
    // 5: the whole study of a chapter, read over the list; closed, the list is there
    await p.click(row(4) + '.cpl-study'); await p.waitForSelector('.cv-overlay .ss-panel'); await p.waitForTimeout(400); check(/Nehemiah 4/.test(await p.textContent('.cv-overlay h2')), '5: Open the study opens ' + await p.textContent('.cv-overlay h2')); await p.click('.cv-overlay .close'); await p.waitForTimeout(300); check(!!(await p.$('.cpl-row')) && /Nehemiah 7/.test(await reader()), '5: after the study the list is gone');
    // 6: a chapter with none: written from here; on a phone everything fits
    await p.click('.cpl-write[data-c="6"]'); await p.waitForSelector('.tf-learn', { timeout: 20000 }); await p.waitForTimeout(400); await p.click('.tf-learn'); await p.keyboard.type('A lesson now.'); await p.click('.tf-panel .ss-prev'); await p.waitForSelector('.cpl-row', { timeout: 20000 }); await p.waitForTimeout(400); check(await text('neh', 6) === 'A lesson now.~What scripture saysonly the verses, no lesson yet.', '6: Nehemiah 6 reads: ' + await text('neh', 6));
    await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(300); await shot('cpl-phone'); check(await p.evaluate(() => [...document.querySelectorAll('.cpl-panel button, .cpl-q, .cpl-text')].every((e) => { const a = e.getBoundingClientRect(); return !a.width || (a.left >= 0 && a.right <= innerWidth); })), '6: on a phone something is cut off');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Chapter points:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every chapter’s lesson is listed, in order, on the book he is in; Edit leads to its box and back to the same place');
})().catch((e) => { console.log(e); process.exit(1); });

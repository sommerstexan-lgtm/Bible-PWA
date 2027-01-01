// Check: a Copy button beside every verse and every note (v8.86.0, copy-button.js).
//  The owner: "I really need a copy button beside each verse and each note". A verse is copied as he quotes it, a note as he wrote it; nothing opens,
//  the box he writes in keeps its cursor, and the button's word is never part of the verse.
//
// Needs Playwright with Chromium. Run:  node checks/copy-button-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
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
      const st = await import('/storage.js'); await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 }));
      F.structure.elements.forEach((e) => { e.answers = ['What I wrote for ' + e.label + ', as it stands (Ezra 4:1).', '', '', '', '']; }); await st.saveLiteraryStructure('ezr.4', F.outlineText, F.structure);
      for (let v = 1; v <= 19; v++) if (v !== 12) await st.setNote('ezr.4.' + v, 'Point ' + v + '.');
      await st.setNote('ezr.5.9', 'One note from long ago.');
      await st.setKeyWords('ezr.4', ['adversaries', 'build'].map((t, i) => ({ id: 'k' + i, kind: 'ws', ck: 'ezr.4', text: t, phrase: t, scope: { type: 'chapter' }, why: '', rank: 'key' })));
    }, F);
    const start = async (c) => { for (let i = 0; i < 4; i++) { await p.evaluate(async (c) => (await import('/storage.js')).saveLastPosition({ bookId: 'ezr', chapter: c }), c).catch(() => {}); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(600); if (await p.evaluate((c) => document.querySelector('.chapter-bar-title').textContent.includes('Ezra ' + c), c)) return; } };
    const S = process.env.SHOTS, shot = async (n) => { if (S) await p.screenshot({ path: S + '/cp-' + n + '.png' }); };
    const step = async (id, sel) => { await p.evaluate((id) => document.querySelector('#sb-steps [data-step="' + id + '"]').click(), id); await p.waitForSelector(sel, { timeout: 20000 }); await p.waitForTimeout(900); };
    const clip = () => p.evaluate(() => navigator.clipboard.readText());
    // One tap: what is on the clipboard, and that the screen under it is still the same one
    const tap = async (sel, want, where) => {
      await p.evaluate(() => navigator.clipboard.writeText('nothing')); const b = p.locator(sel).first();
      if (!await b.count()) { bad.push(where + ': there is no Copy button'); return; }
      const before = await p.evaluate(() => [...document.querySelectorAll('.panel')].map((x) => x.className).join('|'));
      await b.click(); await p.waitForTimeout(250); const got = await clip();
      check(want instanceof RegExp ? want.test(got) : got === want, where + ': it copied ' + JSON.stringify(got));
      check(await b.evaluate((x) => x.classList.contains('is-done') && x.textContent === ''), where + ': it does not say Copied, or its word is in the verse');
      check(before === await p.evaluate(() => [...document.querySelectorAll('.panel')].map((x) => x.className).join('|')), where + ': the tap opened or closed something');
      const r = await b.evaluate((x) => { const q = x.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return [Math.round(q.width), Math.round(q.height), e === x]; });
      check(r[0] >= 60 && r[0] < 130 && r[1] >= 30 && r[2], where + ': the button is the wrong size or covered: ' + r);
    };
    const WA = 'What I wrote for A, as it stands (Ezra 4:1).', V1 = /^"Now when the adversaries of Judah .* unto the Lord God of Israel" \(Ezra 4:1\)$/, sel = (x) => x + ' .cp[data-cp="';
    await p.setViewportSize({ width: 1366, height: 599 }); await start(4);
    // the main page
    await tap('#main .verse[data-key="ezr.4.1"] .cp', V1, 'main page'); await shot('main');
    // the verse window: the cursor stays in the box, and what was copied goes in there
    await step('verses', '.vn-panel, .av-panel'); if (await p.locator('.av-panel').count()) { await p.click('.av-panel .ss-prev'); await p.waitForSelector('.vn-panel'); }
    await p.click('#note-text'); await p.keyboard.press('Control+End'); await tap(sel('.vn-panel .vn-verse') + 'verse"]', /^"[A-Z].*[a-z]" \(Ezra 4:\d+\)$/, 'verse window');
    const c = await clip(); check(await p.evaluate(() => document.activeElement.id === 'note-text'), 'verse window: the cursor left the box');
    const was = await p.inputValue('#note-text'); await p.keyboard.type(' '); await p.keyboard.press('Control+V'); check(await p.inputValue('#note-text') === was + ' ' + c, 'verse window: pasted, the box holds ' + await p.inputValue('#note-text'));
    await tap('.vn-panel .vn-gap .cp', (was + ' ' + c).trim(), 'verse window, the note'); await shot('verse'); await p.fill('#note-text', ''); check(!await p.locator('.vn-panel .vn-gap .cp').isVisible(), 'verse window: an empty note has a Copy button'); await p.fill('#note-text', was); await p.waitForTimeout(900);
    // All verses
    await p.click('.vn-panel .vn-all'); await p.waitForSelector('.av-panel'); await p.waitForTimeout(700);
    await tap('.av-row[data-stop="1"] .vn-verse .cp', V1, 'All verses'); await tap('.av-row[data-stop="1"] .av-gap .cp', 'Point 1.', 'All verses, the note'); await shot('all');
    check(!await p.locator('.av-row[data-stop="12"] .av-gap .cp').isVisible(), 'All verses: an empty note has a Copy button');
    // Sections: one section, then a pair
    await start(4); await step('sections', '.ss-panel .ss-left'); await p.click('.ss-stops [data-stop="e0"]'); await p.waitForTimeout(900);
    await tap('.ss-left .vn-verse .cp', V1, 'Sections, the verse'); await tap('.ss-left .ss-point .cp', 'Point 1.', 'Sections, the note'); await shot('section');
    const pair = await p.evaluate(() => { const b = [...document.querySelectorAll('.ss-stops [data-stop^="g"]')].pop(); b.click(); return b.textContent; }); await p.waitForTimeout(900);
    await p.click('.ss-text'); await tap('.ss-side .cp', WA, 'Sections, ' + pair); check(await p.evaluate(() => document.activeElement.matches('.ss-text')), 'Sections: the cursor left the box');
    await p.keyboard.press('Control+V'); check(await p.inputValue('.ss-text') === WA, 'Sections: pasted, the box holds ' + await p.inputValue('.ss-text')); await p.waitForTimeout(700); check(!/You pasted words/.test(await p.evaluate(() => document.body.innerText)), 'Sections: what he copied on purpose is called a mistake'); await tap('.ss-pv .cp', V1, 'Sections, a verse of the pair'); await shot('pair');
    const fr = p.locator('.fr-list button, .fr button').first(); if (await fr.count()) { await fr.click(); await p.waitForTimeout(400); if (await p.locator('.fr-open .cp').count()) await tap('.fr-open .cp', /\(Ezra 4:\d+\)$/, 'Found in both'); await shot('found'); }
    await p.fill('.ss-text', ''); await p.waitForTimeout(1000);
    // Read and change, and Is it so?
    await start(4); await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]').click()); if (await p.waitForSelector('.cv-panel .cv-item', { timeout: 20000 }).catch(() => null)) { await tap('.cv-left .cp', V1, 'Read and change'); await tap('.cv-item .cp', 'Point 1.', 'Read and change, the note'); await shot('read'); } else bad.push('Read and change did not open');
    await start(4); await p.evaluate(() => document.querySelector('.tb-so').click()); await p.waitForSelector('.hd-panel'); await p.fill('.hd-in', 'Ezra 4:1'); await p.keyboard.press('Enter'); await p.waitForSelector('.hd-item', { timeout: 20000 }); await p.waitForTimeout(400);
    await tap('.hd-it .cp', V1, 'Is it so?'); await tap('.hd-item .cp', /^(Point 1\.|What I wrote)/, 'Is it so?, the note'); await shot('heard');
    // Key words, Teaching point
    await start(4); await step('words', '.kw-panel'); await p.evaluate(() => { document.querySelector('.kw-word[data-id="k1"]').click(); }); await p.waitForTimeout(700); await tap('.kw-verses .cp', /\(Ezra 4:\d+\)$/, 'Key words'); await shot('words');
    await start(4); await step('teaching', '.tf-panel'); await p.evaluate(() => { const b = document.querySelector('.tf-swap'); if (b) b.click(); }); await p.waitForTimeout(500); await tap('.tf-item > .cp', /^What I wrote for/, 'Teaching point, the note'); await shot('teaching');
    await p.click('.tf-tab[data-tab="verses"]'); await p.waitForTimeout(500); await tap('.tf-list .cq-v[data-i="0"] .cp', V1, 'Teaching point, a verse');
    for (const [w, h] of [[390, 800]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: the page is wider than the screen'); await shot('phone'); }
    await p.setViewportSize({ width: 1366, height: 599 });
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('The Copy buttons:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every verse and every note has a Copy button: a verse is copied with its reference, a note as it was written, and the box keeps its cursor');
})().catch((e) => { console.error(e); process.exit(1); });

// Check: the whole document (v8.44.0): a finished note is pasted on one page from Wrap up, and stays the note.
//  1. Pasted: the title line goes to the title, warnings name missing parts and another chapter. 2. Clear asks, Undo
//     brings it back. 3. Kept unsaved after a restart. 4. Saved: the note is the document; a later wrap-up keeps it.
//  5. Earlier versions; Use my boxes instead. 6. Check writing: the count, and a verse added in one tap.
//
// Needs Playwright with Chromium. Run:  node checks/whole-note-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 600 }, serviceWorkers: 'block' });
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

    const start = async () => { await p.goto(U); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const restart = async () => { await p.waitForTimeout(300); await p.reload(); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    const back = () => p.evaluate(() => { const b = document.getElementById('sb-back-top'); return b.getClientRects().length ? b.textContent : ''; });
    const windows = () => p.evaluate(() => [...document.querySelectorAll('body > .overlay')].filter((o) => o.getClientRects().length).length);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });
      await start();
      if (await p.evaluate(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    const asked = [];
    let answer = true;
    p.on('dialog', (d) => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
    const ta = p.locator('.wd-text');
    const wrap = async () => {
      if (!(await p.locator('.gdc-bar-wrap').count())) await tap('chapter-study');
      await until(() => !!document.querySelector('.gdc-bar-wrap')); await p.waitForTimeout(600);
      await p.evaluate(() => document.querySelector('.gdc-bar-wrap').click());
      check(await until(() => !!document.querySelector('.wd-open')), 'no whole document button in Wrap up');
    };
    const doc = async () => { await p.locator('.wd-open').click(); await until(() => !!document.querySelector('.wd-text')); await p.waitForTimeout(900); };
    const paste = (t) => ta.evaluate((el, t) => { el.focus(); el.select(); const c = new DataTransfer(); c.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: c, bubbles: true, cancelable: true })); }, t);
    const note = () => p.evaluate(async () => { const st = await import('/storage.js'); return (await st.getAllGeneralNotes()).filter((n) => /^Ezra 4\b/.test(n.title))[0] || null; });
    const DOC = '📌 Point: The work ceased, but God had not left them.\n\n## The story\n\n' + 'My own words about the letter to the king and the men of Judah. '.repeat(20) + '\n\n(The chapter map is on the printed page.)\n\nThe end of my document.';
    // 1
    await wrap(); await shot('wrap'); await doc();
    await paste('Ezra 9 — Another\nGeneral note\nSome words.');
    check(/looks like Ezra 9/.test(await p.locator('.wd-msg').textContent()), '1: another chapter is not warned about');
    await paste('Ezra 4 The Work Ceased\nGeneral note\n' + DOC);
    check(await p.locator('.wd-sub').inputValue() === 'The Work Ceased', '1: the title line did not go to the title');
    check(await ta.inputValue() === DOC, '1: the page is not the pasted document');
    check(/not in this document/.test(await p.locator('.wd-msg').textContent()), '1: missing parts are not named');
    const box = await ta.boundingBox();
    check(box && box.height > 180, '1: the page is too small to write in: ' + JSON.stringify(box));
    await shot('whole');
    await p.locator('.wd-msg-x').click(); check(!(await p.locator('.wd-msg').isVisible()), '1: the message cannot be put away');
    const px = () => ta.evaluate((t) => parseFloat(getComputedStyle(t).fontSize));
    const px0 = await px(); await p.locator('.wd-bigger').click(); check(px0 >= 20 && await px() > px0, '1: the letters are small, or A+ does nothing: ' + px0);
    await shot('whole2'); await p.locator('.wd-more-on').click();
    // 2
    answer = false; await p.locator('.wd-clear').click(); check(await ta.inputValue() === DOC && /Clear the whole page/.test(asked.pop() || ''), '2: Clear did not ask, or cleared anyway');
    answer = true; await p.locator('.wd-clear').click();
    check(await ta.inputValue() === '' && await p.locator('.wd-save').isDisabled(), '2: not cleared, or an empty page can be saved');
    await p.locator('.wd-undo').click(); check(await ta.inputValue() === DOC, '2: Undo did not bring the page back');
    // 3
    await p.waitForTimeout(600); await restart(); await wrap();
    check(await p.locator('.wd-strip-draft').count() === 1, '3: unsaved changes are not named in Wrap up');
    await doc(); check(await ta.inputValue() === DOC, '3: the unsaved document was lost in a restart');
    // 4
    asked.length = 0; await p.locator('.wd-save').click();
    check(await until(() => /is the note/.test((document.querySelector('.wd-strip') || {}).textContent || '')), '4: not back in Wrap up with the document as the note');
    let n = await note();
    check(n && n.title === 'Ezra 4 — The Work Ceased' && /The end of my document\.$/.test(n.text), '4: not saved as written: ' + (n && n.title));
    check(n && n.wrapMapId && n.text.includes('[picture: ' + n.wrapMapId + ']') && n.imageIds.includes(n.wrapMapId), '4: the chapter map is not in its place');
    check(await until(() => !document.querySelector('.wrap-go').disabled), '4: cannot finish');
    await p.locator('.wrap-go').click(); check(await until(() => !!document.querySelector('.wrap-done')), '4: did not finish');
    n = await note();
    check(/The end of my document\.$/.test(n.text) && (n.text.match(/My own words/g) || []).length === 20 && !/Why study this way/.test(n.text) && n.text.includes('[picture: ' + n.wrapMapId + ']'), '4: wrapping up again changed the document');
    await p.locator('.wrap-foot .wrap-cancel').click();
    // 5
    await wrap(); await p.locator('.wd-unown').click();
    check(await until(() => /Paste or edit/.test((document.querySelector('.wd-strip') || {}).textContent || '')), '5: not back to the boxes');
    n = await note(); check(/Why study this way/.test(n.text) && !/The end of my document/.test(n.text), '5: the note is not made from the boxes');
    await doc(); await p.locator('.wd-more-on').click(); await p.locator('.wd-vers').click(); await shot('versions');
    await p.locator('.wd-row button').first().click();
    check(/The end of my document\.$/.test(await ta.inputValue()), '5: the earlier version did not come back');
    await p.locator('.wd-find-on').click(); await p.locator('.wd-q').fill('end of my'); await p.locator('.wd-next').click();
    check(await ta.evaluate((t) => t.value.slice(t.selectionStart, t.selectionEnd)) === 'end of my', '5: Find did not select the words');
    await p.locator('.wd-check').click(); check(await until(() => !/Checking/.test(document.querySelector('.wd-list').textContent)), '5: Check verses did not finish');
    await p.locator('.wd-back').click(); await until(() => !!document.querySelector('.wd-open'));
    await p.locator('.wrap-overlay .gdc-close').click();
    // 6
    const why = p.locator('.wsg-ed-body textarea.ws-ed-why').last();
    await tap('word-study'); await until(() => !!document.querySelector('.wsg-word .wsg-head')); await p.waitForTimeout(500);
    await p.evaluate(() => { if (!document.querySelector('.wsg-ed-body')) [...document.querySelectorAll('.wsg-word')].pop().querySelector('.wsg-head').click(); });
    await until(() => !!document.querySelector('.wsg-ed-body textarea.ws-ed-why'));
    await why.click(); await why.fill('The adversaries of Judah and Benjamin heard about the building of the temple and they came.');
    await p.waitForTimeout(2500); check(await p.evaluate(() => !/to look at|⚠ \d/.test(document.querySelector('.wc-float').textContent)), '6: a point with no scripture quoted is only a tip (v8.66.0): the button must not count it');
    await shot('count');
    await p.locator('.wc-float').click(); await p.waitForTimeout(500); await shot('check');
    await p.evaluate(() => { const li = [...document.querySelectorAll('.wc-pop li')].find((x) => /No scripture/.test(x.textContent)); if (li) li.querySelector('[data-gc="fix"]').click(); });
    check(/"[^"]+" \(Ezra 4:\d+\)/.test(await why.inputValue()), '6: no verse was added: ' + await why.inputValue());
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('The whole document:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: a whole document is pasted, kept, saved and stays the note; Clear asks and can be undone; earlier versions come back; a note with no scripture is offered a verse');
})().catch((e) => { console.error(e); process.exit(1); });

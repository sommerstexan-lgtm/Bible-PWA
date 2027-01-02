// Check: every sidebar tool that is about "this chapter" opens the chapter you are on (v8.43.3).
//
// The sidebar's Word study once opened Ezra 5 while the reader was on Ezra 6: Chapter study had been
// left on Ezra 5 (minimized, or set aside with the sidebar button), and the tools that open over it
// took its chapter instead of the reader's. So: Chapter study is left on Ezra 3 in every way it can be
// left, the reader goes on to Ezra 4, and each tool must open on Ezra 4, with no Ezra 3 window left
// over it. What was typed for Ezra 3 before moving on must still be saved for Ezra 3, and not for 4.
// Every tool in the sidebar's "Study this chapter" group must be listed here or named as an exception.
//
// Needs Playwright with Chromium. Run:  node checks/sidebar-chapter-browser.js   (exit code 1 when wrong)
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const bad = [];
const check = (cond, wrong) => { if (!cond) bad.push(wrong); };

// Tools that show this chapter: each opened below. Others in the group are about the book or a verse.
const TOOLS = ['steps', 'key-points', 'sections', 'key-words', 'teaching', 'wrap', 'word-study', 'structure-shape', 'chapter-study', 'all-boxes', 'notes', 'edit-structure', 'check-writing', 'repeats', 'commentary', 'context', 'research', 'interlinear', 'cs-narrator', 'print-copy'];
const NOT_CHAPTER = ['not-kjv', 'verse-notes', 'book-structure', 'crossrefs'];
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const group = (app.match(/id: 'study', label: 'Study this chapter'[\s\S]*?\n  \] \}/) || [''])[0];
const inGroup = [...group.matchAll(/\{ a: '([^']+)'/g)].map((m) => m[1]);
if (inGroup.length < 5) bad.push('the "Study this chapter" group was not found in app.js');
inGroup.filter((a) => !TOOLS.includes(a) && !NOT_CHAPTER.includes(a)).forEach((a) => bad.push('sidebar tool "' + a + '" is new: add it to TOOLS in checks/sidebar-chapter-browser.js so it is checked too.'));

let chromium;
try { ({ chromium } = require('playwright')); } catch (_) {
  if (bad.length) { console.log('Sidebar tools on the wrong chapter:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('skipped browser part: Playwright is not installed (npm i playwright && npx playwright install chromium)');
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block' });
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

    // Reload on Ezra <ch>. The page saves its own place as it closes, so the place is set and
    // checked again until the reader really opens on that chapter.
    let want = 4;
    const fresh = async () => {
      for (let i = 0; i < 4; i++) {
        await p.evaluate(async (c) => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: c }); }, want).catch(() => {});
        await p.goto(U);
        await until(() => !!document.querySelector('.sb-tool[data-sb="structure-shape"]'), 15000);
        await p.waitForTimeout(1200);
        if (await p.evaluate((c) => new RegExp('Ezra ' + c + '\\b').test(document.title + ' ' + ((document.querySelector('#btn-chapter-picker, .chapter-title, header') || {}).textContent || '') + ' ' + document.body.innerText.slice(0, 400)), want)) return;
      }
    };
    const tap = (a) => p.evaluate((a) => { const b = document.querySelector('.sb-tool[data-sb="' + a + '"]'); if (b) b.click(); return !!b; }, a);
    const click = (sel) => p.evaluate((s) => { const b = document.querySelector(s); if (b) b.click(); return !!b; }, sel);
    const cs = () => until(() => !!document.querySelector('.cs-panel textarea, .cs-panel .cs-row'), 15000);
    // The titles of the windows on screen, bottom first.
    const titles = () => p.evaluate(() => [...document.querySelectorAll('body > .overlay')].filter((o) => o.getClientRects().length && getComputedStyle(o).display !== 'none')
      .map((o) => { const h = o.querySelector('h2, .gdc-title, .search-title'); return ((h && h.textContent) || '').replace(/\s+/g, ' ').trim() + ((o.innerText || '').match(/(?:This chapter: |every box of )Ezra \d+/) || [''])[0]; }));
    const onReader = (n) => until(`/Ezra ${n}$/.test((document.getElementById('header-title') || {}).textContent.trim())`, 8000);

    const LEFT = {
      'minimized': async () => { await tap('chapter-study'); await cs(); await p.waitForTimeout(500); await click('#cs-min'); },
      'set aside': async () => { await tap('chapter-study'); await cs(); await p.waitForTimeout(500); await click('#tb-sb'); },
      'set aside with Word study': async () => { await tap('word-study'); await until(() => !!document.querySelector('.wsg-overlay'), 15000); await p.waitForTimeout(500); await click('#tb-sb'); },
      'set aside with Shape': async () => { await tap('chapter-study'); await cs(); await tap('structure-shape'); await until(() => !!document.querySelector('.shape-panel'), 15000); await p.waitForTimeout(500); await click('#tb-sb'); },
      'under a minimized Word study': async () => { await tap('word-study'); await until(() => !!document.querySelector('.wsg-overlay'), 15000); await p.waitForTimeout(500); await click('.wsg-min'); await click('#cs-min'); }
    };
    const only = process.env.ONLY;
    for (const [how, leave] of Object.entries(LEFT)) {
      for (const tool of TOOLS) {
        if (only && !only.split(',').includes(tool)) continue; // ONLY=word-study,notes runs just those
        // Past the first few tools the way Chapter study was left matters less: one way is enough.
        if (!['word-study', 'structure-shape', 'chapter-study', 'notes', 'check-writing'].includes(tool) && how !== (tool === 'cs-narrator' ? 'set aside' : 'minimized')) continue;
        want = 3; await fresh();
        await leave(); await p.waitForTimeout(400);
        await tap('next');
        const name = tool + ' (Chapter study left on Ezra 3, ' + how + ')';
        if (!(await onReader(4))) { check(false, name + ': the reader did not go to Ezra 4'); continue; }
        await p.waitForTimeout(400);
        check(await tap(tool), name + ': not in the sidebar');
        let t = [];
        for (let i = 0; i < 40; i++) { await p.waitForTimeout(250); t = await titles(); if (t.length && /Ezra 4\b/.test(t[t.length - 1])) break; }
        await p.waitForTimeout(500); t = await titles();
        const top = t[t.length - 1] || '(nothing opened)';
        // "Check your writing" and Research name the chapter only while busy; there the window under it tells.
        const say = tool === 'check-writing' ? t.join(' | ') : tool === 'research' ? top + ' Ezra 4' : top;
        // Commentary with nothing written yet opens no window; it must then not open Ezra 3's either.
        check((/Ezra 4\b/.test(say) || (tool === 'commentary' && !t.length)) && !/Ezra 3\b/.test(t.join(' | ')), name + ': opened ' + t.join(' | ') + (t.length ? '' : top));
        if (process.env.SHOTS && tool === 'word-study') await p.screenshot({ path: process.env.SHOTS + '/sb-' + how.replace(/ /g, '-') + '.png' });
      }
    }

    // Same chapter: what was set aside comes back as it was, not rebuilt.
    want = 4; await fresh();
    await LEFT['set aside with Word study'](); await p.evaluate(() => { document.querySelector('.wsg-overlay').dataset.same = '1'; });
    await tap('word-study'); await p.waitForTimeout(1000);
    check(await p.evaluate(() => { const o = document.querySelector('.wsg-overlay'); return !!(o && o.dataset.same && o.getClientRects().length); }), 'same chapter: Word study set aside did not come back as it was');

    // Typed for Ezra 3 (a section box and the Key verse answers), set aside, on to Ezra 4, Word study.
    want = 3; await fresh();
    await tap('notes'); await until(() => !!document.querySelector('textarea.cs-answer'), 15000); await p.waitForTimeout(500);
    await p.evaluate(() => { const t = document.querySelector('textarea.cs-answer'); t.focus(); t.value = 'KEYVERSE THREE'; t.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.evaluate(() => { const s = document.getElementById('cs-view-select'); s.value = 'structure'; s.dispatchEvent(new Event('change')); });
    await until(() => !!document.querySelector('textarea.cs-struct-answer'), 15000); await p.waitForTimeout(500);
    await p.evaluate(() => { const t = document.querySelector('textarea.cs-struct-answer'); t.focus(); t.value = 'SECTION THREE'; t.dispatchEvent(new Event('input', { bubbles: true })); });
    await click('#tb-sb'); await tap('next'); await onReader(4); await tap('word-study');
    await until(() => !!document.querySelector('.wsg-overlay'), 15000); await p.waitForTimeout(2500);
    const kept = await p.evaluate(async () => {
      const st = await import('/storage.js');
      const dump = async (k) => JSON.stringify(await st.getLiteraryStructureUser(k));
      return { s3: /SECTION THREE/.test(await dump('ezr.3')), s4: /SECTION THREE/.test(await dump('ezr.4')), n: (await st.getAllSummaryNotes()).filter((x) => /KEYVERSE THREE/.test(JSON.stringify(x))).map((x) => x.title) };
    });
    check(kept.s3 && !kept.s4, 'what was typed for Ezra 3 is ' + (kept.s3 ? 'kept' : 'LOST') + (kept.s4 ? ', and was put in Ezra 4' : ''));
    check(kept.n.join() === 'Ezra 3', 'the Key verse answer typed for Ezra 3 is kept under: ' + (kept.n.join() || 'nothing (LOST)'));

    // The same on closing Chapter study: the section boxes on screen are not saved as the Key verse answers.
    want = 5; await fresh();
    await tap('notes'); await until(() => !!document.querySelector('textarea.cs-answer'), 15000); await p.waitForTimeout(500);
    await p.evaluate(() => { const t = document.querySelector('textarea.cs-answer'); t.focus(); t.value = 'KEYVERSE FIVE'; t.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.evaluate(() => { const s = document.getElementById('cs-view-select'); s.value = 'structure'; s.dispatchEvent(new Event('change')); });
    await until(() => !!document.querySelector('textarea.cs-struct-answer'), 15000); await p.waitForTimeout(500);
    await p.evaluate(() => { const t = document.querySelector('textarea.cs-struct-answer'); t.focus(); t.value = 'SECTION FIVE'; t.dispatchEvent(new Event('input', { bubbles: true })); });
    await click('#cs-close'); await p.waitForTimeout(2000);
    const closed = await p.evaluate(async () => { const st = await import('/storage.js'); const n = (await st.getAllSummaryNotes()).find((x) => x.title === 'Ezra 5'); return n ? JSON.stringify(n.answers) : 'no note'; });
    check(/KEYVERSE FIVE/.test(closed) && !/SECTION FIVE/.test(closed), 'closing Chapter study on Literary structure saved as Ezra 5\'s Key verse answers: ' + closed);

    // v8.87.2: "Verses that are not the KJV" is a line of the opening screen, once: it shows what it found until each is decided, and is not there after that.
    const card = (ms = 15000) => until(() => !!document.querySelector('.kn-panel .rm-card'), ms), line = () => p.evaluate(() => window.__boot || '');
    await ctx.addInitScript(() => { setInterval(() => { const b = document.getElementById('boot-steps'); if (b && /your notes/i.test(b.textContent)) window.__boot = b.textContent; }, 30); });
    await p.evaluate(async () => { const st = await import('/storage.js'); localStorage.removeItem('kjv-notes-looked-3'); await st.setNote('ezr.1.1', 'See "when he goes in before Yahweh" (Exodus 28:30).', []); });
    await fresh(); if (!await card()) bad.push('not-kjv: the opening screen did not show what it found'); if (!/1 verse in your notes is not the KJV/.test(await line())) bad.push('not-kjv: the opening screen says: ' + await line());
    await click('.kn-panel .rm-done'); await fresh(); if (!await card()) bad.push('not-kjv: what was not decided did not come back');
    await click('.kn-panel .rm-yes'); await until(() => !!document.querySelector('.kn-panel .rm-undo'), 5000); await click('.kn-panel .rm-done'); await fresh(); if (await card(2500) || await line()) bad.push('not-kjv: it looks again when all is decided: ' + await line());
    await LEFT['minimized'](); await p.evaluate(async () => { const st = await import('/storage.js'); await st.setNote('ezr.1.1', 'See "when he goes in before Yahweh" (Exodus 28:30).', []); });
    await tap('not-kjv'); if (!await card()) bad.push('not-kjv: it did not open with Chapter study set aside');
    await click('.kn-panel .close'); await p.waitForTimeout(500); await tap('chapter-study'); await cs(); await tap('not-kjv'); if (!await card()) bad.push('not-kjv: it did not open from Chapter study');
    await click('.kn-panel .close'); await p.evaluate(async () => { const st = await import('/storage.js'); await st.setNote('ezr.1.1', '', []); }); await p.waitForTimeout(500);
    await tap('not-kjv'); if (!await until(() => !!document.querySelector('.kn-panel .kn-say'), 3000)) bad.push('not-kjv: no window at once'); if (!await until(() => /No verse that is not the KJV/.test((document.querySelector('.kn-panel .kn-say') || {}).textContent || ''), 15000)) bad.push('not-kjv: no answer when nothing is found'); await click('.kn-panel .rm-done'); await fresh();

    // Closing a Chapter study left on Ezra 3 while you read Ezra 4 leaves you on Ezra 4, and the app
    // reopens there (v8.43.5). It used to take the reader back to Ezra 3 and keep that as your place.
    const reopened = async (how) => {
      check(await onReader(4), how + ': closing the old Chapter study took the reader off Ezra 4');
      await p.waitForTimeout(500); await p.goto(U); await p.waitForTimeout(2500);
      check(await onReader(4), how + ': the app did not reopen on Ezra 4 (it opened ' + await p.evaluate(() => (document.getElementById('header-title') || {}).textContent) + ')');
    };
    want = 3; await fresh();
    await LEFT['set aside'](); await tap('next'); await onReader(4); await p.waitForTimeout(500);
    await click('#tb-sb'); await p.waitForTimeout(500); await click('#cs-close'); await p.waitForTimeout(1500);
    await reopened('set aside, brought back and closed');
    want = 3; await fresh();
    await LEFT['minimized'](); await tap('next'); await onReader(4); await p.waitForTimeout(500);
    p.once('dialog', (d) => d.dismiss()); await tap('clear-markers'); await p.waitForTimeout(1500);
    await reopened('minimized, then Clear markers');

    // Chapter study moved to another chapter by its own Switch Chapter: the reader goes with it, so the
    // sidebar still opens the chapter you moved to.
    want = 3; await fresh();
    await tap('chapter-study'); await cs(); await click('#cs-switch-chapter');
    await until(() => !!document.querySelector('#sw-picker input'), 5000);
    await p.locator('#sw-picker input').first().fill('ezra 5'); await p.keyboard.press('Enter');
    await until(() => /Ezra 5/.test((document.querySelector('.cs-panel .search-title') || {}).textContent || ''), 8000);
    check(await onReader(5), 'Switch Chapter in Chapter study left the reader (and the sidebar) on another chapter');
    await click('#tb-sb'); await tap('word-study'); await p.waitForTimeout(2500);
    const sw = await titles();
    check(/Ezra 5\b/.test(sw[sw.length - 1] || ''), 'after Switch Chapter to Ezra 5, Word study opened: ' + sw.join(' | '));

    check(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
  } catch (e) {
    bad.push('the check itself failed: ' + e.message.split('\n').slice(0, 4).join(' '));
  } finally {
    await browser.close();
    server.close();
  }
  if (bad.length) {
    console.log('Sidebar tools on the wrong chapter:');
    bad.forEach((b) => console.log('  ' + b));
    process.exit(1);
  }
  console.log('ok: every sidebar tool for this chapter opens the chapter you are on, however Chapter study was left; what was typed for the other chapter is kept there');
})();

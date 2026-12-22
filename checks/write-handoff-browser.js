// Check: every way into Shape reaches the box you tap to write (v8.42.4).
//
// Shape's "not yet — write it ›" and "Edit" buttons once worked only when Shape had been opened
// from Chapter study; opened from the sidebar or the header it said "Open Shape from Chapter study
// to write…" and nothing opened. This was fixed and broke again more than once, so each way in is
// tried here, and each must end in the box: Chapter study's writing box for that section, on
// screen and ready to type in, with "← Back to Shape" (one back button, no second one), and
// Back must bring Shape back.
//
//  1. Shape from the sidebar, with Chapter study closed.
//  2. Shape from the Shape button over the chapter, with Chapter study closed.
//  3. Shape from Chapter study's Shape tile.
//  4. Shape from the sidebar while Chapter study is minimized on another chapter.
//  5. Still to write's first "Go" from Chapter study.
//  6. Word study: a word tapped in a section's verses offers ✍️ Add to that section's note, and it
//     goes there, with no tapping the note first; the Interlinear opened from it does the same.
//  7. Your words in A (v8.43.0): over the verses of the box Shape sends you to, the strip lists the
//     words studied there with their Hebrew; tapping one shows your note on it and ✍️ adds the
//     word to that box; tapping a green-outlined word in the verses opens the same card, not the
//     dictionary, right under that verse, with your notes first and ✍️ Back to my writing, which
//     returns to the box with the cursor where it was (v8.43.1); typing keeps "Writing A …" shown.
//  And the code: no screen may tell you to open something "from Chapter study" to write.
//
// Needs Playwright with Chromium. Run:  node checks/write-handoff-browser.js   (exit code 1 when wrong)
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const bad = [];
const check = (cond, wrong) => { if (!cond) bad.push(wrong); };

// The code rule first (needs no browser).
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
if (/from Chapter study to write/i.test(app)) bad.push('app.js tells you to open something "from Chapter study to write": open Chapter study for the box instead (ensureChapterStudyFor).');
const shapeWrite = (app.match(/\$\$\('\.shape-wr-go', host\)\.forEach[\s\S]{0,1200}/) || [''])[0];
if (!/ensureChapterStudyFor\(/.test(shapeWrite)) bad.push('Shape\'s write it / Edit buttons no longer open Chapter study themselves (ensureChapterStudyFor).');
const focusVerses = (app.match(/function gdcFocusVersesHtml[\s\S]{0,3500}/) || [''])[0];
if (!/yw-host/.test(focusVerses)) bad.push('A box\'s verses no longer have a place for "Your words in …" (yw-host in gdcFocusVersesHtml).');
if (!/wsxFillAll\(overlay\)/.test(app)) bad.push('"Your words in …" is never filled (wsxFillAll).');

let chromium;
try { ({ chromium } = require('playwright')); } catch (_) {
  if (bad.length) { console.log('Write hand-offs broken:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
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
      await st.saveLiteraryStructure(F.key, F.outlineText, F.structure);
      await st.setKeyWords(F.key, F.wordStudy);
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
    const sidebar = (a) => p.evaluate((a) => { const b = document.querySelector('.sb-tool[data-sb="' + a + '"]'); if (b) b.click(); return !!b; }, a);
    const shapeOpen = (ms) => until(() => !!document.querySelector('.shape-panel'), ms);
    // In Shape: show the A / A′ pair and tap its first "write it".
    const tapWrite = async () => {
      if (!(await until(() => !!document.querySelector('.shape-wr-go'), 3000))) {
        await p.evaluate(() => { const r = [...document.querySelectorAll('.shape-row')].find((b) => /^A\b/.test(b.textContent.trim())); if (r) r.click(); });
      }
      if (!(await until(() => !!document.querySelector('.shape-wr-go'), 8000))) return false;
      await p.evaluate(() => document.querySelector('.shape-wr-go').click());
      return true;
    };
    // At the box: a writing box of Chapter study, on screen, focused, with one "← Back to Shape".
    const atBox = async (from) => {
      await until(() => { const a = document.activeElement; return !!(a && a.tagName === 'TEXTAREA' && a.closest('.cs-panel')); }, 12000);
      return p.evaluate((from) => {
        const a = document.activeElement;
        const ok = !!(a && a.tagName === 'TEXTAREA' && a.closest('.cs-panel'));
        const r = ok ? a.getBoundingClientRect() : null;
        const onScreen = !!(r && r.height > 20 && r.top >= 0 && r.top < innerHeight - 30);
        const backs = [...document.querySelectorAll('button')].filter((b) => b.offsetParent && /Back to Shape/.test(b.textContent));
        const top = [...document.querySelectorAll('body > .overlay')].filter((o) => o.getClientRects().length).pop();
        return { ok, onScreen, backs: backs.length, covered: !!(top && ok && !top.contains(a)), shapeGone: !document.querySelector('.shape-panel'), msg: (document.getElementById('app-status-toast') || {}).textContent || '' };
      }, from);
    };
    const expectBox = async (name, wantBack = true) => {
      const b = await atBox(name);
      check(b.ok, name + ': no writing box was opened (status: "' + b.msg + '")');
      if (!b.ok && process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/wh-' + name.slice(0, 1) + '.png' });
      if (!b.ok) return false;
      check(b.onScreen, name + ': the writing box is not on screen');
      check(!b.covered, name + ': another window covers the writing box');
      if (wantBack) check(b.backs === 1, name + ': expected one "← Back to Shape" button, found ' + b.backs);
      return true;
    };

    // 1. Sidebar, Chapter study closed.
    await fresh();
    check(await sidebar('structure-shape'), '1: the sidebar has no Shape tool');
    check(await shapeOpen(), '1: Shape did not open from the sidebar');
    check(await tapWrite(), '1: Shape shows no "write it" button for A / A′');
    if (await expectBox('1 (Shape from the sidebar)')) {
      await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /Back to Shape/.test(x.textContent)); if (b) b.click(); });
      check(await shapeOpen(), '1: ← Back to Shape did not bring Shape back');
    }

    // 2. The Shape button over the chapter, Chapter study closed.
    await fresh();
    const chip = await p.evaluate(() => { const b = document.getElementById('btn-chapter-shape'); if (b && b.offsetParent) { b.click(); return true; } return false; });
    if (chip) {
      check(await shapeOpen(), '2: Shape did not open from the Shape button');
      check(await tapWrite(), '2: Shape shows no "write it" button');
      await expectBox('2 (Shape button over the chapter)');
    }

    // 3. Chapter study's Shape tile.
    await fresh();
    await sidebar('chapter-study');
    await until(() => !!document.querySelector('.cs-panel'));
    await p.waitForTimeout(1500);
    await until(() => { const t = document.getElementById('cs-shape-btn'); return !!(t && t.offsetParent); }, 8000);
    const tile = await p.evaluate(() => { const t = document.getElementById('cs-shape-btn'); if (t && t.offsetParent) { t.click(); return true; } return false; });
    check(tile, '3: Chapter study has no Shape tile');
    if (!tile && process.env.SHOTS) { await p.screenshot({ path: process.env.SHOTS + '/wh-3.png' }); console.log(await p.evaluate(() => { const b = document.getElementById('cs-steps'); return b ? 'steps hidden=' + b.hidden + ' html=' + b.innerHTML.length : 'no steps'; })); }
    if (tile) {
      check(await shapeOpen(), '3: Shape did not open from Chapter study');
      check(await tapWrite(), '3: Shape shows no "write it" button');
      await expectBox('3 (Shape from Chapter study)');
    }

    // 4. Chapter study minimized on Ezra 3; Next chapter to Ezra 4; Shape from the sidebar.
    want = 3;
    await fresh();
    want = 4;
    await sidebar('chapter-study');
    await until(() => !!document.querySelector('.cs-panel'));
    await p.waitForTimeout(1200);
    await p.evaluate(() => document.getElementById('cs-min').click());
    await p.waitForTimeout(500);
    await sidebar('next');
    await p.waitForTimeout(1500);
    await sidebar('structure-shape');
    if (await shapeOpen()) {
      check(await tapWrite(), '4: Shape shows no "write it" button');
      if (await expectBox('4 (Chapter study minimized on another chapter)')) {
        const ch = await p.evaluate(() => (document.querySelector('.cs-panel .search-title') || {}).textContent || '');
        check(/Ezra 4\b/.test(ch), '4: Chapter study did not move to Ezra 4 (title: ' + ch + ')');
      }
    } else check(false, '4: Shape did not open for Ezra 4');

    // 5. Still to write's first Go, from Chapter study.
    await fresh();
    await sidebar('chapter-study');
    await until(() => !!document.querySelector('.cs-panel'));
    await p.waitForTimeout(1500);
    const stw = await p.evaluate(() => { const b = document.getElementById('cs-stw-btn') || [...document.querySelectorAll('.cs-panel button')].find((x) => x.offsetParent && /Still to write/.test(x.textContent)); if (b) { b.click(); return true; } return false; });
    check(stw, '5: Chapter study has no Still to write');
    // The first Go for a writing box (Main point…), not Word study's list.
    const boxGo = () => { const g = [...document.querySelectorAll('.stw-go')].find((b) => /Main point|In one sentence|sentence/i.test((b.closest('li, .stw-row, .stw-item, div') || b).textContent)); return g || null; };
    if (stw && await until(() => [...document.querySelectorAll('.stw-go')].some((b) => /Main point|In one sentence|sentence/i.test((b.closest('li, .stw-row, .stw-item, div') || b).textContent)), 8000)) {
      await p.evaluate(`(${boxGo})().click()`);
      await expectBox('5 (Still to write → Go)', false);
    } else if (stw) check(false, '5: Still to write shows no Go button');

    // 6. Word study: tap a word in C′'s verses; ✍️ puts it in the C′ note.
    await fresh();
    await sidebar('word-study');
    if (await until(() => !!document.querySelector('.wsg-overlay'), 15000)) {
      await p.waitForTimeout(1500);
      await p.evaluate(() => document.querySelector('.wsg-overlay')._go({ id: 'wscheckjerusalem', label: '' }));
      await until(() => document.querySelectorAll('.ws-ed-cliptap').length > 1, 8000);
      await p.evaluate(() => document.querySelectorAll('.ws-ed-cliptap')[1].click());
      await until(() => !!document.querySelector('.ws-ed-full p[data-vk] mark'), 5000);
      const f = await p.evaluate(() => { const v = document.querySelector('.ws-ed-full p[data-vk]'); const t = v && v.closest('.ws-ed-sect').querySelector('textarea.ws-ed-why'); return t ? t.dataset.f : ''; });
      const mk = p.locator('.ws-ed-full p[data-vk] mark').first();
      await mk.scrollIntoViewIfNeeded(); await mk.click();
      const pop = await until(() => !!document.querySelector('.gl-heb-pop .gl-heb-use'), 20000);
      check(pop, '6: tapping a word in Word study\'s verses gave no ✍️ Add button (the note under the verses was not found)');
      if (pop) {
        const label = await p.locator('.gl-heb-use').first().innerText();
        check(label.includes(f + ' note'), '6: the ✍️ button should name the ' + f + ' note (got: ' + label + ')');
        check(await p.locator('.gl-heb-bar #strong-il-btn').count() === 1, '6: the word card has no 🔤 Interlinear button with its other buttons');
        await p.locator('.gl-heb-use').first().click(); await p.waitForTimeout(800);
        const v = await p.evaluate((f) => document.querySelector('textarea.ws-ed-why[data-f="' + f + '"]').value, f);
        check(/^Written for C( prime)?\.[\s\S]*\bH\d+/.test(v), '6: ✍️ did not put the word in the ' + f + ' note (it holds: ' + v.slice(0, 120) + ')');
        await mk.scrollIntoViewIfNeeded(); await mk.click();
        if (await until(() => !!document.querySelector('.gl-heb-bar #strong-il-btn'), 20000)) {
          await p.locator('.gl-heb-bar #strong-il-btn').click();
          check(await until(() => !!document.querySelector('.il-insert'), 15000), '6: the Interlinear opened from the word has no ✍️ Insert into my note');
        }
      }
    } else check(false, '6: Word study did not open');

    // 7. Your words in A, over A's box.
    await p.evaluate(async (F) => {
      const st = await import('/storage.js');
      await st.setKeyWords(F.key, F.wordStudy.concat([{ id: 'wscheckhouse', kind: 'ws', text: 'house', scope: { type: 'pair', labels: ['A', 'A′'] }, stem: 'hous', createdAt: '2026-12-20T00:00:00.000Z', whyBy: { A: 'House in A, checked.' } }]));
    }, F);
    want = 4;
    await fresh();
    await sidebar('structure-shape');
    if (await shapeOpen() && await tapWrite() && await expectBox('7 (Your words in A)', false)) {
      const strip = await until(() => [...document.querySelectorAll('.yw-chip')].some((c) => c.offsetParent && /house/.test(c.textContent)), 15000);
      check(strip, '7: no "Your words in A" strip with "house" over A\'s verses');
      if (strip) {
        const chip = p.locator('.yw-chip:visible', { hasText: 'house' }).first();
        const ct = await chip.innerText();
        check(/bayith/.test(ct) && /✓/.test(ct), '7: the strip\'s "house" should show bayith and ✓ (got: ' + ct + ')');
        await chip.scrollIntoViewIfNeeded(); await chip.click();
        check(await until(() => !!document.querySelector('.yw-card'), 5000), '7: tapping "house" in the strip opened no card');
        const card = await p.locator('.yw-card').innerText().catch(() => '');
        check(/H1004/.test(card) && /House in A, checked\./.test(card), '7: the card should show H1004 and your note for A (got: ' + card.slice(0, 160) + ')');
        await p.locator('.yw-card .yw-add').first().click(); await p.waitForTimeout(600);
        const v = await p.evaluate(() => [...document.querySelectorAll('textarea.cs-struct-answer')].map((t) => t.value).join('\n'));
        check(/house \(Ezra 4:3\)[^\n]*H1004/.test(v), '7: ✍️ did not add "house" to A\'s box');
        if (await p.locator('.yw-card .yw-x').count()) await p.locator('.yw-card .yw-x').click();
        const green = p.locator('.cs-card-verses .gfx-v .ws-studied:visible', { hasText: 'house' }).first();
        if (await green.count()) {
          // Writing in the box, cursor after the first 2 letters; then up to the verses and tap the word.
          const ta = p.locator('#cs-body.cs-focus textarea.cs-struct-answer:visible').first();
          await ta.click(); await p.keyboard.press('End'); await p.keyboard.type(' my draft');
          await p.evaluate(() => { const a = document.activeElement; a.setSelectionRange(2, 2); });
          await p.waitForTimeout(900);
          const say = () => p.evaluate(() => [...document.querySelectorAll('.cs-panel [class*=msg]')].map((x) => x.innerText).join(' '));
          check(/Writing A\b/.test(await say()), '7: after typing, the line under the tiles no longer says what you are writing (got: ' + (await say()).slice(0, 90) + ')');
          await green.scrollIntoViewIfNeeded(); await green.click(); await p.waitForTimeout(800);
          check(await p.locator('.yw-card').count() === 1, '7: a green-outlined word in the verses did not open your word card');
          check(await p.locator('.gl-heb-pop').count() === 0, '7: a green-outlined word opened the dictionary card instead of your word card');
          check(await p.evaluate(() => { const c = document.querySelector('.yw-inline'); return !!(c && c.previousElementSibling && c.previousElementSibling.matches('.gfx-v') && /house/.test(c.previousElementSibling.textContent)); }), '7: the word card did not open under the verse that was tapped');
          const first = (await p.locator('.yw-card .yw-sec').first().innerText()).trim();
          check(/^Your notes on it/i.test(first) && /House in A, checked\./.test(first), '7: the card should start with your notes on the word (got: ' + first.slice(0, 80) + ')');
          if (await p.locator('.yw-card .yw-back').count()) {
            await p.locator('.yw-card .yw-back').click(); await p.waitForTimeout(700);
            const back = await p.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { box: a.matches('textarea.cs-struct-answer'), at: a.selectionStart, seen: r.bottom > 0 && r.top < innerHeight, card: !!document.querySelector('.yw-card') }; });
            check(back.box && back.at === 2 && back.seen && !back.card, '7: Back to my writing did not return to the box with the cursor where it was (' + JSON.stringify(back) + ')');
          } else check(false, '7: the word card has no ✍️ Back to my writing');
        } else check(false, '7: "house" is not outlined green in A\'s verses');
      }
    } else check(false, '7: Shape did not reach A\'s box');

    check(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
  } catch (e) {
    bad.push('the check itself failed: ' + e.message.split('\n').slice(0, 4).join(' '));
  } finally {
    await browser.close();
    server.close();
  }
  if (bad.length) {
    console.log('Write hand-offs broken:');
    bad.forEach((b) => console.log('  ' + b));
    process.exit(1);
  }
  console.log('ok: Shape reaches the box from the sidebar, the Shape button, Chapter study and another chapter; Still to write → Go reaches its box; a word tapped in Word study goes into its section\'s note; Your words in A shows, opens and adds');
})();

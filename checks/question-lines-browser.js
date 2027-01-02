// Check: his questions are underlined where he writes and where his notes are shown (v8.90.0, question-lines.js).
//  The line is under its own words: the gold is found in a picture of the box, and only there; his text, cursor, copy and colors stay as they were.
//
// Needs Playwright with Chromium. Run:  node checks/question-lines-browser.js   (exit code 1 when wrong)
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
    const p = await ctx.newPage(); p.setDefaultTimeout(10000);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); if (process.env.LOG) p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('neh'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ezra-4-structure.json'), 'utf8'));
    const A = 'who makes up this congregation? "all the congregation of them that were come again out of the captivity" (Nehemiah 8:17) what did they do "made booths, and sat under the booths" (Nehemiah 8:17) how long since the last time this was done? "for since the days of Jeshua the son of Nun unto that day" (Nehemiah 8:17) The people who had returned made booths.';
    await p.evaluate(async ([F, A]) => { const st = await import('/storage.js'); await st.saveLiteraryStructure('neh.8', F.outlineText, F.structure); await st.setNote('neh.8.1', A); await st.setNote('neh.8.2', 'Ezra brought the law.'); await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 })); }, [F, A]);
    const title = () => p.evaluate(() => document.getElementById('header-title').textContent.trim());
    await p.setViewportSize({ width: 1366, height: 599 });
    for (let i = 0; i < 4; i++) { await p.evaluate(async () => (await import('/storage.js')).saveLastPosition({ bookId: 'neh', chapter: 8 })); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(600); if (/Nehemiah 8$/.test(await title())) break; }
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/ql-' + n + '.png' }); };
    // Where the lines of a box are, against where the words of the box itself are: the layer's text must fall on the box's, line for line.
    const box = async (sel, want, n) => {
      await p.waitForTimeout(900);
      const g = await p.evaluate((sel) => { const ta = document.querySelector(sel), l = ta && ta.previousElementSibling; if (!l || !l.matches('.q-lines')) return null; const a = ta.getBoundingClientRect(), b = l.getBoundingClientRect(), d = l.shadowRoot.querySelector('div');
        return { us: [...d.querySelectorAll('u')].map((u) => u.textContent), same: d.textContent === ta.value + '\n', dx: Math.abs(a.left + ta.clientLeft - b.left), dy: Math.abs(a.top + ta.clientTop - b.top), w: b.width - ta.clientWidth, h: d.scrollHeight - ta.scrollHeight, tall: ta.scrollHeight > ta.clientHeight + 1, lh: parseFloat(getComputedStyle(ta).lineHeight), top: new DOMMatrix(getComputedStyle(d).transform).m42 + ta.scrollTop, body: document.body.innerText.split('who makes up this congregation').length }; }, sel);
      if (!g) { bad.push(n + ': the box has no lines'); return; }
      check(JSON.stringify(g.us) === JSON.stringify(want), n + ': underlined ' + JSON.stringify(g.us)); check(g.same, n + ': the lines are for other words than the box holds');
      check(g.dx < 1 && g.dy < 1 && Math.abs(g.w) < 1 && Math.abs(g.top) < 1, n + ': the lines are beside their words: ' + JSON.stringify(g)); check(g.h <= 1 && (g.h > -g.lh || !g.tall), n + ': the words break into other lines than in the box: ' + JSON.stringify(g));
    };
    // The gold really on the picture, in the part of the box where the words are; x: only the part of the first line it may be in
    const gold = async (sel, n, want) => { const c = await p.locator(sel).first().boundingBox(), png = (await p.screenshot({ clip: c })).toString('base64'); const k = await p.evaluate(async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let k = 0; for (let j = 0; j < d.length; j += 4) if (d[j] > 225 && d[j + 1] > 180 && d[j + 1] < 215 && d[j + 2] < 90) k++; return k; }, png); check(want ? k > 300 : k < 30, n + ': ' + k + ' gold points on the screen'); };
    const Q = ['who makes up this congregation?', 'what did they do', 'how long since the last time this was done?'];
    const step = async (id, sel) => { await p.evaluate((id) => document.querySelector('#sb-steps [data-step="' + id + '"]').click(), id); await p.waitForSelector(sel); await p.waitForTimeout(700); };
    // one verse
    await p.evaluate(() => localStorage.removeItem('kjv-step-place')); await step('verses', '.vn-panel, .av-panel'); if (await p.locator('.av-panel').count()) { await p.click('.av-panel .av-one'); await p.waitForSelector('.vn-panel'); }
    for (let i = 0; i < 4 && !/8:1$/.test((await p.textContent('.vn-panel h2')).trim()); i++) { await p.click('.vn-panel .vn-go >> nth=0'); await p.waitForTimeout(600); }
    await box('#note-text', Q, 'one verse'); await gold('#note-text', 'one verse', true); await shot('one');
    await p.click('#note-text'); await p.keyboard.press('Control+End'); await p.keyboard.type(' why did they'); await box('#note-text', Q, 'typing'); await p.keyboard.type(' rejoice? "because"'); await box('#note-text', Q.concat('why did they rejoice?'), 'typed');
    check(await p.evaluate(() => { const t = document.getElementById('note-text'); return document.activeElement === t && t.selectionStart === t.value.length; }), 'typing: the cursor moved');
    await p.mouse.click(...await p.evaluate(() => { const r = document.getElementById('note-text').getBoundingClientRect(); return [r.left + 60, r.top + 25]; })); check(await p.evaluate(() => document.getElementById('note-text').selectionStart < 20), 'a tap on an underlined word does not put the cursor there');
    check(await p.evaluate(() => !document.querySelector('.vn-panel').innerText.includes('who makes up')), 'the words of the layer are on the page');
    for (let i = 0; i < 12; i++) { await p.keyboard.press('Control+End'); await p.keyboard.type('\nmore lines of the note to make it long'); } await box('#note-text', Q.concat('why did they rejoice?'), 'a long note, scrolled');
    // the window scrolled, and the box under the buttons, which stay: no line over them
    await p.evaluate(() => { const v = document.querySelector('.vn-panel'); v.scrollTop = 200; }); await box('#note-text', Q.concat('why did they rejoice?'), 'the window scrolled'); await p.evaluate(() => { const v = document.querySelector('.vn-panel'), t = document.getElementById('note-text'); t.scrollTop = 0; v.scrollTop += t.getBoundingClientRect().top + 50 - document.querySelector('.vn-nav').getBoundingClientRect().top; }); await p.waitForTimeout(300); await gold('#save-note', 'over the buttons', false); await shot('scrolled');
    await p.evaluate((A) => { const t = document.getElementById('note-text'); t.value = A; t.dispatchEvent(new Event('input', { bubbles: true })); }, A); await p.waitForTimeout(1600);
    check(await p.evaluate(async () => (await (await import('/storage.js')).getNoteRecord('neh.8.1')).text) === A, 'the note is not saved word for word');
    await p.setViewportSize({ width: 900, height: 599 }); await box('#note-text', Q, 'narrower window'); await p.setViewportSize({ width: 1366, height: 599 });
    // All verses
    await p.click('.vn-panel .vn-all'); await p.waitForSelector('.av-panel'); await box('.av-row[data-stop="1"] .av-text', Q, 'All verses'); await box('.av-row[data-stop="2"] .av-text', [], 'All verses, a note with no question'); await gold('.av-row[data-stop="1"] .av-text', 'All verses', true); await p.evaluate(() => { document.querySelector('.av-row[data-stop="2"]').scrollIntoView({ block: 'start' }); }); await p.waitForTimeout(300); await gold('.av-row[data-stop="2"] .av-text', 'All verses, no question', false); await box('.av-row[data-stop="1"] .av-text', Q, 'All verses, scrolled'); await shot('all');
    await p.evaluate(() => document.querySelector('.av-panel .close').click()); await p.waitForTimeout(500);
    // Sections and Chapter study: what is shown
    const marks = () => p.evaluate(() => [...(CSS.highlights.get('q-line') || [])].filter((r) => r.startContainer.isConnected && r.getBoundingClientRect().width).map((r) => r.toString()));
    await step('sections', '.ss-panel .ss-point'); let m = await marks(); check(JSON.stringify(m) === JSON.stringify(Q), 'Sections: underlined ' + JSON.stringify(m)); await p.evaluate(() => document.querySelector('.ss-point .cp-t').scrollIntoView()); await p.waitForTimeout(300); await gold('.ss-panel .ss-left', 'Sections', true); await shot('sections');
    await p.click('.ss-text'); await p.keyboard.type('why did they build? "To obey"'); await box('.ss-text', ['why did they build?'], 'Sections, his commentary');
    await p.evaluate(() => document.querySelector('.ss-panel .close').click()); await p.waitForTimeout(700); await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]').click()); await p.waitForSelector('.cv-panel .cv-item'); await p.waitForTimeout(700); m = await marks(); check(Q.every((q) => m.includes(q)), 'Chapter study: underlined ' + JSON.stringify(m)); await shot('study');
    await p.evaluate(() => document.querySelector('.cv-panel .close').click()); await p.waitForTimeout(500); check(!await p.locator('.q-lines').count(), 'lines are left on the page after their box is gone');
    errs.forEach((e) => bad.push('error on the page: ' + e));
  } catch (e) { bad.push('the check stopped: ' + e.message); } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('questions underlined: ' + bad.length + ' wrong'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: his questions are underlined under their own words, while he writes and where his notes are shown; his words and cursor are untouched');
})();

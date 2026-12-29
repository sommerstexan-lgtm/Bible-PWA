// Check: what you wrote can be changed on the screen that shows it (v8.53.5). The Teaching point opened with its words and no sign that
//  they could be changed: Edit was below them, off the screen.
//  1. On every screen size, however long the writing, Edit is in sight when Teaching point opens, and it opens the box.
//  2. A tap on the words opens their own box with the cursor at that word; what is typed is kept after closing and a restart.
//  3. Chapter's point: the same, and Write it when there is none. 4. A long General note: Edit in sight too.
//
// Needs Playwright with Chromium. Run:  node checks/edit-browser.js   (exit code 1 when wrong)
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
    const A = 'The writer shows that God keeps his people on a long road when they seek him first.\nHe brings them home, and what was given for his house comes to his house.', B = 'God keeps those who seek him. It is seen at the river, before one step was taken.';
    const setTp = (tp) => p.evaluate(async (tp) => { const st = await import('/storage.js'); const r = await st.getLiteraryStructureUser('ezr.4'); if (tp) r.structure.teaching = Object.assign({ checks: {} }, tp); else delete r.structure.teaching; await st.saveLiteraryStructure('ezr.4', r.outlineText, r.structure); }, tp);
    const getTp = () => p.evaluate(async () => { const st = await import('/storage.js'); return (await st.getLiteraryStructureUser('ezr.4')).structure.teaching; });
    const start = async () => { for (let i = 0; i < 4; i++) { await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); }); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(400); if (await p.evaluate(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()))) break; }
      await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]:not([hidden])').click()); await until(() => !!document.querySelector('#cs-tp-btn'), 15000); await p.waitForTimeout(700); };
    const openTp = async () => { await p.evaluate(() => document.querySelector('#cs-tp-btn').click()); await until(() => !!document.querySelector('.tf-full'), 10000); await p.evaluate(() => document.querySelector('.tf-full').click()); await until(() => !!document.querySelector('.tp-overlay .tp-done, .tp-overlay .tp-text'), 10000); await p.waitForTimeout(400); };
    const shutTp = async () => { await p.evaluate(() => { const b = document.querySelector('.tp-overlay .gdc-close'); if (b) b.click(); }); await p.waitForTimeout(900); };
    const inSight = (sel) => p.evaluate((sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length); if (!e) return 'not there'; const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && r.height >= 40 && !!top && (e === top || e.contains(top)) ? '' : 'out of sight at ' + Math.round(r.top) + ' of ' + innerHeight; }, sel);
    const cur = () => p.evaluate(() => { const t = document.activeElement; return { tag: t.tagName, cls: t.className, at: t.selectionStart, near: t.value ? t.value.slice(t.selectionStart, t.selectionStart + 12) : '', lock: !!(t.readOnly || t.disabled) }; });
    // 1
    await setTp({ text: Array(9).fill(A).join('\n'), point: Array(4).fill(B).join(' ') }); await start(); await openTp();
    for (const [n, w, h] of [['pc', 1366, 647], ['low', 1366, 500], ['tablet', 800, 1000], ['phone', 390, 700]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); const s = await inSight('.tp-overlay .tp-edit'); check(!s, '1 ' + n + ': Edit is ' + s); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/edit-' + n + '.png' }); }
    await p.setViewportSize({ width: 1366, height: 768 }); await p.locator('.tp-overlay .tp-edit').first().click(); await p.waitForTimeout(500);
    let c = await cur(); check(c.tag === 'TEXTAREA' && /tp-text/.test(c.cls) && !c.lock, '1: Edit does not open the box: ' + JSON.stringify(c)); await shutTp();
    // 2: tapping a word
    await setTp({ text: A, point: B }); await start(); await openTp();
    const tapWord = async (sel, word) => { const at = await p.evaluate(([sel, word]) => { const e = document.querySelector(sel); const w = document.createTreeWalker(e, 4); let n; while ((n = w.nextNode())) { const i = n.data.indexOf(word); if (i >= 0) { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 1); const r = g.getBoundingClientRect(); return [r.left + 1, r.top + r.height / 2]; } } return null; }, [sel, word]); await p.mouse.click(at[0], at[1]); await p.waitForTimeout(600); };
    await tapWord('.tp-done-t', 'given for'); c = await cur(); check(/tp-text/.test(c.cls) && /^given for/.test(c.near), '2: a word tapped (second line): the cursor is not there: ' + JSON.stringify(c));
    await p.keyboard.type('freely '); await p.waitForTimeout(1200); await shutTp(); let tp = await getTp(); check(tp && tp.text === A.replace('given for', 'freely given for') && tp.point === B, '2: typed, not kept: ' + JSON.stringify(tp));
    await start(); await openTp(); check(await p.evaluate(() => /freely given for/.test(document.querySelector('.tp-done-t').textContent)), '2: gone after a restart');
    // 3
    await tapWord('.tp-done-p', 'river'); c = await cur(); check(/tp-point/.test(c.cls) && /^river/.test(c.near), '3: the chapter’s point tapped: ' + JSON.stringify(c)); await p.keyboard.type('great '); await p.waitForTimeout(1200); await shutTp(); tp = await getTp(); check(tp.point === B.replace('river', 'great river'), '3: the point typed, not kept: ' + tp.point);
    await setTp({ text: A, point: '' }); await start(); await openTp(); await p.locator('.tp-overlay .tp-edit', { hasText: 'Write it' }).click(); await p.waitForTimeout(500); c = await cur(); check(/tp-point/.test(c.cls), '3: Write it does not open the point’s box: ' + JSON.stringify(c)); await shutTp();
    // 4
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveGeneralNote({ title: 'A long note', text: Array(120).fill('A line of the note.').join('\n'), category: '' }); }); await start();
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="general-notes"]').click()); await until(() => !!document.querySelector('#gn-list'), 10000); await p.waitForTimeout(500); await p.locator('#gn-list').getByText('A long note').first().click(); await p.waitForTimeout(900);
    check(!(await inSight('#gn-edit')) || await p.evaluate(() => { const t = document.querySelector('#gn-text'); return !!t && !!t.getClientRects().length && !t.readOnly; }), '4: a long General note opens with no Edit in sight: ' + await inSight('#gn-edit'));
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Changing what you wrote:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: what you wrote can be changed where it is shown: Edit in sight on every screen size, a tap on a word puts the cursor there, and it is kept');
})().catch((e) => { console.error(e); process.exit(1); });

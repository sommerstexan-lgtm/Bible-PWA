// Check: nothing under a writing box is covered by its buttons (v8.75.0).
//  The owner: "the three pills at the bottom right cover up information I need to see". Every writing screen of the steps, on his screen, with and without the narrator bar:
//  the cursor in the box, a name half typed (the spellings show), and mistakes under it.
//
// Needs Playwright with Chromium. Run:  node checks/box-buttons-browser.js   (exit code 1 when wrong)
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
    // What the box's buttons (and the spellings) cover: words of the window the box is in, or each other.
    const covered = () => p.evaluate(() => {
      const box = document.activeElement; if (!box || box.tagName !== 'TEXTAREA') return ['no box'];
      const vis = (b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden', fl = [...document.querySelectorAll('.wc-float, .fv-float, .ask-float')].filter(vis), sp = document.getElementById('spell-strip'), out = [];
      const hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
      const tops = fl.concat(sp && vis(sp) ? [sp] : []), root = box.closest('.overlay') || document.body, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), g = document.createRange();
      if (sp && vis(sp)) fl.forEach((f) => { if (hit(f.getBoundingClientRect(), sp.getBoundingClientRect())) out.push('the spellings are under ' + f.textContent); });
      for (let n; (n = w.nextNode());) {
        const e = n.parentElement; if (!n.data.trim() || !e || !vis(e) || e.closest('.wc-float, .fv-float, .ask-float, .spell-strip, textarea, option, script, style')) continue;
        g.selectNodeContents(n);
        for (const r of g.getClientRects()) for (const f of fl) { const b = f.getBoundingClientRect(); if (!hit(b, r)) continue;
          // really in sight (not scrolled away, not behind another window)
          const x = (Math.max(b.left, r.left) + Math.min(b.right, r.right)) / 2, y = (Math.max(b.top, r.top) + Math.min(b.bottom, r.bottom)) / 2;
          if (document.elementsFromPoint(x, y).filter((k) => !tops.includes(k))[0] === e) out.push(f.textContent + ' covers “' + n.data.trim().slice(0, 40) + '”'); }
      }
      return [...new Set(out)];
    });
    const look = async (n) => { const c = await covered(); if (c.length) { bad.push(n + ': ' + c.slice(0, 3).join('; ')); await shot(n.replace(/\W+/g, '-')); } };
    const tryBox = async (n, sel) => { for (const narr of [false, true]) {
      await p.evaluate((on) => { document.body.classList.toggle('narr-on', on); if (on) document.documentElement.style.setProperty('--narr-h', '64px'); else document.documentElement.style.removeProperty('--narr-h'); window.dispatchEvent(new Event('resize')); }, narr);
      const b = p.locator(sel).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await p.waitForTimeout(500); await look(n + (narr ? ', narrator' : ''));
      await p.keyboard.press('Control+End'); await p.keyboard.type(' The sons of Zerubb'); await p.waitForTimeout(400); check(await p.evaluate(() => !document.getElementById('spell-strip').hidden), n + ': no spellings, nothing was tried'); await look(n + ' typing' + (narr ? ', narrator' : '')); if (!narr) await shot('strip-' + n.replace(/\W+/g, '-'));
      await p.keyboard.type('abel xqzt "wrote they an accusation". '); await p.waitForTimeout(2500); await look(n + ' with mistakes' + (narr ? ', narrator' : ''));
    } };
    await step('verses', '.vn-panel'); await tryBox('verse note', '#note-text'); await p.click('.vn-all'); await p.waitForSelector('.av-panel'); await p.waitForTimeout(600); await tryBox('all verses', '.av-row[data-stop="5"] textarea'); await tryBox('all verses, the last', '.av-row:last-child textarea');
    await step('sections', '.ss-text'); await tryBox('section', '.ss-text'); await p.evaluate(() => document.querySelector('.ss-stops [data-stop^="g"]').click()); await p.waitForTimeout(600); await tryBox('pair', '.ss-text');
    await step('words', '.kw-panel'); await p.click('.kw-word[data-id="k1"]'); await p.waitForSelector('.kw-text'); await tryBox('key word', '.kw-text');
    await step('teaching', '.tf-panel'); await tryBox('teaching 1', '.tf-learn'); await tryBox('teaching 2', '.tf-text:not(.tf-learn)');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Covered by the buttons:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: the buttons of a writing box cover no words, and the spellings stand clear of them');
})().catch((e) => { console.log(e); process.exit(1); });

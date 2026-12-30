// Check: the guide and the Menu (v8.48.0, guide.js, guide-pages.js).
//  1. Every tool in the sidebar has a page; every link, picture and shell action a page names is there, no picture is left
//     over, and every button the guide names in bold is really written that way in the app.
//  2. Each "Open …" button opens its tool for someone who has written nothing yet, and 📖 Guide leads back to that page.
//  4. An outline can be found without AI: the way to do it by hand opens where an outline is typed, first, and what was typed stays.
//  3. The Menu, the toolbar, the sidebar and the welcome open it; search finds; on a phone nothing runs off the side.
//
// Needs Playwright with Chromium. Run:  node checks/guide-browser.js   (exit code 1 when wrong)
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

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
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
    const { PAGES, GROUPS } = await import('file://' + path.join(root, 'guide-pages.js'));
    // 1. the words
    const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const part = (from, to) => { const i = app.indexOf(from); return app.slice(i, app.indexOf(to, i)); };
    const tools = [...part('const SB_GROUPS', 'const SB_TOOLS').matchAll(/a: '([a-z-]+)'/g)].map((m) => m[1]);
    const shell = part('const SHELL_ACTIONS', '\n};');
    const ids = new Set(PAGES.map((p) => p.id)), pics = new Set(), covered = new Set();
    check(ids.size === PAGES.length, '1: two pages have the same id');
    check(tools.length > 40, '1: the sidebar tools could not be read from app.js: ' + tools.length);
    const SAY = /^(go to psalm 1|⋮|install app|add to home screen|share|h\d+|planted tree|vine or vineyard|b 3 .*|save as pdf|ctrl|\+|⌘|esc|way|alt\+s|\/)$/; // examples, keys and other programs' buttons
    const raw = fs.readdirSync(root).filter((f) => /\.(js|html)$/.test(f) && !/^guide/.test(f)).map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n')
      .replace(/&amp;/g, '&').replace(/’/g, "'").toLowerCase();
    const src = raw + raw.replace(/<[^>]+>/g, '');
    for (const p of PAGES) {
      check(GROUPS.some((g) => g.id === p.group), '1: ' + p.id + ' is in no group');
      check(p.what && p.one && p.steps.length, '1: ' + p.id + ' is not finished');
      const text = [p.what, p.when, p.where, ...p.steps.map((s) => s.t), ...(p.tips || [])].filter(Boolean).join('\n');
      for (const id of [...(p.see || []), ...[...text.matchAll(/\[\[([a-z-]+)/g)].map((m) => m[1])]) check(ids.has(id), '1: ' + p.id + ' links to a page that is not there: ' + id);
      for (const a of [p.act, ...(p.covers || []), ...p.steps.map((s) => s.act)].filter(Boolean)) { covered.add(a); check(new RegExp("['\\s]" + a + "'?: ").test(shell), '1: ' + p.id + ' opens a tool that is not there: ' + a); }
      for (const s of p.steps) if (s.img) { pics.add(s.img + '.webp'); check(fs.existsSync(path.join(root, 'guide', s.img + '.webp')), '1: ' + p.id + ' has no picture ' + s.img); }
      for (const m of text.matchAll(/\*\*(.+?)\*\*/g)) for (let w of m[1].split('→')) {
        w = w.replace(/\(\d[^)]*\)/g, '').replace(/’/g, "'").trim().toLowerCase();
        check(!w || /[.?]$/.test(w) || SAY.test(w) || src.includes(w), '1: ' + p.id + ' names a button the app does not have: ' + w);
      }
    }
    for (const t of tools) check(covered.has(t), '1: the sidebar tool "' + t + '" has no page in the guide');
    for (const f of fs.readdirSync(path.join(root, 'guide'))) check(pics.has(f), '1: the picture ' + f + ' is not used');

    const open = async (o) => { const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }, o)); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
      await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse'), null, { timeout: 60000 }); await p.waitForTimeout(400); return p; };
    const tap = (p, q) => p.evaluate((x) => { const e = document.querySelector(x); if (!e) throw new Error('not there: ' + x); e.click(); }, q);
    const title = (p) => p.evaluate(() => { const h = document.querySelector('.gd-overlay .gd-page h2'); return h ? h.textContent : document.querySelector('.gd-overlay .gd-start') ? 'home' : ''; });
    // 2. every "Open" button, four people at a time
    const acts = []; PAGES.forEach((p) => { for (const a of [p.act, ...p.steps.map((s) => s.act)]) if (a && !acts.some((x) => x.a === a)) acts.push({ a, page: p.id, title: p.icon + ' ' + p.title }); });
    const quiet = new Set(['set-anchor', 'anchor', 'font-up', 'fullscreen', 'show-controls', 'listen']); // these open no window
    const queue = acts.slice();
    const worker = async () => {
      const p = await open();
      for (let x; (x = queue.shift());) {
        try {
          await p.evaluate(() => document.querySelectorAll('body > .overlay').forEach((o) => { const c = o.querySelector('.close, [aria-label="Close"]'); if (c) c.click(); if (o.isConnected) o.remove(); }));
          await tap(p, '#btn-help'); await tap(p, '.gd-tile[data-page="' + x.page + '"]'); await tap(p, '.gd-page [data-act="' + x.a + '"]');
          await p.waitForTimeout(700);
          const look = () => p.evaluate(() => ({ said: ((t) => !!t && !t.hidden && t.innerText.length > 20)(document.getElementById('app-status-toast')), guide: !!document.querySelector('.gd-overlay'), win: [...document.querySelectorAll('body > .overlay')].some((o) => o.getClientRects().length && o.innerText.trim().length > 20), chip: !!document.querySelector('#gd-chip .gd-chip-b') && document.querySelector('#gd-chip .gd-chip-b').getClientRects().length > 0 }));
          let s = await look();
          if (!s.win && !s.said && !quiet.has(x.a)) { // the check took the last window away the hard way: begin afresh
            await p.reload(); await p.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse')); await p.waitForTimeout(400);
            await tap(p, '#btn-help'); await tap(p, '.gd-tile[data-page="' + x.page + '"]'); await tap(p, '.gd-page [data-act="' + x.a + '"]'); await p.waitForTimeout(1500); s = await look();
          }
          check(!s.guide, '2: ' + x.a + ': the guide stayed in the way');
          check(s.win || s.said || quiet.has(x.a), '2: ' + x.a + ' opened nothing');
          check(s.chip, '2: ' + x.a + ': no way back to the guide');
          await tap(p, '.gd-chip-b');
          check(await title(p) === x.title, '2: ' + x.a + ': back to the guide led to "' + await title(p) + '", not ' + x.title);
          check(await p.evaluate(() => { const g = document.querySelector('.gd-panel').getBoundingClientRect(), t = document.elementFromPoint(g.left + 40, g.top + 30); return !!t.closest('.gd-overlay'); }), '2: ' + x.a + ': the guide opened behind something');
          await tap(p, '.gd-x');
        } catch (e) { bad.push('2: ' + x.a + ': ' + e.message.split('\n')[0]); }
      }
      check(!p.errs.length, '2: ' + p.errs[0]);
    };
    const doors = async (n, o) => {
      const p = await open(o);
      await tap(p, '[data-w="guide"]'); check(/Your first study/.test(await title(p)), '3 ' + n + ': the welcome does not open the first study');
      await p.keyboard.press('Escape'); check(await p.evaluate(() => !document.querySelector('.gd-overlay')), '3 ' + n + ': Esc does not close the guide');
      await tap(p, '#btn-menu');
      const m = await p.evaluate(() => [...document.querySelectorAll('.menu-panel button')].filter((b) => !b.closest('details:not([open])') && !b.classList.contains('close')).map((b) => b.id));
      check(m[0] === 'menu-guide' && m[1] === 'menu-start', '3 ' + n + ': the guide is not first in the Menu: ' + m);
      check(!m.some((i) => /import|refresh|sample|lock/.test(i)), '3 ' + n + ': seldom-used things are not folded away: ' + m);
      check(await p.evaluate(() => !document.getElementById('menu-clear-sample')), '3 ' + n + ': the Menu offers to remove the real Genesis');
      await tap(p, '#menu-guide'); check(await title(p) === 'home', '3 ' + n + ': Menu → Guide does not open the list');
      const type = async (w) => { await p.fill('.gd-find', w); return p.evaluate(() => [...document.querySelectorAll('.gd-body .gd-tile')].map((b) => b.dataset.page)); };
      for (const [w, id] of [['how do i make the letters bigger', 'text-size'], ['highlight', 'colors'], ['hebrew', 'dictionary'], ['new computer', 'backups'], ['read aloud', 'listen'], ['chiasm', 'shape-idea'], ['map', 'maps'], ['commentary', 'research'], ['extensions', '']]) { const r = await type(w); check(id ? r.slice(0, 4).includes(id) : !r.length, '3 ' + n + ': looking for "' + w + '" gives ' + r); }
      await type('');
      for (const g of ['', ...PAGES.map((x) => x.id)]) {
        const w = await p.evaluate((id) => { document.querySelector('.gd-home').click(); if (id) document.querySelector('.gd-tile[data-page="' + id + '"]').click(); const b = document.querySelector('.gd-body');
          return { off: b.scrollWidth > b.clientWidth + 1, small: [...b.querySelectorAll('button:not(.gd-link)')].filter((x) => x.getBoundingClientRect().height < 44).map((x) => x.textContent.slice(0, 30)).filter(Boolean) }; }, g);
        check(!w.off, '3 ' + n + ': ' + (g || 'the list') + ' runs off the side'); check(!w.small.length, '3 ' + n + ': ' + g + ' has a button too small: ' + w.small[0]);
      }
      check(await p.evaluate(() => document.querySelector('.gd-find').getBoundingClientRect().width > 250), '3 ' + n + ': the search box is too narrow to read');
      await tap(p, '.gd-home'); await tap(p, '.gd-tile[data-page="first-study"]'); await p.waitForTimeout(600);
      check(await p.evaluate(() => { const i = document.querySelector('.gd-pic img'); return i.complete && i.naturalWidth > 300; }), '3 ' + n + ': the first picture does not show');
      await tap(p, '.gd-pic'); await p.keyboard.press('Escape');
      check(/Your first study/.test(await title(p)) && await p.evaluate(() => !document.querySelector('.gd-big')), '3 ' + n + ': Esc on a big picture does not lead back to the page');
      check(!p.errs.length, '3 ' + n + ': ' + p.errs[0]);
    };
    const byHand = async () => {
      const p = await open({ viewport: { width: 1366, height: 599 } });
      await p.evaluate(() => document.querySelectorAll('body > .overlay').forEach((o) => o.remove())); await tap(p, '.sb-tool[data-sb="edit-structure"]'); await p.waitForSelector('.struct-own');
      if (await p.$('#struct-edit')) { await p.click('#struct-edit'); await p.waitForSelector('#struct-edit-input'); }
      const box = await p.evaluate(() => '#' + document.querySelector('.struct-own textarea').id); await p.fill(box, 'A 1-2 my own words');
      const o = await p.evaluate(() => { const h = document.querySelector('.struct-how').getBoundingClientRect(), a = document.getElementById('struct-prompt'), s = document.querySelector('#struct-save, #struct-edit-save').getBoundingClientRect(); return { before: !a || h.top < a.getBoundingClientRect().top, sight: h.bottom < innerHeight && s.bottom < innerHeight }; });
      check(o.before, '4: AI is offered before finding it yourself'); check(o.sight, '4: finding it yourself, or Save, is out of sight');
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/gd-structure.png' });
      await p.click('.struct-how'); check(/without AI/.test(await title(p)), '4: it does not open the page: ' + await title(p));
      await p.waitForTimeout(800); if (process.env.SHOTS) { await p.setViewportSize({ width: 1366, height: 4200 }); await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/gd-byhand.png' }); await p.setViewportSize({ width: 1366, height: 599 }); }
      await tap(p, '.gd-page [data-act="edit-structure"]'); await p.waitForTimeout(700);
      check(await p.evaluate((q) => !document.querySelector('.gd-overlay') && document.querySelectorAll('.struct-own').length === 1 && document.querySelector(q).value === 'A 1-2 my own words', box), '4: coming back, what was typed is gone, or the window is there twice');
      check(!p.errs.length, '4: ' + p.errs[0]);
    };
    await byHand();
    await Promise.all([worker(), worker(), worker(), doors('pc', {}), doors('phone', { viewport: { width: 390, height: 800 } })]);
    console.log('guide: ' + PAGES.length + ' pages, ' + pics.size + ' pictures, ' + acts.length + ' tools opened');
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('The guide:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every tool has its page, picture and working button, with the way back; the Menu begins with the guide');
})().catch((e) => { console.error(e); process.exit(1); });

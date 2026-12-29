// Check: the narrator bar (v8.49.0). 1. ▼ Hide takes it away with its space, ▲ Narrator beside the clock brings it back, a new
//  Listen shows it, Stop closes it, and the last verse scrolls above it. 2. No tool's window runs under it.
//
// Needs Playwright with Chromium. Run:  node checks/narrator-browser.js   (exit code 1 when wrong)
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
    const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const i = app.indexOf('const SB_GROUPS'), all = [...app.slice(i, app.indexOf('const SB_TOOLS', i)).matchAll(/a: '([a-z-]+)'/g)].map((m) => m[1]).filter((a) => !/listen|narr|fullscreen|font|print|prev|next|anchor/.test(a));
    let seen = 0;
    const open = async (o) => { const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, o)); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
      await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse'), null, { timeout: 60000 }); await p.waitForTimeout(400);
      await p.evaluate(() => document.getElementById('btn-listen').click()); await p.waitForFunction(() => { const b = document.getElementById('narr-bar'); return b && !b.hidden; }, null, { timeout: 15000 }); await p.waitForTimeout(500);
      await p.evaluate(() => document.querySelectorAll('body > .overlay').forEach((x) => x.remove())); return p; };
    const state = (p) => p.evaluate(() => { const r = (e) => { if (!e || !e.getClientRects().length) return null; const x = e.getBoundingClientRect(); return { top: x.top, bottom: x.bottom, left: x.left, right: x.right }; };
      const m = document.getElementById('main'); m.scrollTop = m.scrollHeight; return { bar: r(document.getElementById('narr-bar')), hide: r(document.getElementById('narr-hide')), chip: r(document.getElementById('narr-show')), last: r([...document.querySelectorAll('.verse')].pop()), pad: getComputedStyle(document.documentElement).getPropertyValue('--narr-h').trim(), w: innerWidth, h: innerHeight }; });
    const run = async (n, o) => {
      const p = await open(o);
      let s = await state(p);
      check(s.bar && s.hide && s.hide.right <= s.w && s.hide.bottom - s.hide.top >= 38, '1 ' + n + ': no Hide button on the narrator bar');
      check(s.last.bottom <= s.bar.top + 1, '1 ' + n + ': the last verse cannot be scrolled above the bar');
      await p.locator('#narr-hide').click(); await p.waitForTimeout(200); s = await state(p);
      check(!s.bar && s.pad === '0px', '1 ' + n + ': Hide leaves the bar, or its space');
      check(s.chip && s.chip.left >= 0 && s.chip.right <= s.w && s.chip.bottom < 60, '1 ' + n + ': no way to bring the bar back');
      await p.locator('#narr-show').click(); await p.waitForTimeout(200); s = await state(p);
      check(s.bar && !s.chip, '1 ' + n + ': the bar did not come back');
      await p.locator('#narr-hide').click(); await p.evaluate(() => document.getElementById('btn-listen').click()); await p.waitForTimeout(900); s = await state(p);
      check(s.bar && !s.chip, '1 ' + n + ': a new Listen does not show the bar');
      await p.evaluate(() => document.querySelectorAll('body > .overlay').forEach((x) => x.remove()));
      await p.locator('#narr-stop').click(); s = await state(p); check(!s.bar && !s.chip, '1 ' + n + ': Stop does not close the player');
      check(!p.errs.length, n + ': ' + p.errs[0]);
    };
    const windows = async (n, o, queue) => {
      const p = await open(o);
      for (let a; (a = queue.shift());) {
        await p.evaluate((x) => { const b = document.querySelector('.sb-tool[data-sb="' + x + '"]'); if (b) b.click(); }, a); await p.waitForTimeout(600);
        for (let i = 0; i < 40 && await p.evaluate(() => [...document.querySelectorAll('body > .overlay')].some((x) => !x.firstElementChild)); i++) await p.waitForTimeout(200); // a window still reading what it shows
        const r = await p.evaluate(() => { const b = document.getElementById('narr-bar'); const t = b.hidden ? innerHeight : b.getBoundingClientRect().top; const w = [...document.querySelectorAll('body > .overlay')].filter((x) => x.getClientRects().length); const c = w.map((x) => x.firstElementChild.getBoundingClientRect()).filter((x) => x.bottom > t + 1).length; w.forEach((x) => x.remove()); return { n: w.length, c, bar: !b.hidden }; });
        if (r.n && r.bar) seen++;
        check(!r.c, '2 ' + n + ': ' + a + ' runs under the narrator bar');
      }
    };
    const pc = { viewport: { width: 1366, height: 768 } }, ph = { viewport: { width: 390, height: 760 } };
    const q1 = all.slice(), q2 = all.slice();
    await Promise.all([run('pc', pc), run('phone', ph), windows('pc', pc, q1), windows('phone', ph, q2)]);
    check(seen > 40, '2: only ' + seen + ' windows were looked at');
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('The narrator bar:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: the narrator bar hides and comes back, and no window runs under it');
})().catch((e) => { console.error(e); process.exit(1); });

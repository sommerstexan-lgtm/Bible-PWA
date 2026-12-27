// Check: a stranger's first visit (v8.47.0, welcome.js).
//  1. The whole Bible is there with no tap, at Genesis 1, with the welcome and nothing asking to be loaded; on a phone
//     nothing runs off the side and the chapter's name stands whole. 2. Closed, the welcome stays closed. 3. Someone who
//     has studied here before never sees it. 4. The Bible files cannot be had: the sample opens, with the way to load them.
//  5. About names what goes out, the terms and the sources; it knows every outside address the app has.
//
// Needs Playwright with Chromium. Run:  node checks/first-visit-browser.js   (exit code 1 when wrong)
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
    const open = async (o, before) => { const ctx = await browser.newContext(Object.assign({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block' }, o)); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); if (before) await before(p); await p.goto(U); await ready(p); return p; };
    const ready = async (p) => { await p.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse'), null, { timeout: 60000 }); await p.waitForTimeout(500); };
    const see = (p) => p.evaluate(() => { const vis = (q) => { const e = document.querySelector(q); return !!(e && e.getClientRects().length); };
      const t = document.querySelector('.chapter-bar-title'), r = t.getBoundingClientRect();
      return { welcome: vis('.welcome'), banner: vis('#load-kjv-banner'), title: t.textContent.replace(/[▾\s]+$/, '').trim(), whole: r.right <= innerWidth + 1 && t.scrollWidth <= t.clientWidth + 1, wide: document.documentElement.scrollWidth > innerWidth + 1,
        cards: [...document.querySelectorAll('.welcome-go > *')].every((b) => { const x = b.getBoundingClientRect(); return x.height >= 48 && x.left >= 0 && x.right <= innerWidth; }), body: document.querySelector('#main').innerText.slice(0, 900) }; });
    const books = (p) => p.evaluate(async () => { const st = await import('/storage.js'); const b = await st.getAllBooks(); return b.length + '/' + b.reduce((a, x) => a + x.chapters.reduce((c, y) => c + y.verses.length, 0), 0); });
    await Promise.all([
      (async () => { for (const [n, o] of [['pc', {}], ['phone', { viewport: { width: 390, height: 800 } }]]) {
        const p = await open(o); const s = await see(p);
        check(await books(p) === '66/31102', '1 ' + n + ': the whole Bible is not there: ' + await books(p));
        check(s.welcome && !s.banner && s.cards, '1 ' + n + ': the welcome is not right: ' + JSON.stringify(s));
        check(s.title === 'Genesis 1' && s.whole && !s.wide, '1 ' + n + ': the page does not fit, or opened elsewhere: ' + JSON.stringify(s));
        if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/visit-' + n + '.png' });
        if (n === 'pc') {
          await p.click('.welcome [data-w="books"]'); check(await p.waitForSelector('body > .overlay', { timeout: 5000 }).then(() => true, () => false), '1: Choose a chapter opens nothing');
          await p.reload(); await ready(p); check((await see(p)).welcome, '1: the welcome is gone before it was closed');
          await p.click('.welcome-x'); await p.reload(); await ready(p); check(!(await see(p)).welcome, '2: closed, the welcome came back');
          await p.evaluate(() => { localStorage.removeItem('kjv-welcome'); }); await p.reload(); await ready(p); check(!(await see(p)).welcome, '3: someone who has been here before is welcomed as new');
          await p.evaluate(() => document.getElementById('btn-menu').click()); await p.waitForTimeout(400); await p.evaluate(() => document.getElementById('menu-about').click()); await p.waitForSelector('.about');
          const t = await p.evaluate(() => document.querySelector('.about').innerText);
          for (const w of ['Terms', 'Backups', 'bible.helloao.org', 'Esri', 'OpenStreetMap', 'Hugging Face', 'claude.ai', 'CC BY-SA', 'Kokoro', 'Leaflet']) check(t.includes(w), '5: About does not name ' + w);
          if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/visit-about.png' });
        }
        check(!p.errs.length, n + ': page errors: ' + p.errs.join(' | ')); await p.context().close(); } })(),
      (async () => { const p = await open({}, (q) => q.route(/kjv-(ot|nt)\.json/, (r) => r.abort())); const s = await see(p); check(s.banner && /In the beginning/.test(await p.evaluate(() => document.querySelector('.verse').innerText.replace(/\s+/g, ' '))), '4: without the Bible files the sample and its button are not there: ' + JSON.stringify(s)); await p.context().close(); })()
    ]);
    const known = ['server.arcgisonline.com', 'www.openstreetmap.org', 'bible.helloao.org', 'www.openbible.info', 'www.wineofcana.com', 'html2canvas.hertzen.com', 'hertzen.com', 'leafletjs.com', 'www.w3.org', 'github.com', 'claude.ai'];
    fs.readdirSync(root).filter((f) => /\.js$|^index\.html$/.test(f)).forEach((f) => { for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/g)) if (!known.includes(m[1])) bad.push('5: ' + f + ' has an address About may not name: ' + m[1]); });
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('First visit:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: a first visit opens on Genesis 1 with the whole Bible and a welcome, fits a phone, and About is true to what goes out');
})().catch((e) => { console.error(e); process.exit(1); });

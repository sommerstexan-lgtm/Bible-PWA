// Check: the Bible text on a device is the KJV, every verse (v8.86.1, kjv-verify.js).
//  The owner copied Exodus 28:30 from the app, and it was another translation. A stored verse that differs is put right at the start, his colors move
//  with their words, his notes stay, he is told once, and a file with another translation cannot put it back.
//
// Needs Playwright with Chromium. Run:  node checks/kjv-verify-browser.js   (exit code 1 when wrong)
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
  const V = await import('../kjv-verify.js');
  { const was = 'You shall put in the breastplate when he goes in before Yahweh. Aaron shall', now = 'And thou shalt put in the breastplate when he goeth in before the Lord: and Aaron shall', w = (r) => now.slice(r.start, r.end), at = (x) => { const s = was.indexOf(x); return { color: 'x', start: s, end: s + x.length }; };
    const r = V.moveRanges([at('breastplate'), at('put in the breastplate'), at('Yahweh'), { color: 'x', start: 0, end: was.length }, at('You')], was, now).map(w);
    check(r[0] === 'breastplate' && r[1] === 'put in the breastplate' && r[2] === 'the Lord: and' && r[3] === now && r[4] === 'And thou shalt', '1: the colors moved to: ' + r.join(' | ')); }
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const U = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); } catch (_) {} const l = window.__lines = []; new MutationObserver(() => { document.querySelectorAll('#boot li, #boot .boot-line').forEach((x) => { const t = x.textContent.trim(); if (!l.includes(t)) l.push(t); }); }).observe(document, { childList: true, subtree: true, characterData: true }); });
    const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const until = async (fn, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    const open = async () => { await p.goto(U); check(await until(() => !document.getElementById('boot') && !!document.querySelector('.verse')), 'the app did not open'); await p.waitForTimeout(500); };
    const text = (b, c, v) => p.evaluate(async ([b, c, v]) => (await (await import('/storage.js')).getBook(b)).chapters.find((x) => +x.number === c).verses.find((x) => +x.number === v).text, [b, c, v]);
    const told = () => p.evaluate(() => (document.querySelector('.kjv-sure') || {}).innerText || '');
    await open(); await open(); check(!await told() && await p.evaluate(() => window.__lines.some((x) => /31,102 verses, each as the KJV has it/.test(x))), '2: a good device: ' + await told() + await p.evaluate(() => window.__lines.join(' | ')));
    const E = { exo: [28, 30, "You shall put in the breastplate of judgment the Urim and the Thummim; and they shall be on Aaron’s heart, when he goes in before Yahweh. Aaron shall bear the judgment of the children of Israel on his heart before Yahweh continually."], lev: [8, 8, 'He placed the breastplate on him. He put the Urim and Thummim in the breastplate.'] };
    await p.evaluate(async (E) => { const st = await import('/storage.js'); for (const [id, [c, v, t]] of Object.entries(E)) { const b = await st.getBook(id); b.chapters.find((x) => +x.number === c).verses.find((x) => +x.number === v).text = t; await st.putBook(b); }
      const s = E.exo[2].indexOf('breastplate'); await st.setHighlights('exo.28.30', [{ color: 'lblue', start: s, end: s + 11 }]); await st.setNote('exo.28.30', 'My note: "when he goes in before Yahweh"'); await st.saveLastPosition({ bookId: 'exo', chapter: 28 }); }, E);
    await open(); const say = await told();
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/kjv-sure.png' });
    const ex = await text('exo', 28, 30), lv = await text('lev', 8, 8);
    check(/^And thou shalt put in the breastplate/.test(ex) && /he goeth in before the Lord/.test(ex) && /^And he put the breastplate upon him/.test(lv), '3: still not the KJV: ' + ex + ' / ' + lv);
    check(/2 verses/.test(say) && /Exodus/.test(say) && /Leviticus/.test(say), '3: he is told: ' + say);
    const k = await p.evaluate(async () => { const st = await import('/storage.js'); return [await st.getHighlights('exo.28.30'), (await st.getNoteRecord('exo.28.30')).text]; });
    check(k[0].length === 1 && ex.slice(k[0][0].start, k[0][0].end) === 'breastplate' && /before Yahweh/.test(k[1]), '3: his color or his note: ' + JSON.stringify(k));
    await p.click('.kjv-sure-ok'); check(/And thou shalt put in the breastplate/.test(await p.evaluate(() => document.querySelector('#main .verse[data-key="exo.28.30"]').textContent)) && !await told(), '3: the page does not show it');
    await open(); check(!await told(), '4: he is told again at the next start');
    // a backup with the other text, restored: at the next start it is the KJV again
    await p.evaluate(async (E) => { const st = await import('/storage.js'), b = await st.getBook('lev'); b.chapters.find((x) => +x.number === 8).verses.find((x) => +x.number === 8).text = E.lev[2]; await st.importAllData({ format: 'kjv-study-backup', books: [b] }); }, E);
    await open(); check(/1 verse on/.test(await told()) && /^And he put/.test(await text('lev', 8, 8)), '5: after a backup: ' + await told());
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('The KJV on the device:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: every verse on the device is the KJV; one that is not is put right, with his colors, and he is told once');
})().catch((e) => { console.error(e); process.exit(1); });

// Check: Restore from a backup, in the app (v8.51.2).
//  A key word's note saved later in the backup is put in; a note that is newer on the device is never replaced; words only on the
//  device stay; a backup with a few chapters in it touches nothing else.
//
// Needs Playwright with Chromium. Run:  node checks/restore-browser.js   (exit code 1 when wrong)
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
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); } catch (_) {} }); // its own check: keyverse-browser.js
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await until(async () => !!(await import('/storage.js')), 20000); await p.waitForTimeout(1500);
    const r = await p.evaluate(async () => {
      const st = await import('/storage.js');
      const w = (id, text, why) => ({ id, kind: 'ws', text, why, whyBy: {}, scope: { type: 'chapter' } });
      const file = (savedAt, why) => ({ format: 'kjv-study-backup', version: 6, keyWords: [{ key: 'ezr.3', savedAt, items: [w('a', 'began', why), w('c', 'house', 'from the backup')] }] });
      const why = async (k) => (await st.getKeyWords(k)).map((x) => x.id + ':' + x.why).join('|');
      await st.setKeyWords('ezr.3', [w('a', 'began', 'on the device'), w('b', 'altar', 'only here')]);
      await st.setKeyWords('isa.54', [w('z', 'forth', 'not in the file')]);
      const n = await st.saveGeneralNote({ title: 'Isaiah 54', text: 'my own' });
      await st.importAllData(file('2001-01-01T00:00:00.000Z', 'an older note')); const older = await why('ezr.3');
      await st.importAllData(file(new Date(Date.now() + 60000).toISOString(), 'a later note')); const later = await why('ezr.3');
      return { older, later, other: await why('isa.54'), note: ((await st.getAllGeneralNotes()).find((x) => x.id === n.id) || {}).text };
    });
    check(r.older === 'a:on the device|b:only here|c:from the backup', 'an older backup replaced a newer note: ' + r.older);
    check(r.later === 'a:a later note|b:only here|c:from the backup', 'a later note in the backup is left out: ' + r.later);
    check(r.other === 'z:not in the file' && r.note === 'my own', 'something that is not in the file was changed: ' + JSON.stringify(r));
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Restore:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Restore puts in later notes on key words, keeps newer ones, and touches nothing that is not in the file');
})().catch((e) => { console.error(e); process.exit(1); });

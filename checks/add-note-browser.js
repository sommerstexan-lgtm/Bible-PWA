// Check: a note saved from a link (add-note.html). It is shown first and saved only by the button; the words are kept exactly; the
//  same link never makes a second copy or writes over a changed one; other notes stay; a broken link, or a browser without the
//  study, saves nothing; what is in the link is shown as words, never run; and the note never goes to the server.
//
// Needs Playwright with Chromium. Run:  node checks/add-note-browser.js   (exit code 1 when wrong)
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
    const asked = []; server.on('request', (r) => asked.push(r.url));
    const link = (o) => U.replace('index.html', 'add-note.html') + '#' + require('zlib').deflateSync(Buffer.from(JSON.stringify(o))).toString('base64url');
    const N = { title: 'A made-up note', text: 'First line\n\n## A heading\n“Quoted” ′ <img src=x onerror="window.bad=1">' };
    const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, serviceWorkers: 'block' });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const notes = () => p.evaluate(async () => (await (await import('/storage.js')).getAllGeneralNotes()).filter((n) => /made-up|other/.test(n.title)));
    const go = async (u) => { await p.goto('about:blank'); await p.goto(u); await p.waitForFunction(() => !/Reading/.test(document.getElementById('say').textContent)); return p.evaluate(() => ({ say: document.getElementById('say').textContent, save: !document.getElementById('save').hidden })); };
    let s = await go(link(N)); check(await p.evaluate(() => !document.getElementById('copy').hidden), 'no way to copy the note where there is no study');
    check(!s.save && /not in this browser/.test(s.say), 'offers to save where there is no study: ' + s.say);
    await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse'), null, { timeout: 60000 });
    await p.evaluate(async () => { await (await import('/storage.js')).saveGeneralNote({ id: 'o', title: 'other', text: 'stays', category: 'Uncategorized' }); });
    // the app is open in another window, with a General notes list that is set to one category
    await p.evaluate(() => localStorage.setItem('kjv-gn-view', JSON.stringify({ cat: 'Chapter overviews', book: 'ezr', q: 'zzz' })));
    const w = await ctx.newPage(); w.on('pageerror', (e) => errs.push(e.message)); await w.goto(U); await w.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse'), null, { timeout: 60000 });
    await w.evaluate(() => document.querySelector('.sb-tool[data-sb="general-notes"]').click()); await w.waitForTimeout(700);
    s = await go(link(N)); check(s.save && (await notes()).length === 1, 'not shown first, or saved without a tap');
    check(await p.evaluate(() => !window.bad && !document.querySelector('main img') && document.documentElement.scrollWidth <= innerWidth), 'the link\'s words are run, or run off the side');
    await p.click('#save'); await p.waitForFunction(() => /Saved/.test(document.getElementById('say').textContent));
    await w.bringToFront(); await w.waitForTimeout(1200);
    check(await w.evaluate((t) => { const r = document.querySelectorAll('.gn-list-panel'); return r.length === 1 && r[0].querySelector('.gn-row').innerText.includes(t); }, N.title), 'an open, filtered General notes list does not show the new note first');
    await w.close(); await p.bringToFront();
    let n = await notes(); check(n.length === 2 && n.some((x) => x.title === N.title && x.text === N.text) && n.some((x) => x.text === 'stays'), 'not saved exactly: ' + JSON.stringify(n));
    await p.evaluate(async (t) => { const st = await import('/storage.js'); const x = (await st.getAllGeneralNotes()).find((y) => y.title === t); x.text = 'changed'; await st.saveGeneralNote(x); }, N.title);
    s = await go(link(N)); n = await notes(); check(!s.save && /is in your/.test(s.say) && n.length === 2 && n.some((x) => x.text === 'changed'), 'the same link twice: ' + s.say);
    for (const at of [90, 120, 150]) { const l = link(N), i = l.indexOf('#') + at - 60; s = await go(l.slice(0, i) + (l[i] === 'A' ? 'B' : 'A') + l.slice(i + 1)); check(!s.save && /whole/.test(s.say), 'a link with one wrong letter is taken: ' + s.say); }
    s = await go(link(N).slice(0, -9)); check(!s.save && /whole/.test(s.say), 'a broken link: ' + s.say);
    await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse'), null, { timeout: 60000 });
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="general-notes"]').click()); await p.waitForTimeout(1200);
    check(await p.evaluate((t) => [...document.querySelectorAll('body > .overlay')].some((o) => o.innerText.includes(t)), N.title), 'the note is not in the General notes list');
    await go(link(N)); await p.click('#open'); await p.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse'), null, { timeout: 60000 }); await p.waitForTimeout(900);
    check(await p.evaluate(() => [...document.querySelectorAll('body > .overlay')].some((o) => [...o.querySelectorAll('input, textarea')].some((x) => x.value === 'A made-up note')) && !location.hash), '“Show me the note” does not open it');
    // v8.49.5: a search no note matches in full shows the closest, and the measures tool
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveGeneralNote({ title: 'Shekel Weight', category: 'Word & name studies', text: 'A shekel is about 11 grams.' }); await st.saveGeneralNote({ title: 'Made up', category: '', text: 'Nothing of the kind.' }); });
    await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && !!document.querySelector('.verse'), null, { timeout: 60000 });
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="general-notes"]').click()); await p.waitForSelector('#gn-filter');
    for (const q of ['weights and measures', 'measures of weight and other types', 'measurements', 'shekel conversion chart']) {
      await p.fill('#gn-filter', q); await p.waitForTimeout(700);
      check(await p.evaluate(() => { const r = document.querySelectorAll('#gn-list .gn-row'); return !!r[0] && /Shekel Weight/.test(r[0].innerText) && !!document.querySelector('.gn-measures'); }), 'searching “' + q + '” does not show the note on the shekel first');
    }
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/near.png' });
    await p.fill('#gn-filter', 'made up shekel weight'); await p.fill('#gn-filter', 'nothing kind'); await p.waitForTimeout(700); check(await p.evaluate(() => /Made up/.test(document.querySelector('#gn-list .gn-row').innerText)), 'a note with the words is not first');
    await p.fill('#gn-filter', 'measurements'); await p.waitForTimeout(700);
    await p.locator('#gn-list .gn-row').first().click(); await p.waitForTimeout(600); check(await p.evaluate(() => [...document.querySelectorAll('.overlay input')].some((x) => x.value === 'Shekel Weight')), 'the closest note does not open');
    check(!asked.some((u) => /#|made-up/.test(u)) && asked.length > 5, 'the note went to the server');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('A note from a link:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: a note from a link is shown, saved once by its button, exactly, and never leaves the device');
})().catch((e) => { console.error(e); process.exit(1); });

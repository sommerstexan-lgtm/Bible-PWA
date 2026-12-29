// Check: 💬 Read for meaning, in the app (v8.56.0): out in one copy, back in one paste, each correction decided by itself.
//
// Needs Playwright with Chromium. Run:  node checks/read-chapter-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.route('https://claude.ai/**', (r) => r.fulfill({ body: 'stand-in' }));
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

    const start = async () => { await p.goto(U); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const restart = async () => { await p.waitForTimeout(300); await p.reload(); await until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000); await p.waitForTimeout(500); };
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    const back = () => p.evaluate(() => { const b = document.getElementById('sb-back-top'); return b.getClientRects().length ? b.textContent : ''; });
    const windows = () => p.evaluate(() => [...document.querySelectorAll('body > .overlay')].filter((o) => o.getClientRects().length).length);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });
      await start();
      if (await p.evaluate(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    const ONE = 'The adversaries asked to help, and Haggai refused them (Ezra 4:3).', TWO = 'The work of God was stopped for ever (Ezra 4:24).', W = 'The builders did what Cyrus forbade (Ezra 4:3).';
    const seed = (whole) => p.evaluate(async ([ONE, TWO, W, whole]) => { const st = await import('/storage.js'); const r = await st.getLiteraryStructureUser('ezr.4'), s = r.structure;
      s.elements.forEach((e, i) => { e.answers = [i === 0 ? ONE : i === s.elements.length - 1 ? TWO : '', '', '', '', '']; }); await st.saveLiteraryStructure('ezr.4', r.outlineText, s);
      const kw = (await st.getKeyWords('ezr.4')).slice(0, 1); kw[0].why = W; kw[0].whyBy = {}; await st.setKeyWords('ezr.4', kw);
      const n = (await st.getAllGeneralNotes()).find((x) => /Ezra 4/.test(x.title)); await st.saveGeneralNote(Object.assign({}, n || {}, { title: 'Ezra 4 — The work', category: 'Chapter overviews', wholeDoc: whole ? '2026-12-23T00:00:00.000Z' : undefined, text: whole ? 'My whole document.\n' + ONE + '\n' + W + '\nThe end.' : 'My own line stays.\n\n———— Study notes from Chapter study, wrapped up Dec 23, 2026 ————\n\nold text' })); }, [ONE, TWO, W, whole]);
    const saved = () => p.evaluate(async () => { const st = await import('/storage.js'); const s = (await st.getLiteraryStructureUser('ezr.4')).structure; return { a: s.elements[0].answers[0], z: s.elements[s.elements.length - 1].answers[0], w: (await st.getKeyWords('ezr.4'))[0].why, n: (await st.getAllGeneralNotes()).find((x) => /Ezra 4/.test(x.title)).text }; });
    const click = (q) => p.evaluate((q) => document.querySelector(q).click(), q);
    const text = (q) => p.evaluate((q) => { const x = document.querySelector(q); return x ? x.innerText : ''; }, q);
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/rm-' + n + '.png' }); };
    const openIt = async () => { await tap('chapter-study'); await until(() => !!document.querySelector('#cs-check-btn')); await p.waitForTimeout(1500); await click('#cs-check-btn'); await until(() => !!document.querySelector('.rc-read'), 40000); await p.waitForTimeout(300); };
    await seed(false); await start(); await openIt(); await shot('check');
    // 1. Everything written is copied, the word's note too, and the address opened holds nothing
    await click('.rc-read'); await until(() => !!document.querySelector('.rm-copy')); await shot('start');
    const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), p.locator('.rm-copy').click()]);
    check(!!pop && /^https:\/\/claude\.ai\/new$/.test(pop.url()), '1: Claude did not open, or the address holds more than it should'); if (pop) await pop.close(); await p.bringToFront(); await p.waitForTimeout(600);
    const q = await p.evaluate(() => navigator.clipboard.readText());
    for (const t of [ONE, TWO, W]) check(q.includes(t), '1: not copied: ' + t);
    check(/\[BOX 1\] A — Main point · about A \(Ezra 4:1.3\)/.test(q) && /Ezra 4:24 Then ceased/.test(q), '1: a box without its verses, or no chapter: ' + q.slice(-900));
    const num = (t) => { const m = q.slice(0, q.indexOf(t)).match(/\[BOX (\d+)\]/g); return m.pop().match(/\d+/)[0]; };
    // 2. The wrong thing pasted is said to be so
    const paste = async (t) => { await p.locator('.rm-in').fill(t); await p.locator('.rm-read').click(); await p.waitForTimeout(500); };
    await paste(q); check(/question you sent/.test(await text('.rm-said')), '2: his own question pasted back'); await paste('Lovely.'); check(/No corrections could be read/.test(await text('.rm-said')), '2: another form');
    await paste('READ: Ezra 9\nBOX: 1\nWRONG: a\nRIGHT: b\nCORRECTIONS: 1'); check(/about Ezra 9/.test(await text('.rm-said')), '2: the answer for another chapter');
    // 3. The corrections, each with its reason and the app's own verse; a wrong quotation in one is said; nothing changed yet
    const A = 'READ: Ezra 4\n\nBOX: ' + num(ONE) + '\nWRONG: Haggai refused them\nRIGHT: Zerubbabel and Jeshua refused them\nWHY: Ezra 4:3 names them.\nVERSES: Ezra 4:3\n\nBOX: ' + num(TWO) + '\nWRONG: was stopped for ever\nRIGHT: ceased "unto the third year of the reign of Darius"\nWHY: It had an end.\nVERSES: Ezra 4:24\n\nBOX: ' + num(W) + '\nWRONG: what Cyrus forbade\nRIGHT: what Cyrus commanded\nWHY: He commanded it.\nVERSES: Ezra 4:3\n\nBOX: 1\nWRONG: words that are nowhere\nRIGHT: other words\nWHY: x\nVERSES: Ezra 4:99\n\nCORRECTIONS: 5';
    await paste('```\n' + A + '\n```'); check(await until(() => document.querySelectorAll('.rm-card').length === 4), '3: not all are shown: ' + await text('.rm-body'));
    await until(() => document.querySelectorAll('.rm-v').length >= 3 && /not a verse/.test(document.querySelector('.rm-list').innerText)); await shot('list');
    let c = await p.evaluate(() => [...document.querySelectorAll('.rm-card')].map((x) => x.innerText));
    check(/But Zerubbabel, and Jeshua/.test(c[0]) && /Ezra 4:3 names them/.test(c[0]), '3: the verse or the reason is missing: ' + c[0]); check(/The app checked this correction/.test(c[1]), '3: a wrong quotation in a correction is not said: ' + c[1]);
    check(!/The app checked/.test(c[0] + c[2]), '3: a right correction is called wrong: ' + c[0] + c[2]); check(/not in your writing/.test(c[3]) && /not a verse/.test(c[3]), '3: ' + c[3]); check(/gave 5 corrections, and 4/.test(await text('.rm-body')), '3: one that is missing is not said');
    check(!(await p.evaluate(() => [...document.querySelectorAll('.rm-overlay button')].some((b) => /all (in|of them)/i.test(b.textContent)))), '3: a button puts them all in');
    let s = await saved(); check(s.a === ONE && s.z === TWO && s.w === W, '3: something was changed before a tap');
    // 4. One put in, one left, one put in and taken back; only what was tapped changes
    const card = (k, b) => p.evaluate(([k, b]) => document.querySelector('.rm-card[data-k="' + k + '"] ' + b).click(), [k, b]);
    const settled = (k, on) => until(new Function('const x = document.querySelector(\'.rm-card[data-k="' + k + '"] .rm-undo\'); return ' + (on ? '!!x' : '!!document.querySelector(\'.rm-card[data-k="' + k + '"] .rm-leave\')') + ';'), 20000);
    await card(0, '.rm-yes'); check(await settled(0, true), '4: it was not put in'); await card(1, '.rm-leave'); await settled(1, true); await card(2, '.rm-yes'); await settled(2, true);
    s = await saved(); check(s.a === 'The adversaries asked to help, and Zerubbabel and Jeshua refused them (Ezra 4:3).' && s.z === TWO && s.w === 'The builders did what Cyrus commanded (Ezra 4:3).', '4: the boxes hold: ' + JSON.stringify([s.a, s.z, s.w]));
    await card(2, '.rm-undo'); await settled(2, false); s = await saved(); check(s.w === W, '4: Undo left: ' + s.w); await shot('some');
    // 5. The app closed in the middle: it is all still there, and Chapter study says so; the General Note follows on leaving
    await start(); await tap('chapter-study'); check(await until(() => /2 corrections from Claude to decide/.test((document.querySelector('.read-wait') || {}).innerText || ''), 20000), '5: Chapter study does not say what is waiting: ' + await text('.read-wait')); await shot('wait');
    await click('.read-wait button'); await until(() => document.querySelectorAll('.rm-card').length === 4); await card(2, '.rm-yes'); await settled(2, true); await p.evaluate(() => { document.querySelector('.rm-done').click(); });
    await until(async () => { const st = await import('/storage.js'); return !(await st.getAllGeneralNotes()).some((x) => /old text/.test(x.text)); }, 20000); s = await saved();
    check(/My own line stays\./.test(s.n) && /Zerubbabel and Jeshua refused them/.test(s.n) && !/Haggai/.test(s.n), '5: the General Note is not up to date: ' + s.n.slice(0, 500));
    // 5b. All decided: read for meaning, the accepted words too. One of the answers was missing nothing but its count, so it was whole.
    const meant = () => p.evaluate(async () => { const m = JSON.parse(localStorage.getItem('kjv-check-marks') || '{}')['ezr.4'] || {}; return (m.read || []).length; }); check(await meant() >= 4, '5b: the boxes are not marked as read: ' + await meant());
    // 6. Open its box, and the way back
    await start(); await tap('chapter-study'); await until(() => !!document.querySelector('.read-wait button')); await click('.read-wait button'); await until(() => document.querySelectorAll('.rm-card').length === 4); await card(1, '.rm-undo'); await settled(1, false); await card(1, '.rm-open');
    check(await until(() => { const a = document.activeElement; return a && a.tagName === 'TEXTAREA' && /stopped for ever/.test(a.value) && a.value.slice(a.selectionStart, a.selectionEnd) === 'was stopped for ever'; }, 15000), '6: the box did not open at the words');
    check(await p.evaluate(() => [...document.querySelectorAll('button')].some((b) => /Back to Read for meaning/.test(b.textContent) && b.getClientRects().length)), '6: no way back');
    // 7. Your own whole document is corrected in place; a phone holds it all
    await seed(true); await p.evaluate(() => localStorage.removeItem('kjv-read|ezr.4')); await start(); await openIt(); await click('.rc-read'); await until(() => !!document.querySelector('.rm-in')); await paste(A.replace('CORRECTIONS: 5', 'CORRECTIONS: 4')); await until(() => document.querySelectorAll('.rm-card').length === 4);
    await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(1500); await shot('phone'); check(await p.evaluate(() => { const b = document.querySelector('.rm-body'); return b.scrollWidth <= b.clientWidth + 1 && [...document.querySelectorAll('.rm-yes, .rm-leave')].every((x) => x.getBoundingClientRect().right <= innerWidth); }), '7: it does not fit a phone');
    await card(0, '.rm-yes'); await settled(0, true); await click('.rm-overlay .gdc-close'); await until(async () => { const st = await import('/storage.js'); return (await st.getAllGeneralNotes()).some((x) => /Zerubbabel and Jeshua refused/.test(x.text)); }, 20000); s = await saved();
    check(/^My whole document\.[\s\S]*Zerubbabel and Jeshua refused them[\s\S]*Cyrus forbade[\s\S]*The end\.$/.test(s.n), '7: the whole document holds: ' + s.n);
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Read for meaning:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: everything written goes to Claude in one copy; each correction comes back with its verse, goes in only when tapped, and can be undone; nothing is lost on the way');
})().catch((e) => { console.error(e); process.exit(1); });

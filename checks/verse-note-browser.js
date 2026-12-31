// Check: a verse's note (v8.59.0, verse-note-view.js). The verse, the question, the box and the buttons to the next verse are all in
//  sight without scrolling, on the owner's Chromebook with the narrator bar open; Next saves and opens the next verse with the cursor
//  in its box; an empty verse stores nothing; a range that overlaps keeps you there with your words; a shared note says so and keeps
//  its links; nothing the old window could do is gone; and Chapter study's verse notes ask the same question.
//
// Needs Playwright with Chromium. Run:  node checks/verse-note-browser.js   (exit code 1 when wrong)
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
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 })); await st.saveLastPosition({ bookId: 'ezr', chapter: 10 }); });
    await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('[data-act="note"][data-key="ezr.10.9"]'), 60000);
    const open = async (k) => { await p.evaluate((k) => document.querySelector('.verse-actions [data-act="note"][data-key="' + k + '"]').click(), k); await p.waitForSelector('.vn-panel #note-text'); await p.waitForTimeout(500); };
    const note = (k) => p.evaluate(async (k) => (await import('/storage.js')).getNoteRecord(k), k);
    const head = () => p.evaluate(() => document.querySelector('.vn-panel h2').textContent);
    const inBox = () => p.evaluate(() => document.activeElement && document.activeElement.id === 'note-text');
    const unseen = () => p.evaluate(() => ['.vn-head h2', '.vn-verse', '.vn-q', '#note-text', '.vn-nav'].filter((s) => { const e = document.querySelector('.vn-panel ' + s); if (!e) return true; const r = e.getBoundingClientRect(), pr = e.closest('.panel').getBoundingClientRect(); return r.top < pr.top - 1 || r.bottom > pr.bottom + 1 || r.bottom > innerHeight; }));
    // 1: everything needed is in sight, at his size, with the narrator bar
    await p.setViewportSize({ width: 1366, height: 599 });
    await p.evaluate(() => { document.body.classList.add('narr-on'); document.documentElement.style.setProperty('--narr-h', '64px'); });
    await open('ezr.10.9');
    let u = await unseen(); check(!u.length, '1: not in sight without scrolling: ' + u.join(', '));
    check(await head() === 'Ezra 10:9' && await p.evaluate(() => /trembling because of this matter/.test(document.querySelector('.vn-verse').textContent) && /^Your note on Ezra 10:9$/.test(document.querySelector('.bg-t').textContent) && /^Tell what happens in this verse: who/.test(document.querySelector('.bg-s').textContent)), '1: the verse or the question is wrong');
    check(await inBox(), '1: the cursor is not in the box');
    check(await p.evaluate(() => !document.querySelector('.vn-more').open && !!document.querySelector('.vn-panel .gl-listen')), '1: More is open, or there is no Listen');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/note.png' });
    // 1b (v8.82.0): "Also in this chapter", in sight with all the rest; a tap opens the verses, the box keeps its cursor and its words
    await until(() => !document.querySelector('.vn-rep').hidden); u = await unseen(); const rep = await p.evaluate(() => { const r = document.querySelector('.vr-line').getBoundingClientRect(); return { h: Math.round(r.height), top: r.top, bottom: r.bottom, box: document.querySelector('#note-text').getBoundingClientRect().bottom, t: document.querySelector('.vr-line').textContent }; });
    check(!u.length && rep.h < 40 && rep.top > rep.box && rep.bottom < 535 && /^Also in this chapter:/.test(rep.t), '1b: the line: ' + u.join(', ') + JSON.stringify(rep)); if (process.env.SHOTS) console.log(JSON.stringify(rep));
    await p.click('.vr-w'); await p.waitForTimeout(300); check(await inBox() && await p.evaluate(() => { const v = [...document.querySelectorAll('.vr-list .vr-v')], r = document.querySelector('.vr-list').getBoundingClientRect(); return v.length > 0 && v.every((x) => x.querySelector('.kw-hit') && x.dataset.vkey !== 'ezr.10.9') && r.bottom <= document.querySelector('.vn-nav').getBoundingClientRect().top + 1 && document.querySelector('.vn-verse').getBoundingClientRect().top >= document.querySelector('.vn-panel').getBoundingClientRect().top - 1 && [...CSS.highlights.get('vr-here')].map(String).join() === document.querySelector('.vr-w b').textContent && document.querySelector('#note-text').value === ''; }), '1b: a tap does not show the verses, or the box lost its cursor'); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/note-rep.png' });
    await p.click('.vr-w'); u = await unseen(); check(!u.length && await p.evaluate(() => !document.querySelector('.vr-list') && !CSS.highlights.has('vr-here')), '1b: a second tap does not close them, or not in sight after it: ' + u.join(', '));
    // 2: write, next, next, back
    await p.keyboard.type('All the men gathered at Jerusalem and sat trembling.'); await p.waitForTimeout(3500); u = await unseen(); check(!u.length, '2: once written, not in sight: ' + u.join(', ')); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/note-w.png' }); await p.click('.vn-nav [data-vn-go="10"]'); await p.waitForFunction(() => /10:10/.test((document.querySelector('.vn-panel h2') || {}).textContent)); await p.waitForTimeout(500);
    check((await note('ezr.10.9') || {}).text === 'All the men gathered at Jerusalem and sat trembling.', '2: Next did not save');
    check(await inBox() && await p.evaluate(() => document.querySelectorAll('.vn-panel').length === 1 && document.querySelector('#note-text').value === ''), '2: the next verse is not open and empty with the cursor in it');
    await p.click('.vn-nav [data-vn-go="11"]'); await p.waitForFunction(() => /10:11/.test((document.querySelector('.vn-panel h2') || {}).textContent)); await p.waitForTimeout(1500);
    check(!(await note('ezr.10.10')), '2: an empty verse stored a note');
    await p.click('.vn-nav [data-vn-go="10"]'); await p.waitForTimeout(600); await p.click('.vn-nav [data-vn-go="9"]'); await p.waitForTimeout(600);
    check(await head() === 'Ezra 10:9' && await p.evaluate(() => /sat trembling\.$/.test(document.querySelector('#note-text').value)), '2: back at the verse, its words are not there');
    // 3: a range over another note: you stay, with your words
    await p.click('.vn-nav [data-vn-go="10"]'); await p.waitForTimeout(600);
    await p.keyboard.type('Ezra charged them.'); await p.click('.vn-more summary'); await p.fill('#note-range', 'nonsense');
    let said = ''; p.once('dialog', (d) => { said = d.message(); d.accept(); }); await p.click('.vn-nav [data-vn-go="11"]'); await p.waitForTimeout(700);
    check(/range/.test(said) && await head() === 'Ezra 10:10' && await p.evaluate(() => document.querySelector('#note-text').value === 'Ezra charged them.'), '3: a range that cannot be read does not keep you there: ' + said);
    await p.fill('#note-range', '10:10-12'); await p.click('#save-note'); await p.waitForTimeout(900);
    let n = await note('ezr.10.10'); check(n && n.range === '10:10-12' && n.text === 'Ezra charged them.' && await p.evaluate(() => !document.querySelector('.vn-panel')), '3: Done did not save the range and close: ' + JSON.stringify(n));
    await open('ezr.10.10'); check(await p.evaluate(() => /covers Ezra 10:10-12/.test((document.querySelector('.vn-covers') || {}).textContent)), '3: it does not say which verses the note covers');
    // every verse of the chapter: nothing under anything else
    await p.click('.vn-panel .close');
    for (const k of [1, 2, 3, 8, 9, 14, 16, 18, 19]) {
      await open('ezr.10.' + k); u = await unseen();
      const hid = await p.evaluate(() => { const t = document.querySelector('#note-text').getBoundingClientRect(), n = document.querySelector('.vn-nav').getBoundingClientRect(), f = document.querySelector('.wc-float').getBoundingClientRect(); return [t.bottom > n.top ? 'the box' : '', f.height && f.bottom > n.top + 4 && f.top < n.bottom ? 'Check writing' : ''].filter(Boolean); });
      if (hid.length && process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/hid.png' });
      check(!u.length && !hid.length, '3: verse ' + k + ': not in sight: ' + u.join(', ') + '; under the buttons: ' + hid.join(', ')); await p.click('.vn-panel .close'); await p.waitForTimeout(200);
    }
    await open('ezr.10.10');
    // 4: all that was there still is
    check(await p.evaluate(() => ['.insert-verses-btn', '#note-range', '.note-add-image', '#linked-list', '#link-refs', '#add-links', '#note-chapter-summary', '#note-print-chapter', '#note-copy-chapter'].every((s) => document.querySelector('.vn-more ' + s))), '4: something the note could do is gone');
    // closed at once after typing: kept
    await p.click('#note-text'); await p.keyboard.press('Control+End'); await p.keyboard.type(' More.'); await p.click('.vn-panel .close'); await p.waitForTimeout(500); check((await note('ezr.10.10')).text === 'Ezra charged them. More.', '4: closed right after typing, the words are lost');
    // 5: a shared note
    await open('ezr.10.12'); check(await p.evaluate(() => document.querySelector('#note-mode').hidden), '5: a private note speaks of sharing');
    await p.keyboard.type('One note'); await p.click('.vn-more summary'); await p.fill('#link-refs', 'Ezra 10:16'); await p.click('#add-links'); await p.waitForTimeout(500);
    check(await p.evaluate(() => !document.querySelector('#note-mode').hidden), '5: linking does not say the note is shared'); await p.click('.vn-panel .close'); await p.waitForTimeout(400);
    await open('ezr.10.16'); check(await p.evaluate(() => document.querySelector('#note-text').value === 'One note' && !document.querySelector('#note-mode').hidden && !!document.querySelector('#unlink-this')), '5: the shared note is not on its other verse');
    await p.keyboard.press('Control+End'); await p.keyboard.type(' here'); await p.click('.vn-nav [data-vn-go="17"]'); await p.waitForTimeout(700);
    check(await p.evaluate(async () => { const s = await (await import('/storage.js')).findSharedNoteForVerse('ezr.10.12'); return !!s && s.text === 'One note here' && s.verseKeys.length === 2; }), '5: Next lost a shared note’s words or links'); await p.click('.vn-panel .close'); await p.waitForTimeout(300);
    // 6: the ends, and a phone
    await open('ezr.10.1'); check(await p.evaluate(() => document.querySelectorAll('.vn-nav button:disabled').length === 1), '6: verse 1 has a verse before'); await p.click('.vn-panel .close');
    await open('ezr.10.44'); check(await p.evaluate(() => document.querySelectorAll('.vn-nav button:disabled').length === 1), '6: the last verse has a next'); await p.click('.vn-panel .close');
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); });
    await p.setViewportSize({ width: 390, height: 760 }); await open('ezr.10.11'); check(await p.evaluate(() => { const q = document.querySelector('.vn-panel'); return q.scrollWidth <= q.clientWidth + 1; }), '6: runs off the side of a phone');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/note-phone.png' });
    await p.click('.vn-panel .close'); await p.setViewportSize({ width: 1366, height: 768 });
    // 6b (v8.82.2): the text bar over words, the finger on buttons; a real drag selects, opens nothing, and colors no space at its ends
    const curs = await p.evaluate(() => { const box = document.createElement('div'); box.className = 'panel'; box.innerHTML = '<p class="gfx-v">a</p><p class="cs-verse-text">a</p><p class="cm-verses">a</p><div class="gd-verses"><p>a</p></div><p class="rep-text">a</p><p class="vsc-clip">a</p><p class="shape-card-text shape-tappable">a <mark class="shape-hit">b</mark></p><p class="cv-text">a</p><p class="vn-verse">a</p><div class="hd-read"><p class="vn-verse">a</p><div class="hd-item"><p>a</p></div></div><div class="daily-text"><p class="daily-v">a</p></div>'; document.body.appendChild(box); const wrong = [...box.querySelectorAll('p, mark')].filter((e) => getComputedStyle(e).cursor !== 'text').map((e) => e.className || 'p'); box.remove(); const w = document.querySelector('#main .tap-word'); if (!w || getComputedStyle(w).cursor !== 'text') wrong.push('reader'); return wrong; });
    check(!curs.length, '6b: the finger over words: ' + curs.join(', '));
    await open('ezr.10.9'); const at = await p.evaluate(() => { const v = document.querySelector('.vn-panel .vn-verse'), w = document.createTreeWalker(v, 4), t = v.textContent, i = t.indexOf(' gathered'), j = t.indexOf(' ', i + 20), pt = (n) => { w.currentNode = v; let k = n, x; while ((x = w.nextNode())) { if (k < x.data.length) { const r = document.createRange(); r.setStart(x, k); r.setEnd(x, k + 1); const q = r.getBoundingClientRect(); return { x: q.left + 0.5, y: q.top + q.height / 2, l: q.left, r: q.right }; } k -= x.data.length; } }; return { a: pt(i), b: pt(j), want: t.slice(i, j + 1).trim() }; });
    const cards = await p.locator('body > .overlay').count(); await p.mouse.move(at.a.x, at.a.y); await p.mouse.down(); await p.mouse.move(at.b.r - 0.5, at.b.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(500);
    const got = await p.evaluate(() => ({ tray: document.querySelector('.vn-colors').hidden ? '' : document.querySelector('.vn-colors b').textContent, sel: String(getSelection()) }));
    check(at.want && got.tray === at.want && got.sel.trim() === at.want && await p.locator('body > .overlay').count() === cards, '6b: a drag over words: ' + JSON.stringify([at.want, got])); await p.click('.vn-c-x'); await p.click('.vn-panel .close'); await p.waitForTimeout(300);
    // 7: Chapter study's verse notes: the same question, the same notes
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]:not([hidden])').click()); await p.waitForTimeout(1200);
    await p.evaluate(() => { const s = [...document.querySelectorAll('.overlay select')].find((x) => [...x.options].some((o) => o.value === 'notes')); s.value = 'notes'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(1200);
    check(await p.evaluate(() => { const t = document.querySelector('textarea.cs-note[data-key="ezr.10.9"]'); return !!t && /^Tell what happens in this verse: who/.test(t.placeholder) && /sat trembling\.$/.test(t.value); }), '7: Chapter study’s verse note does not ask the same, or lacks the words');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('A verse’s note:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: a verse’s note shows the verse, the question and the box together, and Next saves and goes on');
})().catch((e) => { console.log(e); process.exit(1); });

// v8.83.0: everything the app asks him to look at is one kind of row, in every list: what it is on the left, its answers on the right, the
// same words on the buttons. He had two kinds (the line under a box; the numbered list of ✓ Check writing) and found the first much easier.
// Run: node checks/to-look-at-browser.js   (SHOTS=<folder> keeps pictures)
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
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); } catch (_) {} });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const shot = (n) => (process.env.SHOTS ? p.screenshot({ path: process.env.SHOTS + '/look-' + n + '.png' }) : null);
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await p.waitForFunction(async () => { const st = await import('/storage.js'); const k = await st.getBook('neh'); return !!(k && k.chapters.length > 3); }, null, { timeout: 60000, polling: 500 });
    const TEXT = 'The peopel cried to him: "We have mortgaged our lands" because of the dearth.';
    await p.evaluate(async (TEXT) => {
      const st = await import('/storage.js'), els = [['A', '1-5'], ['B', '6-8'], ['X', '9'], ['B′', '10-13'], ['A′', '14-19']];
      await st.saveLiteraryStructure('neh.5', els.map((e) => e.join(' ')).join('\n'), { type: 'chiasm', center: 'X', v: 1, elements: els.map(([label, range], i) => ({ label, range, note: '', answers: [i ? '' : TEXT, '', '', '', ''] })), groups: [['A', 'A′'], ['B', 'B′']].map((labels) => ({ labels, answers: ['', '', '', '', ''] })) });
      await st.saveLastPosition({ bookId: 'neh', chapter: 5 }); await st.saveGeneralNote({ title: 'Nehemiah 5', category: 'Chapter overviews', text: 'A note.\n\n' + TEXT });
    }, TEXT);
    await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && document.querySelector('.verse'), null, { timeout: 60000 }); await p.waitForTimeout(800);
    await p.evaluate(() => { document.body.classList.add('narr-on'); document.documentElement.style.setProperty('--narr-h', '64px'); });
    // the rows of a list: the message, its buttons, and whether they stand at the right (beside it where there is room) and are big enough to tap
    const rows = (sel, wide) => p.evaluate(([sel, wide]) => [...document.querySelectorAll(sel + ' .rc-issue')].filter((x) => x.getClientRects().length).map((x) => {
      const m = x.querySelector('p').getBoundingClientRect(), f = x.querySelector('.rc-fixes').getBoundingClientRect(), r = x.getBoundingClientRect(), b = [...x.querySelectorAll('.rc-fixes button')];
      return { say: x.querySelector('p').textContent.replace(/\s*….*…$/, ''), b: b.map((y) => y.textContent.replace(/^✓ /, '')), ok: r.right - f.right < 14 && (!wide || f.left >= m.right - 1) && b.every((y) => y.getBoundingClientRect().height >= 36) && x.scrollWidth <= x.clientWidth + 1 };
    }), [sel, wide]);
    const say = (l) => l.map((x) => x.say).sort().join(' | '), fine = (l, n) => l.length === n && l.every((x) => x.ok && x.b.includes('It is right') && !x.b.some((y) => /Skip|Always/.test(y)));
    // 1: a verse's note: the line under the box, and the list the button opens
    await p.evaluate(() => document.querySelector('.verse-actions [data-act="note"][data-key="neh.5.3"]').click()); await p.waitForSelector('.vn-panel #note-text'); await p.click('#note-text'); await p.keyboard.type(TEXT + ' '); await p.waitForTimeout(3500);
    const under = await rows('.vn-panel .rc-strip', true); await shot('under');
    check(fine(under, 2) && under.some((x) => x.b[0] === 'Add Nehemiah 5:3'), '1: under the box: ' + JSON.stringify(under));
    await p.click('.wc-float'); await p.waitForTimeout(500); const list = await rows('.wc-pop', true); await shot('list');
    check(fine(list, 2) && say(list) === say(under) && !(await p.evaluate(() => document.querySelector('.wc-pop ol'))), '1: the list is not like the line under the box: ' + JSON.stringify(list));
    // "It is right" in the list settles it under the box too, and a fix goes in
    await p.locator('.wc-pop .rc-issue', { hasText: 'peopel' }).locator('.rc-right').click(); await p.waitForTimeout(1200);
    check((await rows('.wc-pop', true)).length === 1 && (await rows('.vn-panel .rc-strip', true)).length === 1, '1: “It is right” in the list: still asked');
    await p.locator('.wc-pop .rc-fix').click(); await p.waitForTimeout(900); check(/our lands" \(Nehemiah 5:3\)/.test(await p.inputValue('#note-text')) && !(await rows('.wc-pop', true)).length, '1: the fix is not put in: ' + await p.inputValue('#note-text'));
    await p.evaluate(() => localStorage.removeItem('kjv-check-ok')); await p.click('.vn-panel .close'); await p.waitForTimeout(400);
    // 2: the narrow middle column of Sections
    await p.evaluate(() => document.querySelector('#sb-steps [data-step="sections"]').click()); await p.waitForSelector('.ss-text'); await p.waitForTimeout(600); await p.fill('.ss-text', TEXT.replace('We have mortgaged our lands', 'found nothing to answer') + ' '); await p.click('.ss-text'); await p.waitForTimeout(3000); await p.click('.wc-float'); await p.waitForTimeout(500);
    const mid = await rows('.wc-pop', false); await shot('section'); check(fine(mid, 2), '2: in Sections: ' + JSON.stringify(mid)); check(await p.evaluate(() => [...document.querySelectorAll('.wc-pop .rc-fixes')].every((f) => new Set([...f.children].map((b) => Math.round(b.getBoundingClientRect().top))).size === 1)), '2: in Sections the two buttons are not on one row'); await p.locator('.wc-pop [data-gc="close"]').click(); await p.evaluate(() => document.querySelector('.ss-text').closest('.panel').querySelector('.close').click()); await p.waitForTimeout(600);
    // 3: a General note, with Show to find the place in it
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="general-notes"]').click()); await p.waitForSelector('#gn-list .gn-row'); await p.locator('#gn-list .gn-row').first().click(); await p.waitForSelector('#gn-edit'); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('#gn-edit').click()); await p.waitForTimeout(600); await p.evaluate(() => document.querySelector('#gn-check-btn').click()); await p.waitForTimeout(900);
    const gn = await rows('.gn-check', false); await shot('general'); check(fine(gn, 2) && gn.every((x) => x.b[x.b.length - 1] === 'Show'), '3: a General note: ' + JSON.stringify(gn));
    await p.locator('.gn-check .rc-issue', { hasText: 'peopel' }).locator('.rc-show-it').click(); await p.waitForTimeout(300); check(await p.evaluate(() => { const t = document.querySelector('#gn-text'); return t.value.slice(t.selectionStart, t.selectionEnd); }) === 'peopel', '3: Show does not select the word');
    await p.locator('.gn-check .rc-issue', { hasText: 'peopel' }).locator('.rc-fix').click(); await p.waitForTimeout(500); check(/The people cried/.test(await p.inputValue('#gn-text')), '3: the fix is not put in');
    // 4: the Check step: the same row, the verse beside what he wrote under it; a spelling can be right there too
    await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && document.querySelector('#sb-steps [data-step="check"]'), null, { timeout: 30000 }); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#sb-steps [data-step="check"]').click()); await p.waitForFunction(() => { const o = document.querySelector('.rc-overlay'); return o && !o.querySelector('.rc-busy') && o.querySelector('.rc-issue'); }, null, { timeout: 20000 }); await p.evaluate(() => { const t = document.querySelector('.rc-tips'); if (t) t.open = true; }); await p.waitForTimeout(400);
    const step = await rows('.rc-overlay', true); await shot('check'); check(fine(step, 5) && say(under).split(' | ').every((t) => step.some((x) => x.say === t)), '4: the Check step: ' + JSON.stringify(step));
    await p.locator('.rc-overlay .rc-issue', { hasText: 'peopel' }).locator('.rc-right').first().click(); await p.waitForTimeout(1500); check(!/peopel. →|“peopel”/.test(await p.evaluate(() => [...document.querySelectorAll('.rc-overlay .rc-issue')].map((x) => x.textContent).join())), '4: “It is right” does not settle a spelling');
    // 5: a phone: nothing runs off the side
    await p.evaluate(() => { const o = document.querySelector('.rc-overlay .close'); if (o) o.click(); document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); }); await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && document.querySelector('.verse')); await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('.verse-actions [data-act="note"][data-key="neh.5.4"]').click()); await p.waitForSelector('.vn-panel #note-text'); await p.click('#note-text'); await p.keyboard.type('Ther was "We have borrowed money" it said. '); await p.waitForTimeout(3500); await p.evaluate(() => document.querySelector('.wc-float').click()); await p.waitForTimeout(500);
    const ph = await rows('.wc-pop', false); await shot('phone'); check(ph.length > 0 && ph.every((x) => x.ok), '5: on a phone: ' + JSON.stringify(ph));
    // 5 (v8.85.1): "v6 and v7" is counted on the button and is in its list, and the buttons are never on the row with Done, while writing and when opened again
    const SHORT = 'Nehemiah says "I pray you, let us leave off this usury" (Nehemiah 5:10) and then the words "Restore, I pray you, to them" (Nehemiah 5:11) and "We will restore them" (Nehemiah 5:12) and all of this leads right into v6 and v7.';
    await p.setViewportSize({ width: 1366, height: 599 }); await p.goto(U); await p.waitForFunction(() => !document.getElementById('boot') && document.querySelector('.verse'), null, { timeout: 30000 }); await p.waitForTimeout(800);
    await p.evaluate(() => { document.body.classList.add('narr-on'); document.documentElement.style.setProperty('--narr-h', '64px'); });
    const note5 = async () => { await p.evaluate(() => document.querySelector('.verse-actions [data-act="note"][data-key="neh.5.8"]').click()); await p.waitForSelector('.vn-panel #note-text'); await p.click('#note-text'); };
    const pills = async (w) => { const o = await p.evaluate(() => { const n = document.querySelector('.vn-nav').getBoundingClientRect(), t = document.querySelector('#note-text').getBoundingClientRect(), f = [...document.querySelectorAll('.wc-float, .fv-float, .ask-float')].filter((x) => x.getClientRects().length).map((x) => x.getBoundingClientRect()); return { say: document.querySelector('.wc-float').textContent, n: f.length, off: f.every((r) => r.bottom <= n.top + 1), clear: f.every((r) => r.top >= t.bottom - 1 || r.bottom <= t.top + 1) }; }); check(o.say === '⚠ 2 to look at' && o.n === 3 && o.off && o.clear, '5: ' + w + ': ' + JSON.stringify(o)); };
    await note5(); await p.keyboard.type(SHORT); await p.waitForTimeout(4500); await pills('while writing'); await shot('v6');
    await p.evaluate(() => document.querySelector('#save-note').click()); await p.waitForTimeout(900); await note5(); await p.waitForTimeout(2500); await pills('opened again');
    await p.click('.wc-float'); await p.waitForTimeout(900); const v6 = await rows('.wc-pop', true); check(fine(v6, 2) && v6[0].b[0] === 'Write Nehemiah 5:6' && v6[1].b[0] === 'Write Nehemiah 5:7', '5: the list: ' + JSON.stringify(v6));
    for (let i = 0; i < 2; i++) { await p.locator('.wc-pop .rc-fix').first().click(); await p.waitForTimeout(1200); }
    check(/into Nehemiah 5:6 and Nehemiah 5:7\.$/.test(await p.inputValue('#note-text')) && !(await rows('.wc-pop', true)).length, '5: one tap each does not write them out: ' + await p.inputValue('#note-text'));
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Things to look at:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: everything to look at is the same row in every list, its answers at the right, and “It is right” settles it everywhere');
})().catch((e) => { console.log(e); process.exit(1); });

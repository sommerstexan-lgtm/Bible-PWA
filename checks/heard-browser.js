// Check: “Is it so?” (v8.73.0, heard-view.js): what he heard on the left, what is written on the right, with the verses around it and what he wrote.
//  It opens over any screen from the clock row and closes with everything as it was: chapter, place, clock, Back, and the box he was writing in.
//
// Needs Playwright with Chromium. Run:  node checks/heard-browser.js   (exit code 1 when wrong)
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
      F.structure.elements.forEach((e) => { e.answers = ['Main point of ' + e.label + '.', '', '', '', '']; }); F.structure.groups.forEach((g) => { if (g.labels.length > 1) g.answers = ['', '', '', 'From ' + g.labels.join(' to ') + '.']; });
      F.structure.teaching = { text: 'God’s work goes on.\n\nWhat scripture says: The work ceased (Ezra 4:24).', checks: {} };
      await st.saveLiteraryStructure('ezr.4', F.outlineText, F.structure); await st.setNote('ezr.4.2', 'They asked to build with them.'); await st.setHighlights('ezr.4.2', [{ start: 0, end: 140, color: '#ffffff', textColor: '#000000' }]); await st.setHighlights('ezr.4.1', [{ start: 0, end: 60, color: '#ffffff', textColor: '#000000' }]);
      await st.saveGeneralNote({ title: 'Isaiah 53 — He bore our sins', text: 'My note on the suffering servant.', category: '' });
    }, F);
    const start = async () => { for (let i = 0; i < 4; i++) { await p.evaluate(async () => (await import('/storage.js')).saveLastPosition({ bookId: 'ezr', chapter: 10 })).catch(() => {}); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(500); if (await p.evaluate(() => document.querySelector('.chapter-bar-title').textContent.includes('Ezra 10'))) return; } };
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/hd-' + n + '.png' }); };
    const open = async () => { await p.evaluate(() => document.querySelector('.tb-so').click()); await p.waitForSelector('.hd-panel'); await p.waitForTimeout(200); };
    const ask = async (t) => { await p.fill('.hd-in', t); await p.keyboard.press('Enter'); await p.waitForFunction(() => !/Looking through/.test(document.querySelector('.hd-out').textContent) && !!document.querySelector('.hd-out .hd-say') && document.querySelector('.hd-read').children.length > 0, null, { timeout: 30000 }); await p.waitForTimeout(350); return look(); };
    const look = () => p.evaluate(() => { const q = (s) => [...document.querySelectorAll('.hd-panel ' + s)], t = (s) => (q(s)[0] || {}).textContent || ''; return { say: t('.hd-say'), more: q('.hd-m, .hd-ref').map((x) => x.textContent).join(' | '), not: q('.hd-heard .hd-not').map((x) => x.textContent), ref: t('.hd-top h3'), it: q('.hd-it .vn-verse').map((x) => x.dataset.vkey), out: q('.hd-it .hd-out-w').map((x) => x.textContent), near: q('.hd-near').map((x) => x.dataset.vkey), wrote: q('.hd-item').map((x) => x.textContent), picks: q('.hd-out .hd-pick').map((x) => x.dataset.k), parts: q('.hd-part').map((x) => x.textContent) }; });
    const place = () => p.evaluate(() => [document.getElementById('header-title').textContent.trim(), Math.round(document.getElementById('main').scrollTop), (document.getElementById('sb-back-top') || {}).textContent, document.querySelectorAll('body > .overlay').length].join(' · '));
    await start(); await p.evaluate(() => { document.getElementById('main').scrollTop = 500; }); await p.waitForTimeout(500); const home = await place();
    // 1: from the clock row; the owner's own example of what sounds off: every word right, and the point of it left out
    await p.setViewportSize({ width: 1366, height: 599 }); await p.evaluate(() => { document.body.classList.add('narr-on'); document.documentElement.style.setProperty('--narr-h', '64px'); });
    await open(); await until(() => /searched the scriptures daily/.test(document.querySelector('.hd-read').textContent)); await shot('empty'); check(/searched the scriptures daily/.test(await p.evaluate(() => document.querySelector('.hd-read').textContent)) && await p.evaluate(() => document.activeElement.id === 'hd-in'), '1: opened, Acts 17:11 is not there or the cursor is not in the box');
    let r = await ask('Money is the root of all evil'); await shot('cut');
    check(/left out/.test(r.say) && /the love of/.test(r.more) && r.ref === '1 Timothy 6:10' && r.near.includes('1ti.6.9') && r.near.includes('1ti.6.11') && /the love of/.test(r.out.join()), '1: “Money is the root of all evil”: ' + JSON.stringify(r));
    const fit = await p.evaluate(() => { const b = (q) => document.querySelector('.hd-panel ' + q).getBoundingClientRect(), end = innerHeight - 64, w = []; for (const q of ['.hd-in', '.hd-go', '.hd-say', '.hd-m', '.hd-top', '.hd-it', '.close']) { const x = b(q); if (x.top < 40 || x.bottom > end + 1) w.push(q); } const v = b('.hd-it'), z = b('.hd-read'); if (v.bottom > z.bottom + 1 || v.top < z.top - 1) w.push('the verse in its column'); const l = getComputedStyle(document.querySelector('.hd-panel .ss-left')).backgroundColor, m = getComputedStyle(document.querySelector('.hd-panel .ss-right')).backgroundColor; if (l === m) w.push('two shades'); return w; });
    check(!fit.length, '1: on his screen with the narrator bar, not in sight: ' + fit);
    check(await p.evaluate(() => !!document.querySelector('.hd-j-else') && !document.querySelector('.hd-j-wrote')), '1: what stands below is not named above, or something he never wrote is');
    // 2: word for word; newer words; different; the verse named is another; two places put together; many places
    r = await ask('Be still, and know that I am God'); check(/^Word for word/.test(r.say) && /says more/.test(r.more) && r.it[0] === 'psa.46.10' && !r.out.length, '2: word for word: ' + JSON.stringify(r));
    r = await ask('I can do all things through Christ who strengthens me'); check(/newer words/.test(r.say) && r.it[0] === 'php.4.13', '2: newer words: ' + JSON.stringify(r));
    r = await ask('John 8:32 says the truth shall set you free'); await shot('close'); check(/^Close/.test(r.say) && r.not.join() === 'set' && r.out.join() === 'make' && r.it[0] === 'jhn.8.32' && !/You named/.test(r.more), '2: close: ' + JSON.stringify(r));
    r = await ask('Luke 2:1 says Jesus wept'); check(/You named Luke 2:1\. These words are in John 11:35/.test(r.more) && r.it[0] === 'jhn.11.35', '2: another verse was named: ' + JSON.stringify(r));
    r = await ask('For all have sinned and come short of the glory of God, for the wages of sin is death'); await shot('parts'); check(await p.evaluate(() => { const b = document.querySelectorAll('.hd-part')[1].getBoundingClientRect(); return b.bottom < innerHeight - 64; }), '2: the second place is out of sight'); check(/2 places/.test(r.say) && r.parts.length === 2 && r.it[0] === 'rom.3.23', '2: two places: ' + JSON.stringify(r)); await p.locator('.hd-part').nth(1).click(); await p.waitForTimeout(400); r = await look(); check(r.it[0] === 'rom.6.23' && /says more/.test(r.more), '2: the second place: ' + JSON.stringify(r));
    r = await ask('judge not'); check(r.it[0] === 'mat.7.1' && r.picks.includes('luk.6.37'), '2: in many places: ' + JSON.stringify(r)); await p.click('.hd-out .hd-pick[data-k="luk.6.37"]'); await p.waitForTimeout(400); r = await look(); check(r.it[0] === 'luk.6.37', '2: another of the places is not opened: ' + JSON.stringify(r));
    // 3: not in the KJV: said, never "wrong"; a known saying; another translation of a verse he names; a verse that is not there
    r = await ask('God helps those who help themselves'); await shot('saying'); check(/not in the KJV/.test(r.say) && !r.it.length && /proverb/.test(r.more), '3: a saying: ' + JSON.stringify(r));
    r = await ask('The lion will lie down with the lamb'); check(/not in the KJV/.test(r.say) && r.it[0] === 'isa.11.6' && /wolf/.test(r.more), '3: the lion and the lamb: ' + JSON.stringify(r));
    r = await ask('Jeremiah 29:11 says he will give you hope and a bright tomorrow'); check(/Not in these words/.test(r.say) && r.it[0] === 'jer.29.11', '3: a verse named, in other words: ' + JSON.stringify(r));
    r = await ask('John 3:99'); check(/is not in the KJV/.test(r.say) && !r.it.length, '3: a verse that is not there: ' + JSON.stringify(r));
    const all = []; for (const t of ['money is the root of all evil', 'God helps those who help themselves', 'prayer for strangers', 'Ezra 4']) { await ask(t); all.push(await p.evaluate(() => document.querySelector('.hd-panel').innerText)); } check(!/\b(?:wrong|false|misquot|untrue|a lie)\b/i.test(all.join(' ')), '3: it judges what was said');
    // 4: a subject: a few verses to choose from
    r = await ask('kindness to strangers'); await shot('subject'); check(r.picks.length > 1 && r.picks.length <= 6 && r.it.length === 1 && /nearest in words or subject/.test(r.more), '4: a subject: ' + JSON.stringify(r)); await p.locator('.hd-out .hd-pick').nth(1).click(); await p.waitForTimeout(400); check((await look()).it[0] === r.picks[1], '4: a verse chosen is not shown');
    // 5: what he wrote: the note, its section, the pair, the lesson; a chapter; a book; a chapter with a General note only
    r = await ask('Let us build with you: for we seek your God'); await shot('wrote'); check(await p.evaluate(() => { const v = document.querySelector('.hd-it').getBoundingClientRect(), z = document.querySelector('.hd-read').getBoundingClientRect(); return v.height > z.height || (v.top >= z.top - 1 && v.bottom <= z.bottom + 1); }), '5: a long verse is not whole in sight'); check(r.it[0] === 'ezr.4.2' && /They asked to build/.test(r.wrote[0]) && r.wrote.some((x) => /^Section A.*Main point of A\./.test(x)) && r.wrote.some((x) => /beside/.test(x)) && r.wrote.some((x) => /^Teaching point/.test(x)), '5: what he wrote is not beside it: ' + JSON.stringify(r)); check(await p.evaluate(() => !document.querySelector('.hd-it .hl-saved') && !!document.querySelector('.hd-near .hl-saved')), '5: his highlights hide the comparison, or are gone from the verses around it'); await p.click('.hd-j-wrote'); await p.waitForTimeout(200); check(await p.evaluate(() => { const a = document.querySelector('.hd-item').getBoundingClientRect(), b = document.querySelector('.hd-read').getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom + 1; }), '5: What you wrote does not bring it in sight'); await shot('wrote2');
    r = await ask('Ezra 4'); await shot('chapter'); check(r.ref === 'Ezra 4' && /^Teaching point/.test(r.wrote[0]) && r.wrote.length > 5, '5: a chapter: ' + JSON.stringify(r)); r = await ask('Ezra'); check(await p.evaluate(() => /Ezra 4/.test(document.querySelector('.hd-read').textContent) && /God’s work goes on/.test(document.querySelector('.hd-read').textContent)), '5: a book: ' + JSON.stringify(r));
    r = await ask('with his stripes we are healed'); check(r.wrote.some((x) => /General note.*suffering servant/.test(x)), '5: a finished General note is not shown: ' + JSON.stringify(r));
    // 6: where else: folded, then its verses, one opened, and back
    check(await p.evaluate(() => !document.querySelector('.hd-more').open), '6: not folded'); await p.click('.hd-more > summary'); await until(() => !!document.querySelector('.hd-else .hd-pick')); await p.click('.hd-else .hd-pick'); await p.waitForTimeout(500); check((await look()).it[0] !== 'isa.53.5', '6: a verse from there is not opened'); await p.click('.hd-back'); await p.waitForTimeout(500); check((await look()).it[0] === 'isa.53.5', '6: no way back to the verse');
    // 6b: what is opened over it comes over it: a word's card, Daily
    const front = (q) => p.evaluate((q) => { const e = [...document.querySelectorAll('body > .overlay')].pop(), h = e && (q ? e.querySelector(q) : e.querySelector('h2')); if (!h) return 'not there'; const r = h.getBoundingClientRect(), t = document.elementFromPoint(r.left + 8, r.top + 8); return e.contains(t) && !e.matches('.hd-overlay') ? '' : 'behind'; }, q);
    const wd = await p.evaluate(() => { const v = document.querySelector('.hd-it .vn-verse'), w = document.createTreeWalker(v, 4); let n; while ((n = w.nextNode())) { const i = n.data.indexOf('transgressions'); if (i >= 0) { const g = document.createRange(); g.setStart(n, i + 2); g.setEnd(n, i + 6); const r = g.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; } } }); await p.mouse.click(wd[0], wd[1]); await p.waitForTimeout(1500); await shot('word'); let fr = await front(); check(!fr, '6b: a word tapped: its card is ' + fr); check(await p.evaluate(() => { const o = [...document.querySelectorAll('body > .overlay')].pop(), b = o.querySelector('.gl-heb-use'); return !b || !b.getClientRects().length; }), '6b: the card offers to put the word in a box he is not writing in'); await p.evaluate(() => { const o = [...document.querySelectorAll('body > .overlay')].pop(); if (!o.matches('.hd-overlay')) o.querySelector('.close').click(); }); await p.waitForTimeout(300); check(!!(await p.$('.hd-it')), '6b: closing the card closed this too');
    await p.evaluate(() => document.querySelector('.tb-daily:not(.tb-so)').click()); await p.waitForTimeout(500); fr = await front(); check(!fr, '6b: Daily opens ' + fr); await p.evaluate(() => document.querySelector('.daily-overlay .close').click()); await p.waitForTimeout(300);
    // 7: closed: all as it was; opened again: what he asked is still there
    await p.click('.hd-panel .close'); await p.waitForTimeout(300); check(await place() === home, '7: closed, something moved: ' + home + ' → ' + await place()); await open(); await p.waitForFunction(() => /stripes/.test(document.querySelector('.hd-in').value) && !!document.querySelector('.hd-it')); await p.keyboard.press('Escape'); await p.waitForTimeout(200); check(!(await p.$('.hd-panel')), '7: Esc does not close it');
    // 8: over a note he is writing: his words, box and cursor are as he left them
    await p.evaluate(() => document.querySelector('#sb-steps [data-step="verses"]').click()); await p.waitForSelector('#note-text'); await p.waitForTimeout(500); await p.click('#note-text'); await p.keyboard.type('Half a thought'); await open(); await ask('fear not'); check(await p.evaluate(() => { const c = document.querySelector('.hd-panel').getBoundingClientRect(); return !!document.elementFromPoint(c.left + 60, c.top + 30).closest('.hd-overlay'); }), '8: it opens behind the note'); await p.click('.hd-panel .close'); await p.waitForTimeout(300); await p.keyboard.type(' more'); check(await p.evaluate(() => document.querySelector('#note-text').value === 'Half a thought more'), '8: the note lost its words or its cursor'); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelectorAll('body > .overlay').forEach((o) => { const c = o.querySelector('.close'); if (c) c.click(); })); await p.waitForTimeout(500);
    // 9: to change what he wrote, and back; to the chapter, and back
    await open(); await ask('Let us build with you'); await p.click('.hd-study'); check(await p.waitForSelector('.cv-panel .cv-edit', { timeout: 15000 }).then(() => true, () => false) && await p.evaluate(() => /They asked to build/.test(document.querySelector('.cv-panel').textContent)), '9: what he wrote cannot be changed from here'); await p.click('.hd-return .back-pill-go'); await p.waitForSelector('.hd-it'); check((await look()).it[0] === 'ezr.4.2', '9: back does not lead to what he asked');
    await p.click('.hd-open'); await until(() => /Ezra 4/.test(document.getElementById('header-title').textContent)); check(await p.evaluate(() => /Ezra 4/.test(document.getElementById('header-title').textContent) && !document.querySelector('.hd-panel') && !!document.querySelector('.hd-return')), '9: the chapter does not open'); await p.click('.hd-return .back-pill-x');
    // 10: a phone-size window, and high contrast
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); }); await p.setViewportSize({ width: 390, height: 760 }); await open(); await ask('money is the root of all evil'); await shot('narrow'); check(await p.evaluate(() => { const q = document.querySelector('.hd-panel'); return q.scrollWidth <= q.clientWidth + 1; }), '10: runs off the side of a small window');
    // 11: the clock row with everything in it (Steps, study paused, a timer and an alarm with its note): nothing covers anything
    await p.setViewportSize({ width: 1366, height: 599 }); await p.evaluate(() => { document.querySelectorAll('.hd-panel .close').forEach((b) => b.click()); document.querySelector('#sb-steps [data-step="verses"]').click(); }); await p.waitForTimeout(700); await p.evaluate(() => { document.querySelectorAll('body > .overlay').forEach((o) => { const c = o.querySelector('.close'); if (c) c.click(); }); document.querySelector('[data-tb="study-go"]').click(); }); await p.waitForTimeout(500);
    for (const [k, f] of [['timer', () => { document.getElementById('tb-timer-min').value = 45; document.querySelector('[data-tb="timer-set"]').click(); }], ['alarm', () => { document.getElementById('tb-alarm-note').value = 'Take the bread out'; document.querySelector('[data-tb="alarm-set"]').click(); }]]) { await p.evaluate((k) => document.querySelector('[data-tb-open="' + k + '"]').click(), k); await p.waitForTimeout(200); await p.evaluate(f); await p.waitForTimeout(300); }
    await shot('row'); const row = await p.evaluate(() => { const b = [...document.querySelectorAll('#time-bar button')].filter((x) => x.getClientRects().length).map((x) => [x.textContent.trim() || x.title, x.getBoundingClientRect()]).sort((a, c) => a[1].left - c[1].left), w = []; b.forEach((x, i) => { if (i && x[1].left < b[i - 1][1].right - 1) w.push(b[i - 1][0] + ' / ' + x[0]); if (x[1].right > innerWidth + 1) w.push(x[0] + ' off the side'); }); if (!b.some((x) => x[0] === 'Is it so?')) w.push('not there'); return w; }); check(!row.length, '11: in the clock row: ' + row);
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Is it so?'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: “Is it so?” puts what he heard beside what is written, says what differs, shows what he wrote, and leaves every screen as it was');
})().catch((e) => { console.log(e); process.exit(1); });

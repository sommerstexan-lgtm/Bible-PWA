// Check: repeated names and phrases beside a section's writing box (v8.77.0, found-repeats-view.js), on the owner's Chromebook, a phone, and with no internet.
//  "I have to find repeated names and phrases from memory or by leaving the screen." Nehemiah 3; Nehemiah 1 for half verses; a chapter with no outline.
//
// Needs Playwright with Chromium. Run:  node checks/found-repeats-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'allow' });
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); localStorage.setItem('kjv-cs-face', 'full'); } catch (_) {} }); // its own check: keyverse-browser.js
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); if (process.env.LOG) p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('neh'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const S = (els, pairs) => ({ type: 'chiasm', center: 'X', v: 1, elements: els.map(([label, range, note]) => ({ label, range, note: note || '', answers: ['', '', '', '', ''] })), groups: pairs.map((labels) => ({ labels, answers: ['', '', '', '', ''] })) });
    const n3 = S([['A', '1-2'], ['B', '3-12'], ['X', '13-15'], ['B′', '16-31'], ['A′', '32']], [['A', 'A′'], ['B', 'B′']]);
    const n1 = S([['A', '1-4', '"wept, and mourned certain days"'], ['B', '5-6a', '"Let thine ear now be attentive"; "for the children of Israel thy servants"'], ['C', '6b-7', '"confess the sins of the children of Israel"'], ['X', '8-9', '"Remember, I beseech thee"'], ['C′', '10', '"redeemed by thy great power"'], ['B′', '11a', '"let now thine ear be attentive"; "grant him mercy in the sight of this man"'], ['A′', '11b', '"For I was the king\'s cupbearer"']], [['A', 'A′'], ['B', 'B′'], ['C', 'C′']]);
    await p.evaluate(async ([n3, n1]) => {
      const st = await import('/storage.js'); await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 }));
      const line = (s) => s.elements.map((e) => e.label + ' ' + e.range + ' ' + e.note).join('\n') + '\n\n' + s.groups.map((g) => 'Pair ' + g.labels.join('/') + ': both.').join('\n');
      await st.saveLiteraryStructure('neh.3', line(n3), n3); await st.saveLiteraryStructure('neh.1', line(n1), n1); await st.setNote('neh.3.4', 'My note on verse 4.');
    }, [n3, n1]);
    const start = async (c) => { for (let i = 0; i < 4; i++) { await p.evaluate(async (c) => (await import('/storage.js')).saveLastPosition({ bookId: 'neh', chapter: c }), c).catch(() => {}); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(600); if (await p.evaluate((c) => document.querySelector('.chapter-bar-title').textContent.includes('Nehemiah ' + c), c)) return; } };
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/fr-' + n + '.png' }); };
    const open = async (stop) => { await p.evaluate(() => (document.querySelector('#sb-steps [data-step="sections"]') || document.querySelector('.sb-tool[data-sb="step-sections"]')).click()); await p.waitForSelector('.ss-text', { timeout: 20000 }); await go(stop); };
    const go = async (stop) => { await p.evaluate((s) => { const f = document.querySelector('.fr'); if (f) f.dataset.old = '1'; document.querySelector('.ss-stops [data-stop="' + s + '"]').click(); }, stop); await p.waitForFunction((s) => document.querySelector('.ss-stops [data-stop="' + s + '"][aria-current]') && document.querySelector('.fr:not([data-old]) .fr-fold'), stop, { timeout: 15000 }); await p.waitForTimeout(250); };
    const lines = (id) => p.evaluate((id) => [...document.querySelectorAll('.fr [data-lines="' + id + '"] .fr-line')].map((b) => b.textContent.replace(/\u00a0/g, ' ')), id);
    const more = async () => { for (const b of await p.$$('.fr .fr-more')) await b.evaluate((x) => x.click()); await p.waitForTimeout(100); };
    const fold = async (id) => { await p.evaluate((id) => document.querySelector('.fr [data-fold="' + id + '"]').click(), id); await p.waitForTimeout(200); };
    const saved = () => p.evaluate(async () => { const st = await import('/storage.js'); return JSON.stringify([(await st.getLiteraryStructureUser('neh.3')).structure, (await st.getLiteraryStructureUser('neh.1')).structure, await st.getNotesForChapter('neh', 3)]); });
    const has = (what, list, want) => want.forEach((w) => check(list.includes(w), what + ': not there: ' + w + ' (' + list.join(' | ') + ')'));
    await p.setViewportSize({ width: 1366, height: 599 }); await start(3); await open('e1'); const before = await saved(); await shot('b');
    // 1: B: there by itself, eight at first, names first; the rest behind Show more
    check(await p.evaluate(() => document.querySelector('.fr h4').textContent).then((t) => /^Found in both B and B′: \d+$/.test(t)), '1: the title'); let l = await lines('both0'); check(l.length === 8 && /^Meremoth the son of Urijah · B v4 · B′ v21$/.test(l[0]), '1: at first: ' + l.join(' | '));
    check(await p.evaluate(() => /^Show more \(\d+\)$/.test(document.querySelector('.fr .fr-more').textContent) && [...document.querySelectorAll('.fr-both h4')].map((h) => h.textContent).join() === 'Words in both B and B′' && [...document.querySelectorAll('.fr .fr-fold')].every((b) => b.getAttribute('aria-expanded') === 'false')), '1: Show more, and the other two closed'); await more();
    has('1 both', await lines('both0'), ['Meshullam the son of Berechiah · B v4 · B′ v30', 'the Tekoites · B v5 · B′ v27', 'the ruler of the half part of · B v9, v12 · B′ v16, v17, v18', 'over against his house · B v10 · B′ v28, v29', 'the other piece / another piece · B v11 · B′ v19, v20, v21, v24, v27, v30', "goldsmiths / goldsmith's · B v8 · B′ v31", 'Zadok · B v4 · B′ v29Same name, different father. Check.', 'Hashub · B v11 · B′ v23Same name, father not given in both. Check.']);
    // 2: the box: still with the cursor while a line is opened and closed; the verses with the words marked, right there; back at the same place
    await p.click('.ss-text'); await p.keyboard.type('The same men come back'); await p.keyboard.press('Home'); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
    const spot = () => p.evaluate(() => { const t = document.querySelector('.ss-text'); return [document.activeElement === t, t.selectionStart, t.value, document.querySelector('.ss-right').scrollTop, document.querySelector('.fr-scroll').scrollTop].join('|'); });
    await p.evaluate(() => { document.querySelector('.fr-scroll').scrollTop = 40; }); const s0 = await spot(); await p.click('.fr [data-lines="both0"] .fr-line >> nth=2'); await p.waitForTimeout(300); await shot('open');
    const o = await p.evaluate(() => { const d = document.querySelector('.fr-open'); return { v: [...d.querySelectorAll('.fr-v')].map((x) => x.querySelector('.fr-at').textContent + x.querySelector('sup').textContent + ':' + [...x.querySelectorAll('.kw-hit')].map((y) => y.textContent).join()).join(' '), y: d.previousElementSibling.textContent }; });
    check(o.v === 'B5:Tekoites B′27:Tekoites', '2: opened “' + o.y + '”: ' + o.v); check((await spot()).startsWith('true|3|The same men come back|'), '2: opening a line took the cursor or the words: ' + await spot());
    await p.click('.fr [data-lines="both0"] .fr-line[aria-expanded="true"]'); await p.waitForTimeout(200); check(await spot() === s0 && !(await p.$('.fr-open')), '2: closed, not where he was: ' + await spot() + ' for ' + s0);
    // three columns on his screen (v8.78.0): with the tip that left the list two lines, with the narrator, with both: many lines in sight, and the box, its tip and its buttons too
    for (const [h, narr, tip] of [[599, 0, 0], [599, 1, 0], [599, 0, 1], [599, 1, 1], [768, 0, 1], [768, 1, 1]]) {
      await p.setViewportSize({ width: 1366, height: h }); await p.evaluate((on) => { document.body.classList.toggle('narr-on', !!on); if (on) document.documentElement.style.setProperty('--narr-h', '64px'); else document.documentElement.style.removeProperty('--narr-h'); window.dispatchEvent(new Event('resize')); document.querySelector('.fr-scroll').scrollTop = 0; }, narr);
      await p.click('.ss-text'); await p.keyboard.press('Control+A'); await p.keyboard.type(tip ? 'The goldsmiths and merchants were making repairs towards the sheep gate.' : 'The same men come back'); if (tip) await p.waitForFunction(() => /No scripture quoted/.test((document.querySelector('.ss-right .rc-strip') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => bad.push('2: no tip came, it was not tried')); else await p.waitForTimeout(1800); await p.waitForTimeout(500);
      const n = h + (narr ? ' narrator' : '') + (tip ? ' tip' : ''); await shot('3-' + n.replace(/ /g, '-'));
      const v = await p.evaluate(() => { const q = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; }, l = q('.ss-left'), c = q('.ss-right'), f = q('.fr'), s = q('.fr-scroll'), k = q('.fr-row'), n = q('.ss-nav'), t = q('.ss-text'), w = q('.wc-float'), a = q('.ask-float'), g = q('.fv-float');
        return { side: l.right < c.left && c.right < f.left && Math.abs(l.top - f.top) < 2 && f.right <= innerWidth, w: [l.width, c.width, f.width].map(Math.round), box: t.height >= 90 && t.top >= c.top && t.bottom + 30 < c.bottom, pills: w.height > 0 && [a, g, w].every((x) => x.height > 0 && x.left >= c.left && x.right <= c.right && Math.abs(x.top - w.top) < 6), lines: [...document.querySelectorAll('.fr-line')].filter((x) => { const r = x.getBoundingClientRect(); return r.top >= s.top - 1 && r.bottom <= s.bottom + 1; }).length, tip: (() => { const b = [...document.querySelectorAll('.ss-right .rc-strip button')].filter((x) => x.getClientRects().length); return !b.length ? 'none' : b.every((x) => x.getBoundingClientRect().bottom <= c.bottom) ? 'whole' : 'cut'; })(), nav: k.bottom <= n.top + 2 && k.top >= s.bottom - 1 && n.bottom <= innerHeight + 1 - (document.body.classList.contains('narr-on') ? 64 : 0) }; });
      if (process.env.SHOTS) console.log(n, JSON.stringify(v)); check(v.side && v.box && v.pills && v.nav && v.lines >= (h === 599 && narr ? 5 : 7) && !(tip && !narr && v.tip !== 'whole'), '2: on his screen, ' + n + ': ' + JSON.stringify(v));
    }
    await p.setViewportSize({ width: 1366, height: 599 }); await p.click('.ss-text'); await p.keyboard.press('Control+A'); await p.keyboard.type('The same men come back');
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); });
    // 3: inside, elsewhere, and the search
    await fold('inside'); has('3 inside', await lines('inside'), ['next unto them repaired · B v4, v7, v9, v10']); await fold('else'); await more(); l = await lines('else'); const b0 = await lines('both0'); check(!l.some((x) => b0.includes(x)), '3: elsewhere repeats Found in both');
    const find = async (w) => { await p.fill('.fr-q', w); await p.waitForTimeout(600); return p.evaluate(() => { const g = document.querySelector('.fr-got'); return [...g.querySelectorAll('.fr-v')].map((x) => ((x.querySelector('.fr-at') || {}).textContent || '') + x.querySelector('sup').textContent + ':' + [...x.querySelectorAll('.kw-hit')].map((y) => y.textContent).join()).join(' ') || g.textContent; }); };
    check(await find('sheep gate') === 'A1:sheep gate A′32:sheep gate', '3: “sheep gate”: ' + await find('sheep gate')); await shot('search'); check(await p.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), v = q('.fr-scroll'), t = q('.ss-text'), c = q('.ss-right'); return q('.fr-got .kw-hit').bottom <= v.bottom + 1 && q('.fr-q').top >= v.top - 1 && t.top >= c.top - 1 && t.bottom <= c.bottom; }), '3: what the search found, or his box, is out of sight'); check(await find('camel') === '“camel” is not in Nehemiah 3.', '3: “camel”: ' + await find('camel')); check(await p.inputValue('.ss-text') === 'The same men come back', '3: the search changed his writing');
    // 4: X has no partner; A and A′ have one line; from A′ too
    await go('e2'); check(!(await p.$('.fr h4')) && await p.evaluate(() => document.querySelectorAll('.fr .fr-fold').length === 2), '4: X shows a pair'); await fold('else'); has('4 X elsewhere', await lines('else'), ['set up the doors thereof, the locks thereof, and the bars thereof · X v13, v14, v15 · B v3, v6']);
    await go('e0'); has('4 A', await lines('both0'), ['the sheep gate · A v1 · A′ v32']); await go('e4'); has('4 A′', await lines('both0'), ['the sheep gate · A′ v32 · A v1']); await shot('a2');
    // 5: nothing but his own words in B is changed
    await p.click('.ss-overlay .close'); await p.waitForTimeout(900); const now = JSON.parse(await saved()), was = JSON.parse(before); check(now[0].elements[1].answers[0] === 'The same men come back', '5: his words are not saved'); now[0].elements[1].answers[0] = ''; check(JSON.stringify(now) === JSON.stringify(was), '5: something he saved was changed');
    // 6: Nehemiah 1: half verses keep to their half
    await start(1); await open('e1'); l = await lines('both0'); has('6 B and B′', l, ['attentive · B v6a · B′ v11a']); check(!l.some((x) => /6b|11b|v6 |v11 /.test(x + ' ')), '6: not the half: ' + l.join(' | ')); await p.evaluate(() => [...document.querySelectorAll('.fr-line')].find((b) => /^attentive/.test(b.textContent)).click()); await p.waitForTimeout(200); await shot('half');
    check(await p.evaluate(() => { const v = [...document.querySelectorAll('.fr-open .vn-verse')].map((x) => x.textContent); return v.length === 2 && /…$/.test(v[0]) && !/confess/.test(v[0]) && /…$/.test(v[1]) && !/cupbearer/.test(v[1]); }), '6: a half verse shows the other half: ' + await p.evaluate(() => [...document.querySelectorAll('.fr-open .vn-verse')].map((x) => x.textContent).join(' | ')));
    await go('e3'); await fold('else'); has('6 X elsewhere', await lines('else'), ['thou commandedst thy servant Moses · X v8 · C v7']);
    let none = ''; for (const s of ['e0', 'e2']) { await go(s); none += await p.evaluate(() => [...document.querySelectorAll('.fr-both .fr-none')].map((x) => x.textContent).join()); } check(/No name, phrase or word was found in both (A and A′|C and C′)\. Everyday words/.test(none), '6: when nothing repeats it says: ' + none); await p.click('.ss-overlay .close'); await p.waitForTimeout(500);
    // 7: a chapter with no outline: Look up, in Key words, finds the verses, with no section letters
    await start(4); await p.evaluate(() => document.querySelector('#sb-steps [data-step="words"]').click()); await p.waitForSelector('.kw-in', { timeout: 15000 }); await p.fill('.kw-in', 'the wall'); await p.keyboard.press('Enter'); await p.waitForTimeout(700); check(await p.evaluate(() => { const w = document.querySelector('.kw-where'); return w && /verses/.test(w.textContent) && !/section/.test(w.textContent) && document.querySelectorAll('.kw-verses .kw-hit').length > 3; }), '7: with no outline the chapter cannot be searched'); await p.click('.kw-panel .close');
    // 7b: Nehemiah 4, his screen of Dec 31: both lists open, and what the pair has is still said; each list has its heading, and nothing opens under it; a tap leads back to the top
    await p.evaluate(async (n4) => { const st = await import('/storage.js'); await st.saveLiteraryStructure('neh.4', n4.elements.map((e) => e.label + ' ' + e.range).join('\n'), n4); }, S([['A', '1-6'], ['B', '7-9'], ['C', '10-13'], ['X', '14'], ['C′', '15-18'], ['B′', '19-20'], ['A′', '21-23']], [['A', 'A′'], ['B', 'B′'], ['C', 'C′']]));
    for (const h of [599, 768]) {
      await p.setViewportSize({ width: 1366, height: h }); await start(4); await open('e1'); await shot('n4-' + h); has('7b both', await lines('both0'), ['our God · B v9 · B′ v20']); has('7b words', await lines('words0'), ['fight · B v8 · B′ v20', 'walls / wall · B v7 · B′ v19']);
      await p.evaluate(() => document.body.classList.add('narr-on') || document.documentElement.style.setProperty('--narr-h', '64px')); await fold('inside'); await fold('else'); await p.evaluate(() => { document.querySelector('.fr-scroll').scrollTop = 9999; }); await p.waitForTimeout(200); await shot('n4-open-' + h);
      const t = await p.evaluate(() => { const r = (e) => e.getBoundingClientRect(), f = r(document.querySelector('.fr')), up = document.querySelector('.fr-up'), v = r(document.querySelector('.fr-scroll')), e = document.querySelector('[data-in="else"] h4'); return { up: up.textContent, sees: r(up).top >= f.top && r(up).bottom <= v.top + 1, heads: [...document.querySelectorAll('.fr-in h4')].map((x) => x.textContent).join('|'), head: r(e).top >= v.top - 1 && r(e).bottom <= v.bottom }; });
      check(t.up === 'Found in both B and B′: 3' && t.sees && t.heads === 'Repeated inside B|Found elsewhere in this chapter' && t.head, '7b: at ' + h + ' with both lists open: ' + JSON.stringify(t));
      await p.evaluate(() => { const v = document.querySelector('.fr-scroll'); v.scrollTop += document.querySelector('[data-in="else"]').getBoundingClientRect().top - v.getBoundingClientRect().top; document.querySelector('[data-lines="else"] .fr-line').click(); }); await p.waitForTimeout(200); check(await p.evaluate(() => { const b = document.querySelector('[data-lines="else"] .fr-line').getBoundingClientRect(), q = document.querySelector('[data-in="else"] h4').getBoundingClientRect(); return b.top >= q.bottom - 1; }), '7b: the line he opened is under the heading');
      await p.click('.ss-text'); await p.click('.fr-up'); await p.waitForTimeout(200); check(await p.evaluate(() => document.querySelector('.fr-scroll').scrollTop < 2 && document.activeElement === document.querySelector('.ss-text')), '7b: a tap on the title does not lead to the top, or takes the cursor');
      await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); }); await p.click('.ss-overlay .close'); await p.waitForTimeout(400);
    }
    // 8: a phone: nothing wider than the screen, the box above the list
    await p.setViewportSize({ width: 390, height: 800 }); await start(3); await p.evaluate(() => document.querySelector('#sb-steps [data-step="sections"]').click()); await p.waitForSelector('.ss-text', { timeout: 20000 }); await go('e1'); await p.evaluate(() => document.querySelector('.fr h4').scrollIntoView({ block: 'start' })); await p.waitForTimeout(400); await p.click('.fr .fr-line'); await p.waitForTimeout(300); await shot('phone');
    check(await p.evaluate(() => { const f = document.querySelector('.fr'); return document.querySelector('.ss-panel').scrollWidth <= document.querySelector('.ss-panel').clientWidth + 1 && [...f.querySelectorAll('*')].every((x) => x.getBoundingClientRect().right <= innerWidth + 1) && f.getBoundingClientRect().top > document.querySelector('.ss-text').getBoundingClientRect().bottom && !!f.querySelector('.fr-open .kw-hit'); }), '8: on a phone it does not fit'); await p.click('.ss-overlay .close');
    // 9: no internet, the app started again from what is kept on the device
    await p.setViewportSize({ width: 1366, height: 599 }); await until(async () => !!(await navigator.serviceWorker.getRegistration() || {}).active && (await caches.keys()).length > 0, 60000); await p.reload(); await p.waitForTimeout(3000);
    check(await until(async () => { for (const k of await caches.keys()) { const c = await caches.open(k); if (await c.match('./found-repeats.js', { ignoreSearch: true }) && await c.match('./found-repeats-view.js', { ignoreSearch: true })) return true; } return false; }, 60000), '9: the new files are not kept for use without internet');
    await new Promise((r) => { server.closeAllConnections && server.closeAllConnections(); server.close(r); }); await ctx.setOffline(true); await p.goto(U).catch((e) => bad.push('9: it does not start offline: ' + e.message.slice(0, 80))); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(800); await open('e1'); await more(); has('9 offline', await lines('both0'), ['Meremoth the son of Urijah · B v4 · B′ v21', 'Zadok · B v4 · B′ v29Same name, different father. Check.']);
    check(!errs.filter((e) => !/ServiceWorker/.test(e)).length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Found repeats, on the screen:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: repeated names and phrases stand beside the box he writes in, open in place and leave his words alone, also on a phone, for half verses and with no internet');
})().catch((e) => { console.log(e); process.exit(1); });

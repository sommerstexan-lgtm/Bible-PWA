// Check: the ✓ on Chapter study's Check button (v8.45.0, check-mark.js).
//  1. Nothing written: ✏️ Start writing, to Still to write (or the outline when there is none), never a ✓. 2. Just before Wrap up; after a check it says how many are left, and every
//     one can be settled. 3. All settled: ✓ Checked; ← Back ends in Chapter study.
//  7. A wrong verse: it and the right one are shown to read, the fix beside its verse.
//  4. Remembered over a restart; gone when a word is changed. 5. Each chapter has its own.
//
// Needs Playwright with Chromium. Run:  node checks/check-mark-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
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
    const tap = (a) => p.evaluate((a) => document.querySelector('.sb-tool[data-sb="' + a + '"]:not([hidden])').click(), a);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });
      await start();
      if (await p.evaluate(() => /Ezra 4$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    // Two boxes written, nothing else: a wrong verse and a point with no scripture in one, a right one in the other.
    const write = (a, b) => p.evaluate(async ([a, b]) => { const st = await import('/storage.js');
      const r = await st.getLiteraryStructureUser('ezr.4'); const s = r.structure;
      s.elements.forEach((e, i) => { e.answers = [i === 0 ? a : i === 1 ? b : '', '', '', '', '']; });
      (s.groups || []).forEach((g) => { g.answers = []; }); s.partAnswers = {}; s.partPairAnswers = {}; delete s.teaching; delete s.teachingPoint; delete s.tp;
      await st.saveLiteraryStructure('ezr.4', r.outlineText, s); await st.setKeyWords('ezr.4', []); }, [a, b]);
    const tile = () => p.evaluate(() => { const b = document.getElementById('cs-check-btn'); return b && b.getClientRects().length ? { lab: b.querySelector('.sd-lab').textContent, sub: b.querySelector('.sd-sub').textContent, ok: b.classList.contains('chk-ok'), todo: b.classList.contains('chk-todo') } : null; });
    const says = async (re, what) => { const t = Date.now(); let x; while (Date.now() - t < 12000) { x = await tile(); if (x && re.test(x.lab + ' | ' + x.sub)) return; await p.waitForTimeout(150); } check(false, what + ': ' + JSON.stringify(x)); };
    const ready = () => until(() => { const o = document.querySelector('.rc-overlay'); return !!o && !o.querySelector('.rc-busy') && !o.querySelector('.gdc-body').inert; }, 30000);
    const right = 'The people of the land wrote against them “in the days of Artaxerxes” (Ezra 4:7).';
    // 1
    await write('', ''); await start(); await tap('chapter-study');
    await says(/^✏️ Start writing/, '1: an empty chapter');
    if (process.env.SHOTS) for (const [n, w] of [['pc', 1366], ['phone', 390]]) { await p.setViewportSize({ width: w, height: 768 }); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTS + '/mark-start-' + n + '.png' }); }
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.evaluate(() => document.getElementById('cs-check-btn').click());
    check(await until(() => !!document.querySelector('.stw-overlay .stw-row, .stw-overlay .stw-group'), 10000), '1: Start writing does not open Still to write');
    await p.evaluate(() => document.querySelector('.stw-back').click()); await p.waitForTimeout(300);
    await tap('check-writing');
    check(await until(() => !!document.querySelector('.rc-overlay .rc-start-go') && !document.querySelector('.rc-allok'), 15000), '1: from the sidebar it does not say there is nothing to check yet');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/mark-start-list.png' });
    await p.evaluate(() => document.querySelector('.rc-start-go').click());
    check(await until(() => !document.querySelector('.rc-overlay') && !!document.querySelector('.stw-overlay'), 10000), '1: its Start writing goes nowhere');
    check(!(await tile()).ok, '1: ✓ on a chapter with nothing written');
    // 2
    await write('The enemies stopped the work on the house of God and it was still for years (Ezra 4:99).\nThe Lord always keeps watch over his people when their enemies rise up against them.', right);
    await start(); await tap('chapter-study');
    await says(/^Check \| not checked yet/, '2: before the check');
    check(await p.evaluate(() => { const w = document.querySelector('#cs-steps .gdc-bar-wrap'); return w.previousElementSibling && w.previousElementSibling.id === 'cs-check-btn'; }), '2: Check is not just before Wrap up');
    await p.evaluate(() => document.getElementById('cs-check-btn').click());
    check(await ready(), '2: Check did not open');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/mark-list.png' });
    const listed = await p.evaluate(() => document.querySelectorAll('.rc-overlay .rc-err-t, .rc-overlay .rc-tip-t').length);
    check(listed >= 2, '2: only ' + listed + ' listed'); const wrong = await p.evaluate(() => document.querySelectorAll('.rc-overlay .rc-err-t').length);
    check(wrong >= 1 && await p.evaluate(() => !document.querySelector('.rc-tips').open && !document.querySelector('.rc-tips .rc-err-t') && !!document.querySelector('.rc-wrote')), '2: the optional things are not folded, a mistake is among them, or his words are not shown');
    check(await p.evaluate(() => [...document.querySelectorAll('.rc-overlay .rc-tip-t')].every((x) => { let e = x.nextElementSibling; while (e && e.className !== 'rc-err-t' && e.className !== 'rc-tip-t') { if (e.querySelector('button')) return true; e = e.nextElementSibling; } return false; })), '2: something listed has no way to settle it');
    await says(new RegExp('^Check · ' + wrong + ' to fix'), '2: the count on the button');
    if (process.env.SHOTS) { await p.evaluate(() => document.querySelector('.rc-back').click()); await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/mark-todo.png' }); await p.evaluate(() => document.getElementById('cs-check-btn').click()); await ready(); }
    // 2b (v8.66.0): the mistakes settled, the optional things left as they are: that is enough
    await p.evaluate(() => { window.__tips = document.querySelectorAll('.rc-tips .rc-iss').length; }); for (let i = 0; i < wrong + 1 && await p.evaluate(() => !!document.querySelector('.rc-overlay .rc-box:not(.rc-tips .rc-box) .rc-right')); i++) { await p.evaluate(() => document.querySelector('.rc-overlay .rc-box:not(.rc-tips .rc-box) .rc-right').click()); await p.waitForTimeout(300); await ready(); }
    check(await p.evaluate(() => /Nothing to fix/.test(document.querySelector('.rc-overlay').innerText) && document.querySelectorAll('.rc-tips .rc-iss').length > 0), '2b: with the mistakes settled it does not say Nothing to fix, or the optional things are gone'); await says(/^✓ Spelling/, '2b: the optional things keep the ✓ away');
    // 3: settle them all: It is right / Leave it as it is
    for (let i = 0; i < listed + 2 && await p.evaluate(() => !!document.querySelector('.rc-overlay .rc-right')); i++) {
      await p.evaluate(() => document.querySelector('.rc-overlay .rc-right').click()); await p.waitForTimeout(300); await ready();
    }
    // v8.57.0: spelling alone is not Checked: the meaning is read too, by itself, and each has its mark
    await says(/^✓ Spelling \| meaning not read/, '3: spelling settled, and the meaning not read'); check(!(await tile()).ok, '3: ✓ Checked without the meaning read');
    for (const [n, w, h] of [['pc', 1366, 768], ['phone', 390, 800]]) { // both lines whole; on a phone the name alone says it
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500);
      const cut = await p.evaluate(() => [...document.querySelectorAll('#cs-check-btn .sd-lab, #cs-check-btn .sd-sub')].filter((x) => x.getClientRects().length && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent)); check(!cut.length, '3: cut off (' + n + '): ' + cut.join());
      if (process.env.SHOTS) { await p.evaluate(() => { document.querySelector('.rc-overlay').style.visibility = 'hidden'; }); await p.screenshot({ path: process.env.SHOTS + '/mark-half-' + n + '.png' }); await p.evaluate(() => { document.querySelector('.rc-overlay').style.visibility = ''; }); }
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    const readIt = async (btn, answer) => { await until(() => !!document.querySelector('.rc-read')); await p.evaluate(() => document.querySelector('.rc-read').click()); await until(() => !!document.querySelector('.rm-copy'));
      const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), p.locator(btn).click()]); if (pop) await pop.close(); await p.bringToFront(); await p.waitForTimeout(600);
      const q = await p.evaluate(() => navigator.clipboard.readText()); await p.locator('.rm-in').fill(answer); await p.locator('.rm-read').click(); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('.rm-back').click()); await ready(); return q; };
    await readIt('.rm-copy', 'READ: Ezra 4\nBOX: 1\nWRONG: x'); await says(/^✓ Spelling \| meaning not read/, '3: an answer cut short counts as read');
    await readIt('.rm-copy', 'READ: Ezra 4\n\nCORRECTIONS: 0');
    await says(/^✓ Checked \| and for meaning/, '3: no ✓ when everything is settled');
    check((await tile()).ok, '3: the ✓ is not green');
    await p.evaluate(() => document.querySelector('.rc-back').click()); await p.waitForTimeout(400);
    check(await p.evaluate(() => !document.querySelector('.rc-overlay') && !!document.getElementById('cs-check-btn').getClientRects().length), '3: ← Back does not end in Chapter study');
    for (const [n, w, h] of [['pc', 1366, 768], ['tablet', 1000, 700], ['narrow', 740, 900], ['phone', 390, 800]]) { // its name whole, at any width
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400);
      const over = await p.evaluate(() => { const b = document.getElementById('cs-check-btn').getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(document.querySelector('#cs-check-btn .sd-lab')); const t = r.getBoundingClientRect(); return t.left < b.left || t.right > b.right || t.top < b.top || t.bottom > b.bottom; });
      check(await p.evaluate(() => { const x = document.querySelector('#cs-check-btn .sd-sub'); return !x.getClientRects().length || x.scrollWidth <= x.clientWidth + 1 || innerWidth < 1200; }), '3: the line under ✓ Checked is cut off (' + n + ')');
      check(!over, '3: “✓ Checked” does not fit its button (' + n + ')');
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/mark-ok-' + n + '.png' });
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    // 4: kept over a restart; gone at a changed word, in the box itself, and back when it is put back
    await start(); await tap('chapter-study'); await says(/^✓ Checked/, '4: the ✓ is not remembered');
    await p.evaluate(() => { const v = document.getElementById('cs-view-select'); v.value = 'structure'; v.dispatchEvent(new Event('change', { bubbles: true })); });
    check(await until(() => [...document.querySelectorAll('textarea.cs-struct-answer')].some((t) => /Artaxerxes/.test(t.value)), 10000), '4: the box is not shown');
    const type = (from, to) => p.evaluate(([from, to]) => { const t = [...document.querySelectorAll('textarea.cs-struct-answer')].find((x) => x.value.includes(from)); t.value = t.value.replace(from, to); t.dispatchEvent(new Event('input', { bubbles: true })); }, [from, to]);
    await type('wrote against', 'spoke against'); await says(/^Check \| changed: check again/, '4: ✓ on writing changed since');
    await type('spoke against', 'wrote against'); await says(/^✓ Checked/, '4: the same words again have no ✓');
    // 4a (v8.57.1, v8.66.0): checked under older rules: looked at again by itself, without a tap; the reading for meaning is kept
    const mark = (f) => p.evaluate((f) => { const m = JSON.parse(localStorage.getItem('kjv-check-marks')); Object.assign(m['ezr.4'], f); if (f.v === null) delete m['ezr.4'].v; localStorage.setItem('kjv-check-marks', JSON.stringify(m)); }, f);
    const showBox = async () => { await p.evaluate(() => { const v = document.getElementById('cs-view-select'); v.value = 'structure'; v.dispatchEvent(new Event('change', { bubbles: true })); }); await until(() => [...document.querySelectorAll('textarea.cs-struct-answer')].some((t) => /Artaxerxes/.test(t.value)), 10000); };
    await p.waitForTimeout(1500); await mark({ v: null, at: Date.UTC(2026, 11, 28, 17, 0) }); await start(); await tap('chapter-study'); await says(/^✓ Checked/, '4a: ✓ from older rules is not checked again by itself');
    check(await p.evaluate(() => JSON.parse(localStorage.getItem('kjv-check-marks'))['ezr.4'].v >= 3 && !document.querySelector('.rc-overlay')), '4a: it says ✓ without having looked, or a window opened');
    await showBox();
    // 4b: another word: that box alone is to be read again, and alone it is sent
    await type('wrote against', 'then wrote against'); await p.waitForTimeout(1500); await p.evaluate(() => document.getElementById('cs-check-btn').click()); await ready();
    await says(/^✓ Spelling \| 1 to read again/, '4b: the box changed since');
    const part = await readIt('.rm-some', 'READ: Ezra 4\n\nCORRECTIONS: 0'); check(/then wrote against/.test(part) && !/still for years/.test(part) && /\[BOX 1\]/.test(part) && !/\[BOX 2\]/.test(part), '4b: not that box alone: ' + part.slice(-500)); await says(/^✓ Checked/, '4b: read again, and no ✓');
    await p.evaluate(() => document.querySelector('.rc-back').click());
    // 5: another chapter has its own
    await p.evaluate(() => document.getElementById('cs-close').click()); await p.waitForTimeout(800);
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 5 }); });
    await start(); await tap('chapter-study'); await says(/^(Check \| not checked yet|✏️ Start writing)/, '5: another chapter shows this one’s ✓');
    // 6: no outline yet: Start writing goes to the outline
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 8 }); });
    await start(); await tap('chapter-study'); await says(/^✏️ Start writing/, '6: a chapter with no outline');
    await p.waitForTimeout(800);
    check(!/everything written/.test(await p.evaluate(() => document.getElementById('cs-stw-btn').textContent)), '6: Still to write says an empty chapter is all written');
    await p.evaluate(() => document.getElementById('cs-check-btn').click());
    check(await until(() => document.getElementById('cs-view-select').value === 'structure' && !document.querySelector('.stw-overlay'), 10000), '6: Start writing does not go to the outline');
    if (process.env.SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/mark-start-outline.png' }); }
    // 7: the verse named and the verse with the words are both there to read, its button beside it
    await write('They wrote to the king “in the days of Artaxerxes” (Ezra 4:9), as the enemies did before.', '');
    await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'ezr', chapter: 4 }); });
    await start(); await tap('chapter-study'); await says(/^Check \|/, '7: before the check');
    await p.evaluate(() => document.getElementById('cs-check-btn').click()); await ready();
    const vp = await p.evaluate(() => { const o = document.querySelector('.rc-overlay'); const t = (q) => [...o.querySelectorAll(q)].map((x) => x.textContent); return { beside: (() => { const a = o.querySelector('.rc-says').getBoundingClientRect(), b = o.querySelector('.rc-wrote').getBoundingClientRect(); return a.right <= b.left && Math.abs(a.top - b.top) < 3; })(), named: t('.vp-row.is-named .vp-t'), there: t('.vp-row.is-there .vp-t'), mark: t('.vp-row.is-there .rc-mark'), btn: t('.vp-row.is-there .rc-fix-here') }; });
    check(vp.beside, '7: the verse is not beside what he wrote');
    check(vp.named.length === 1 && /^Ezra 4:9 Then wrote Rehum/.test(vp.named[0]), '7: the verse named is not shown: ' + JSON.stringify(vp));
    check(/^Ezra 4:7 And in the days of Artaxerxes/.test(vp.there[0] || '') && vp.mark[0] === 'in the days of Artaxerxes' && /Use Ezra 4:7/.test(vp.btn[0] || ''), '7: the right verse is not shown, marked, with its button: ' + JSON.stringify(vp));
    if (process.env.SHOTS) for (const [n, w] of [['phone', 390], ['pc', 1366]]) { await p.setViewportSize({ width: w, height: 768 }); await p.evaluate(() => document.querySelector('.rc-box').scrollIntoView()); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTS + '/proof-' + n + '.png' }); }
    await p.evaluate(() => document.querySelector('.vp-row.is-there .rc-fix-here').click());
    check(await until(() => !document.querySelector('.rc-overlay .vp'), 15000), '7: Use Ezra 4:7 did not settle it');
    // 1b (v8.53.3): right writing is not listed under "To look at": quotations in a row, each with its verse, and the same verse quoted in two boxes; a real copy is
    const orange = async () => { await start(); await tap('chapter-study'); await until(() => !!document.getElementById('cs-check-btn'), 10000); await tap('check-writing'); await ready(); return p.evaluate(() => [...document.querySelectorAll('.rc-overlay .rc-err-t')].map((e) => e.textContent)); };
    const twice = '"Then the prophets, Haggai the prophet, and Zechariah the son of Iddo, prophesied unto the Jews" (Ezra 5:1).';
    await write('They came back "come out of the captivity, offered burnt offerings unto the God of Israel, twelve bullocks for all Israel," (Ezra 8:35) "they delivered the king\'s commissions unto the king\'s lieutenants" (Ezra 8:36), and "to the governors on this side the river:" (Ezra 8:36).\n' + twice, 'God sent them help. ' + twice);
    let o1 = await orange(); check(!o1.length, '1b: right writing called wrong: ' + o1.join(' | '));
    await write('God moved the heart of the king to help his people finish the house. They were glad.', 'God moved the heart of the king to help his people finish the house. It took years.');
    o1 = await orange(); check(o1.some((x) => /also in/.test(x)), '1b: your own sentence in two boxes is no longer found: ' + o1.join(' | '));
    // 8 (v8.57.0): a Main point that begins with the section beside it, in the app's own outline; "It is right" settles it
    await write('The people of the land "weakened the hands of the people of Judah" (Ezra 4:4). They had asked, "Let us build with you" (Ezra 4:2).', '');
    o1 = await orange(); check(o1.length === 1 && /This box is A, Ezra 4:1–3\. It begins with Ezra 4:4, which is B, and never names Ezra 4:1, 3/.test(o1[0]), '8: ' + JSON.stringify(o1));
    await p.evaluate(() => document.querySelector('.rc-overlay .rc-right').click()); await p.waitForTimeout(400); await ready(); check(!(await p.evaluate(() => document.querySelectorAll('.rc-overlay .rc-err-t').length)), '8: “It is right” does not settle it');
    // 9 (v8.66.0): the key points of the verses count as writing (he had seven, and it said Start writing); only their mistakes are listed; a fix goes in the note; its box is the verse's note, and closing it leads back
    await write('', ''); const note = (t) => p.evaluate(async (t) => { const st = await import('/storage.js'); if (t !== undefined) await st.setNote('ezr.4.7', t, []); return ((await st.getNoteRecord('ezr.4.7')) || {}).text; }, t);
    await note('Bishlam and others wrote to the king “in the days of Artaxerxes” (Ezra 4:9).'); o1 = await orange();
    check(o1.length === 1 && await p.evaluate(() => /Key point, Ezra 4:7/.test(document.querySelector('.rc-box').textContent) && !document.querySelector('.rc-tips')), '9: a wrong verse in a key point: ' + JSON.stringify(o1)); await says(/^Check · 1 to fix/, '9: only key points written');
    await p.evaluate(() => document.querySelector('.rc-overlay .rc-open').click()); check(await until(() => !!document.querySelector('.vn-panel') && !document.querySelector('.rc-overlay'), 8000), '9: its box is not the verse’s note');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/mark-note.png' });
    await p.evaluate(() => document.querySelector('.vn-panel .close').click()); check(await ready(), '9: closing the note does not lead back to Check');
    await p.evaluate(() => document.querySelector('.vp-row.is-there .rc-fix-here').click()); check(await until(() => /Nothing to fix/.test((document.querySelector('.rc-overlay') || {}).innerText || ''), 15000), '9: the fix did not settle it'); check(/\(Ezra 4:7\)/.test(await note()), '9: the fix is not in the note: ' + await note());
    // 10: a Main point opens in Sections, with the way back; what is typed there is kept, and Check reads it again
    await write('They wrote to the king “in the days of Artaxerxes” (Ezra 4:98), as the enemies did.', ''); await orange(); await p.evaluate(() => document.querySelector('.rc-overlay .rc-open').click());
    check(await until(() => !!document.querySelector('.ss-overlay textarea') && /Back to Check/.test(document.querySelector('.ss-prev').textContent), 8000), '10: a Main point does not open in Sections with a way back');
    await p.evaluate(() => { const t = document.querySelector('.ss-overlay textarea'); t.value = 'The enemies of Judah asked to build with them (Ezra 4:2).'; t.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.ss-prev').click(); });
    check(await ready() && await until(() => /Nothing to fix/.test((document.querySelector('.rc-overlay') || {}).innerText || ''), 8000), '10: back in Check, what was put right in Sections is not read');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('The ✓ on Check:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Check is just before Wrap up, counts what is left, has its ✓ only when all is settled and nothing changed since, chapter by chapter');
})().catch((e) => { console.error(e); process.exit(1); });

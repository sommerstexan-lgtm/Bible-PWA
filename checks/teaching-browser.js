// Check: Teaching point (v8.64.0, teaching-view.js). Two boxes, what scripture says and what we learn, beside what he found; half written is
//  never called written; kept as one text with the lesson first; an old teaching point stays letter for letter; nothing typed is lost.
//
// Needs Playwright with Chromium. Run:  node checks/teaching-browser.js   (exit code 1 when wrong)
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
    p.on('pageerror', (e) => errs.push(e.message)); if (process.env.LOG) p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('ezr'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ezra-4-structure.json'), 'utf8'));
    await p.evaluate(async (F) => {
      const st = await import('/storage.js');
      await st.saveSettings(Object.assign({}, await st.getSettings(), { fontSize: 1.25, lineHeight: 1.75 }));
      await st.saveLiteraryStructure('ezr.4', F.outlineText, F.structure); await st.setKeyWords('ezr.4', F.wordStudy.map((w) => Object.assign({}, w, { ck: 'ezr.4' })));
      await st.saveLastPosition({ bookId: 'ezr', chapter: 10 });
    }, F);
    const start = async (c) => { for (let i = 0; i < 4; i++) { await p.evaluate(async (c) => (await import('/storage.js')).saveLastPosition({ bookId: 'ezr', chapter: c }), c).catch(() => {}); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(500); if (await p.evaluate((c) => document.querySelector('.chapter-bar-title').textContent.includes('Ezra ' + c), c)) return; } };
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
    const open = async () => { await p.evaluate(() => document.querySelector('.sb-tool[data-sb="steps"]').click()); await p.waitForSelector('.sp-panel'); await p.waitForTimeout(400); };
    const step = async (id) => { await p.click('.sp-steps [data-sp="' + id + '"]'); };
    const say = (id) => p.evaluate((id) => document.querySelector('.sp-steps [data-sp="' + id + '"] .sp-say').textContent, id);
    const next = () => p.evaluate(() => { const b = document.querySelector('.sp-go'); return b ? b.dataset.sp : ''; });
    const shut = () => p.evaluate(() => document.querySelectorAll('body > .overlay .close').forEach((b) => b.click()));
    const rec = () => p.evaluate(async () => { const s = (await (await import('/storage.js')).getLiteraryStructureUser('ezr.4')).structure; return { text: (s.teaching || {}).text || '', point: (s.teaching || {}).point || '', mains: s.elements.map((e) => (e.answers || [])[0] || '') }; });
    const setTp = (tp) => p.evaluate(async (tp) => { const st = await import('/storage.js'), r = await st.getLiteraryStructureUser('ezr.4'), s = r.structure; s.elements.forEach((e, i) => { e.answers = [['Zerubbabel refused their help (Ezra 4:3).', 'They troubled them (Ezra 4:4).', '', 'They wrote against the city (Ezra 4:12).', '', 'The work was made to cease (Ezra 4:23).', 'It ceased (Ezra 4:24).'][i], '', '', '', '']; }); s.groups[1].answers = ['', '', '', 'From trouble to a full stop.']; if (tp) s.teaching = tp; else delete s.teaching; await st.saveLiteraryStructure('ezr.4', r.outlineText, s); }, tp);
    const box = (f) => p.evaluate((f) => document.querySelector('.tf-' + f).value, f);
    const status = () => p.evaluate(() => document.querySelector('.tf-status').textContent);
    const teach = async () => { await start(4); await p.waitForTimeout(500); await p.click('#sb-steps [data-step="teaching"]'); await p.waitForSelector('.tf-says', { timeout: 20000 }); await p.waitForTimeout(500); };
    // 1: two boxes, both in sight on his screen with the narrator, the cursor in the first; what he found beside them
    await p.setViewportSize({ width: 1366, height: 768 }); await start(4); await setTp(null); await teach(); await shot('tf-new');
    check(await p.evaluate(() => document.querySelectorAll('.tf-panel textarea').length === 2 && document.activeElement.id === 'tf-says' && document.querySelectorAll('.tf-item').length === 2 && /B to B′\. From trouble/.test(document.querySelector('.tf-list').textContent) && /X, the center\. They wrote/.test(document.querySelector('.tf-list').textContent)), '1: not two boxes beside the pair and the center he wrote: ' + await p.evaluate(() => document.querySelector('.tf-list').textContent));
    await p.setViewportSize({ width: 1366, height: 599 }); await p.evaluate(() => { document.body.classList.add('narr-on'); document.documentElement.style.setProperty('--narr-h', '64px'); }); await p.waitForTimeout(900); await shot('tf-low');
    const u = await p.evaluate(() => ['.ss-head h2', '.tf-says', '.tf-learn', '.ss-nav'].filter((q) => { const r = document.querySelector('.tf-panel ' + q).getBoundingClientRect(), n = document.querySelector('.tf-panel .ss-nav').getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight + 1 || (q !== '.ss-nav' && r.bottom > n.top + 1); })); check(!u.length, '1: on his screen with the narrator, not in sight: ' + u);
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); }); await p.setViewportSize({ width: 1366, height: 768 });
    // 1b (v8.71.0): "without access to the verses matching the commentary in the left column I can't write": each thing he found has its verses, of its own sections only, and they can be read there
    const sc = () => p.evaluate(() => [...document.querySelectorAll('.tf-item')].map((x) => ({ n: x.querySelector('b').textContent, h: [...x.querySelectorAll('h4')].map((y) => y.textContent).join('|'), v: [...x.querySelectorAll('.vn-verse sup')].map((y) => y.textContent).join(), t: x.querySelector('.tf-verses').textContent })));
    let c1 = await sc(); check(c1[0].h === 'What B, Ezra 4:4-5 says|What B′, Ezra 4:23 says' && c1[0].v === '4,5,23' && /hired counsellors against them/.test(c1[0].t) && /made them to cease by force/.test(c1[0].t) && /^11b/.test(c1[1].v), '1b: the verses beside what he found: ' + JSON.stringify(c1).slice(0, 600));
    check(await p.evaluate(() => { const l = document.querySelector('.tf-list'), a = l.getBoundingClientRect(), b = document.querySelector('.tf-panel .ss-nav').getBoundingClientRect(); l.scrollTop = 1e6; const z = [...l.querySelectorAll('.vn-verse')].pop().getBoundingClientRect(); const ok = a.height > 200 && a.bottom <= b.top + 1 && z.bottom <= a.bottom + 2; l.scrollTop = 0; return ok; }), '1b: the verses cannot be scrolled into sight');
    // a long first box shows all its words, and a tip (no scripture quoted) does not push the second away
    await p.setViewportSize({ width: 1366, height: 640 }); await p.click('#tf-says'); await p.keyboard.type('The Jews sinned in an evil way bringing shame. They prayed for them, himself and his house for this same sin and sought mercy. We do not learn in this chapter what or even if mercy will be granted to them by the king.'); await p.waitForTimeout(7000); await shot('tf-verses');
    check(await p.evaluate(() => { const a = document.querySelector('#tf-says'), b = document.querySelector('#tf-learn').getBoundingClientRect(), n = document.querySelector('.tf-panel .ss-nav').getBoundingClientRect(); return a.scrollHeight <= a.clientHeight + 2 && b.top < n.top && !/No scripture quoted/.test(document.querySelector('.tf-panel').textContent); }), '1b: the first box hides his words, or the second box is pushed away');
    await p.fill('#tf-says', ''); await p.waitForTimeout(1500); await p.setViewportSize({ width: 1366, height: 768 });
    // 2: Use it; half written is said and is not "written" anywhere
    await p.click('.tf-item.tf-center .tf-use'); await p.waitForTimeout(1500); check(await box('says') === 'They wrote against the city (Ezra 4:12).' && /Now write what we learn/.test(await status()), '2: Use it does not fill the first box, or the second is not asked for: ' + await status()); await shot('tf-half');
    let r = await rec(); check(r.text === 'What scripture says: They wrote against the city (Ezra 4:12).', '2: kept as: ' + r.text);
    await p.click('.sp-row [data-sp="teaching"]'); await p.waitForSelector('.sp-panel'); await p.waitForTimeout(400); check(await p.evaluate(() => { const b = document.querySelector('.sp-steps [data-sp="teaching"]'); return /Now write what we learn/.test(b.textContent) && !b.closest('.is-done'); }), '2: with no lesson, the steps say the teaching point is written');
    // 3: both: one text, the lesson first; back as two boxes after a restart; no nag for a quotation under the lesson
    await p.click('.sp-steps [data-sp="teaching"]'); await p.waitForSelector('.tf-learn'); await p.waitForTimeout(500); check(await p.evaluate(() => document.activeElement.id === 'tf-learn'), '3: half written, the cursor is not in the second box');
    await p.keyboard.type('Men can stop the work for a time, but they cannot end what God has begun.'); await p.waitForTimeout(7000); check(await p.evaluate(() => !/No scripture quoted/.test(document.querySelector('.tf-panel').textContent)), '3: the lesson is asked for a quotation'); await shot('tf-both');
    r = await rec(); const WANT = 'Men can stop the work for a time, but they cannot end what God has begun.\n\nWhat scripture says: They wrote against the city (Ezra 4:12).'; check(r.text === WANT, '3: kept as: ' + r.text);
    await teach(); check(await box('learn') === WANT.split('\n')[0] && await box('says') === 'They wrote against the city (Ezra 4:12).' && /Both/.test(await status()), '3: not back in their two boxes'); await p.click('.tf-panel .close'); await p.waitForTimeout(600); check((await rec()).text === WANT && await p.evaluate(() => ![...document.querySelectorAll('body > .overlay')].some((o) => o.getClientRects().length)), '3: opened and closed, the text changed, or a window stays open');
    // 4: a teaching point from before: letter for letter, whole, in the second box, and counted as written
    const OLD = 'God keeps his work.\n Many wept (Ezra 3:12).  \nIt "ceased" (Ezra 4:24).'; await setTp({ text: OLD, point: 'A point. Its verse.', checks: { a: true } }); await teach(); check(await box('learn') === OLD && await box('says') === '' && !!(await p.$('.tf-point')), '4: an old teaching point is cut, moved or missing'); await shot('tf-old'); await p.click('.tf-panel .close'); await p.waitForTimeout(1200); r = await rec(); check(r.text === OLD && r.point === 'A point. Its verse.', '4: opened and closed, the old text changed: ' + JSON.stringify(r.text));
    // 5: typed and closed at once; typed and Wrap up at once
    await teach(); await p.keyboard.press('Control+End'); await p.keyboard.type(' More.'); await p.click('.tf-panel .close'); await p.waitForTimeout(900); check((await rec()).text === OLD + ' More.', '5: closed right after typing, the words are lost'); await teach(); await p.click('#tf-says'); await p.keyboard.type('First.'); await p.click('.tf-panel .ss-next'); check(await p.waitForSelector('.wrap-overlay', { timeout: 15000 }).then(() => true, () => false) && (await rec()).text === OLD.trim() + ' More.\n\nWhat scripture says: First.', '5: Wrap up does not open, or lost the words: ' + (await rec()).text);
    // 6: Change it opens that place in Sections; every section can be shown
    await teach(); await p.click('.tf-swap'); await p.waitForTimeout(200); check(await p.evaluate(() => document.querySelectorAll('.tf-item').length === 5), '6: Show every section does not show the five written'); await p.click('.tf-change[data-id="e5"]'); check(await p.waitForFunction(() => { const o = document.querySelector('.ss-overlay'); return o && o._ssStop && o._ssStop() === 'e5' && document.querySelectorAll('.ss-overlay').length === 1; }, null, { timeout: 8000 }).then(() => true, () => false), '6: Change it does not open that section');
    // 7: the long view, and back
    await teach(); await p.click('.tf-full'); check(await p.waitForSelector('.tp-overlay', { timeout: 8000 }).then(() => true, () => false), '7: everything you wrote does not open'); await p.waitForTimeout(700); await p.click('.tp-back'); check(await p.waitForSelector('.tf-says', { timeout: 8000 }).then(() => true, () => false) && await p.evaluate(() => ![...document.querySelectorAll('.tp-overlay')].some((o) => o.getClientRects().length)), '7: no way back to the two boxes');
    // 8: Ask Claude asks each box's own question; a phone
    await p.click('#tf-learn'); await p.waitForTimeout(900); await p.evaluate(() => { window.__q = ''; navigator.clipboard.writeText = async (t) => { window.__q = t; }; window.open = () => null; [...document.querySelectorAll('button')].filter((b) => /^💬/.test(b.textContent) && b.getClientRects().length).pop().click(); }); await p.waitForTimeout(500); check(/What do we learn from this chapter/.test(await p.evaluate(() => window.__q)), '8: Ask Claude does not ask the lesson’s question');
    await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(500); await shot('tf-phone'); check(await p.evaluate(() => { const q = document.querySelector('.tf-panel'); return q.scrollWidth <= q.clientWidth + 1; }), '8: runs off the side of a phone');
    // 8b (v8.81.0): Verses, beside What you found: every verse of the chapter by section, first those with his words; quoted, only the words he chose, or named, in the box he is in; and both boxes in sight
    await p.setViewportSize({ width: 1366, height: 768 }); await setTp(null); await teach(); await p.click('#tf-says'); await p.keyboard.type('The adversaries troubled them, and hired counsellors.'); await p.click('.tf-tab[data-tab="verses"]'); await p.waitForTimeout(700); await shot('tf-cq');
    const cq = await p.evaluate(() => ({ top: [...document.querySelectorAll('.cq-top sup')].map((x) => x.textContent), all: [...document.querySelectorAll('.cq > .cq-v sup')].map((x) => x.textContent).join(), heads: [...document.querySelectorAll('.cq h5')].map((x) => x.textContent), on: document.activeElement.id, tab: document.querySelector('.tf-tab[aria-selected="true"]').textContent }));
    check(['1', '4', '5'].every((n) => cq.top.includes(n)) && cq.all === [...Array(24)].map((_, i) => i + 1).flatMap((n) => (n === 11 ? ['11a', '11b'] : [String(n)])).join() && cq.heads.includes('B, Ezra 4:4-5') && cq.on === 'tf-says' && cq.tab === 'Verses', '8b: the verses: ' + JSON.stringify(cq));
    const vs = (n) => '.cq > .cq-v:has(sup:text-is("' + n + '"))'; await p.click(vs(4) + ' .cq-q'); await p.waitForTimeout(700);
    const Q4 = 'The adversaries troubled them, and hired counsellors. "Then the people of the land weakened the hands of the people of Judah, and troubled them in building" (Ezra 4:4).'; check(await box('says') === Q4 && await p.evaluate((n) => document.activeElement.id === 'tf-says' && document.activeElement.selectionStart === n, Q4.length), '8b: Quote it: ' + await box('says'));
    check(await p.evaluate(() => [...document.querySelectorAll('.cq > .cq-v')].filter((x) => x.querySelector('.cq-in').textContent).map((x) => x.querySelector('sup').textContent).join() === '4' && ![...document.querySelectorAll('.cq-top sup')].some((x) => x.textContent === '4')), '8b: verse 4 is not said to be in his box'); await p.keyboard.press('Control+z'); await p.waitForTimeout(200); check(await box('says') === Q4.split(' "')[0], '8b: Ctrl+Z does not take it back: ' + await box('says'));
    // in the second box, with the mouse: only the words chosen; then the verse alone
    await p.click('#tf-learn'); await p.keyboard.type('Men can stop it for a time'); await p.waitForTimeout(700); await p.locator(vs(24)).scrollIntoViewIfNeeded(); const at24 = await p.evaluate(() => { const v = [...document.querySelectorAll('.cq > .cq-v')].pop().querySelector('.vn-verse'), w = document.createTreeWalker(v, 4); let n; while ((n = w.nextNode())) { const i = n.data.indexOf('ceased the work'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 15); const b = r.getClientRects()[0]; return [b.left + 1, b.right - 1, b.top + b.height / 2]; } } return null; });
    await p.mouse.move(at24[0], at24[2]); await p.mouse.down(); await p.mouse.move(at24[1], at24[2], { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(400); await shot('tf-cq-chosen'); check(await p.evaluate(() => [...document.querySelectorAll('.cq > .cq-v')].pop().querySelector('.cq-q').textContent === 'Quote the words you chose'), '8b: the words he chose are not offered'); await p.click(vs(24) + ' .cq-q'); await p.waitForTimeout(300);
    check(await box('learn') === 'Men can stop it for a time "ceased the work" (Ezra 4:24).', '8b: the words he chose: ' + await box('learn')); await p.click(vs(23) + ' .cq-r'); await p.waitForTimeout(1500); check(await box('learn') === 'Men can stop it for a time "ceased the work" (Ezra 4:24; Ezra 4:23).' && (await rec()).text.startsWith('Men can stop it for a time "ceased'), '8b: Reference only, or not saved: ' + await box('learn'));
    await p.locator('.cq-more-bible').click(); check(await p.waitForSelector('.fv-pop', { timeout: 8000 }).then(() => true, () => false), '8b: the rest of the Bible does not open Find verses'); await p.click('.fv-pop .search-close'); await p.waitForTimeout(300);
    // a long first box, his screen: both boxes and their buttons inside the column, also with the narrator; the lists scroll by themselves
    await p.fill('#tf-says', Array(6).fill('The adversaries troubled them in building, and hired counsellors against them, to frustrate their purpose.').join(' ')); await p.fill('#tf-learn', 'Men can stop the work for a time, but they cannot end what God has begun. So do not be afraid.');
    for (const [h, narr] of [[768, 0], [599, 0], [599, 64]]) for (const f of ['says', 'learn']) {
      await p.setViewportSize({ width: 1366, height: h }); await p.evaluate((n) => { document.body.classList.toggle('narr-on', !!n); document.documentElement.style.setProperty('--narr-h', n + 'px'); window.dispatchEvent(new Event('resize')); }, narr); await p.click('#tf-' + f); await p.waitForTimeout(1500); await shot('tf-fit-' + h + '-' + narr + '-' + f);
      const z = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), c = r('.tf-panel .ss-right'), a = r('#tf-says'), b = r('#tf-learn'), n = r('.tf-panel .ss-nav'), w = r('.wc-float'), l = r('.tf-list'); return { a: Math.round(a.height), b: Math.round(b.height), ok: a.top >= c.top && Math.max(a.height, b.height) === document.activeElement.offsetHeight && document.activeElement.offsetHeight >= 86 && Math.min(a.height, b.height) >= 50 && b.bottom <= c.bottom && w.bottom <= c.bottom + 4 && c.bottom <= n.top + 1 && n.bottom <= innerHeight + 1 && l.bottom <= n.top && l.height > 120 && document.querySelector('.tf-panel').scrollHeight <= document.querySelector('.tf-panel').clientHeight + 1 }; });
      if (process.env.SHOTS) console.log(h, narr, f, JSON.stringify(z)); check(z.ok, '8b: both boxes are not in sight at ' + h + ', narrator ' + narr + ', in ' + f + ': ' + JSON.stringify(z));
    }
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); }); await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(500); await shot('tf-cq-phone'); check(await p.evaluate(() => { const q = document.querySelector('.tf-panel'); return q.scrollWidth <= q.clientWidth + 1; }), '8b: the verses run off the side of a phone'); await p.click('.tf-tab[data-tab="found"]'); check(await p.evaluate(() => !!document.querySelector('.tf-item')), '8b: no way back to What you found');
    // 9: a restart: Back leads here
    await p.setViewportSize({ width: 1366, height: 768 }); await p.click('#tf-learn'); await p.waitForTimeout(3500); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('#sb-back-top').click()); check(await p.waitForSelector('.tf-says', { timeout: 15000 }).then(() => true, () => false), '9: after a restart, Back does not lead to the teaching point');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Teaching point:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Teaching point asks what scripture says, then what we learn, says when the lesson is missing, and leaves an old one letter for letter');
})().catch((e) => { console.log(e); process.exit(1); });

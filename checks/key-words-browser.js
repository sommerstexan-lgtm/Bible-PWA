// Check: Key words (v8.65.0, key-words-view.js). Only the few words and phrases that return in the chapter and in what he wrote, five at most,
//  a phrase before its word; none is fine and nothing asks for them; words kept before are all there, letter for letter.
//
// Needs Playwright with Chromium. Run:  node checks/key-words-browser.js   (exit code 1 when wrong)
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
    const words = (k = 'ezr.4') => p.evaluate(async (k) => (await (await import('/storage.js')).getKeyWords(k)).map((w) => ({ id: w.id, text: w.text, why: w.why || '', by: w.whyBy || null, rank: w.rank || '' })), k);
    const setWords = (l, k = 'ezr.10') => p.evaluate(async ([l, k]) => (await import('/storage.js')).setKeyWords(k, l), [l, k]);
    const keyWords = async (c) => { await start(c); await p.waitForTimeout(500); await p.click('#sb-steps [data-step="words"]'); await p.waitForSelector('.kw-panel', { timeout: 20000 }); await p.waitForTimeout(500); };
    const tips = () => p.evaluate(() => [...document.querySelectorAll('.kw-tip b')].map((b) => b.textContent));
    // 0: what is offered, from the words alone: a phrase before its word, no names, five at most, nothing when nothing is written
    const sug = await p.evaluate(async () => { const { suggest } = await import('/key-words-view.js'), st = await import('/storage.js'), b = await st.getBook('ezr'), v = b.chapters.find((c) => +c.number === 10).verses.map((x) => ({ n: x.number, text: x.text }));
      const mine = ['Shechaniah said they had taken strange wives of the land', 'They would put away the strange wives', 'Ezra said they had taken strange wives and must separate from the people of the land', 'The people wept', 'The matter was for many days', 'They examined the matter of the strange wives']; const a = suggest(v, mine); return { a, none: suggest(v, []).length, kept: suggest(v, mine, ['strange wives']).map((x) => x.text) }; });
    check(sug.a.length <= 5 && sug.a[0].text === 'strange wives' && !sug.a.some((x) => /^(wives|strange|Ezra|God|Lord)$/i.test(x.text)) && sug.none === 0 && !sug.kept.some((x) => /strange|wives/.test(x)), '0: what is offered is wrong: ' + JSON.stringify(sug));
    // 1: a new chapter: nothing to decide, and nothing of key words on Still to write
    await p.setViewportSize({ width: 1366, height: 768 }); await keyWords(10); await shot('kw-empty'); check(!(await tips()).length && await p.evaluate(() => /None is fine/.test(document.querySelector('.tf-status').textContent) && !document.querySelector('.kw-text') && document.querySelectorAll('.kw-word').length === 0), '1: with nothing written, words are pressed on him');
    await p.evaluate(async () => { const st = await import('/storage.js'); for (const [n, t] of [[2, 'Shechaniah said they had taken strange wives'], [3, 'They would put away the wives'], [10, 'Ezra said they had taken strange wives'], [11, 'They must separate from the strange wives'], [16, 'They were separated to examine the matter'], [9, 'They trembled because of this matter']]) await st.setNote('ezr.10.' + n, t); });
    // 2: a few are offered; one is kept, written, and saved; his screen with the narrator
    await keyWords(10); const tp = await tips(); check(tp.length > 0 && tp.length <= 5 && tp[0] === 'strange wives', '2: offered: ' + tp); await shot('kw-tips');
    // 2a: a tap shows where it stands, with the word marked, and keeps nothing until he says so
    await p.click('.kw-tip'); await p.waitForSelector('.kw-keep'); await shot('kw-look');
    check(!(await words('ezr.10')).length && await p.evaluate(() => { const r = document.querySelector('.kw-panel .ss-right'), v = [...r.querySelectorAll('.vn-verse')]; return /7 verses/.test(r.querySelector('.kw-where').textContent) && v.length === 7 && v.every((x) => /strange wives/i.test([...x.querySelectorAll('.kw-hit')].map((y) => y.textContent).join(' ')) && x.dataset.vkey) && /10:2, 10, 11/.test(r.querySelector('.kw-mine').textContent) && !r.querySelector('textarea') && !/important|matters most|score/i.test(r.textContent); }), '2a: looked at, it is kept already, or its verses are not shown whole with the word marked');
    await p.click('.kw-no'); await p.waitForFunction(() => !document.querySelector('.kw-where')); check(!(await words('ezr.10')).length && (await tips()).length === tp.length, '2a: “Not this one” kept it, or it is no longer offered');
    await p.click('.kw-tip'); await p.click('.kw-keep'); await p.waitForSelector('.kw-text'); await p.waitForTimeout(400); check(await p.evaluate(() => document.activeElement.id === 'kw-text' && /strange wives/.test(document.querySelector('.ss-q').textContent) && /10:2, 10, 11/.test(document.querySelector('.kw-word.is-on').textContent)), '2: the word kept is not open with its verses and the cursor in its box'); await p.keyboard.type('It is the sin itself (Ezra 10:2).'); await p.waitForTimeout(1500); await shot('kw-one');
    let w = await words('ezr.10'); check(w.length === 1 && w[0].text === 'strange wives' && w[0].why === 'It is the sin itself (Ezra 10:2).', '2: not saved: ' + JSON.stringify(w));
    await p.setViewportSize({ width: 1366, height: 599 }); await p.evaluate(() => { document.body.classList.add('narr-on'); document.documentElement.style.setProperty('--narr-h', '64px'); }); await p.waitForTimeout(900); await shot('kw-low');
    const u = await p.evaluate(() => ['.ss-head h2', '.kw-in', '.kw-where', '.bg-t', '.kw-text', '.kw-del', '.ss-nav'].filter((q) => { const r = document.querySelector('.kw-panel ' + q).getBoundingClientRect(), n = document.querySelector('.kw-panel .ss-nav').getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight + 1 || (q !== '.ss-nav' && r.bottom > n.top + 1); })); check(!u.length, '2: on his screen with the narrator, not in sight: ' + u);
    // 2b: five words in all: every one is in sight with no scrolling, and the columns are two shades (he did not see what was cut off)
    const fits = () => p.evaluate(() => { const l = document.querySelector('.kw-list'), a = l.getBoundingClientRect(), n = document.querySelector('.kw-panel .ss-nav').getBoundingClientRect(); return { over: l.scrollHeight - l.clientHeight, cut: [...l.children, ...l.querySelectorAll('.kw-word')].filter((x) => x.getBoundingClientRect().bottom > Math.min(a.bottom, n.top) + 1).map((x) => x.textContent), n: l.querySelectorAll('.kw-word').length, same: getComputedStyle(l).backgroundColor === getComputedStyle(document.querySelector('.kw-panel .ss-right')).backgroundColor, w: document.querySelector('.kw-verses') ? document.querySelector('.kw-verses').clientHeight : 0 }; });
    let ft = await fits(); check(ft.over <= 1 && !ft.cut.length && !ft.same && ft.w > 85, '2b: with one word open: ' + JSON.stringify(ft));
    const only = await words('ezr.10'), was2 = await p.evaluate(async () => (await import('/storage.js')).getKeyWords('ezr.10'));
    await setWords(['of the people of the land', 'separate yourselves from the people', 'great multitude', 'according to the commandment', 'the fierce wrath of our God'].map((t, i) => ({ id: 'f' + i, kind: 'ws', ck: 'ezr.10', text: t, phrase: '', scope: { type: 'chapter' }, why: '', rank: 'key' })));
    await p.click('.kw-in'); await p.fill('.kw-in', 'strange wives'); await p.click('.kw-add button'); await p.waitForFunction(() => document.querySelectorAll('.kw-word').length === 5); await p.waitForTimeout(400); await shot('kw-five'); ft = await fits(); check(ft.over <= 1 && !ft.cut.length, '2b: five long phrases are cut off: ' + JSON.stringify(ft));
    check(await p.evaluate(() => !document.querySelector('.kw-keep') && /remove one first/.test(document.querySelector('.kw-panel .ss-right').textContent)), '2b: a sixth is offered to be kept');
    await p.evaluate(async (l) => (await import('/storage.js')).setKeyWords('ezr.10', l), was2); check(only.length === 1, '2b: more than one word'); await p.fill('.kw-in', 'strange wives'); await p.click('.kw-add button'); await p.waitForSelector('.kw-text'); // kept already: it is opened
    await p.evaluate(() => { document.body.classList.remove('narr-on'); document.documentElement.style.removeProperty('--narr-h'); }); await p.setViewportSize({ width: 1366, height: 768 });
    // 3: another word of his own; one that is not in the chapter is said; the Hebrew and back; removed and put back with its words
    await p.fill('.kw-in', 'camels'); await p.click('.kw-add button'); await p.waitForTimeout(600); check((await words('ezr.10')).length === 1 && await p.evaluate(() => /Not in this chapter/.test(document.querySelector('.kw-where').textContent) && !document.querySelector('.kw-keep')), '3: a word not in the chapter is kept');
    await p.fill('.kw-in', 'trembling'); await p.keyboard.press('Enter'); await p.click('.kw-keep'); await p.waitForFunction(() => /trembling/.test((document.querySelector('.ss-q') || {}).textContent)); await p.waitForTimeout(300); check(await p.evaluate(() => /trembling because of this matter/.test((document.querySelector('.ss-right .kw-verses') || {}).textContent)), '3: the word’s verses are not beside its box'); await p.keyboard.type('They feared.'); await p.click('.kw-word[data-id]:not(.is-on)'); await p.waitForTimeout(700); w = await words('ezr.10'); check(w.length === 2 && w[1].why === 'They feared.' && w[0].why.startsWith('It is the sin'), '3: going to another word at once lost words: ' + JSON.stringify(w));
    await p.click('.kw-heb'); await p.waitForSelector('.il-cell', { timeout: 60000 }); await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('.search-close')].pop().click()); check(await p.evaluate(() => !!document.querySelector('.kw-panel')), '3: closing the Hebrew closed the screen');
    await p.click('.kw-del'); await p.waitForSelector('.kw-undo'); check((await words('ezr.10')).length === 1, '3: Remove it does not remove'); await p.click('.kw-undo'); await p.waitForSelector('.kw-text'); await p.waitForTimeout(500); w = await words('ezr.10'); check(w.length === 2 && w.some((x) => x.why.startsWith('It is the sin')), '3: put back, its words are lost: ' + JSON.stringify(w));
    // 4: five at most; a chapter from before keeps all it has, notes by section too, and opening it changes nothing
    const OLD = Array.from({ length: 7 }, (_, i) => ({ id: 'w' + i, kind: 'ws', text: ['wives', 'trespass', 'people', 'matter', 'priests', 'sons', 'house'][i], stem: ['wive', 'trespa', 'people', 'matter', 'priest', 'son', 'hous'][i], ck: 'ezr.10', scope: { type: 'chapter' }, why: i === 1 ? '' : 'Note ' + i, whyBy: i === 1 ? { A: 'Said in A.', X: 'Said in X.' } : {}, rank: i === 6 ? 'count' : 'key' })); await setWords(OLD); const was = JSON.stringify(await words('ezr.10'));
    await keyWords(10); check(await p.evaluate(() => document.querySelectorAll('.kw-word[data-id]').length === 6 && !document.querySelector('.kw-tip') && /You kept 6/.test(document.querySelector('.tf-status').textContent)), '4: six kept before are not all shown, or more are asked for'); await p.click('.kw-word[data-id="w1"]'); await p.waitForTimeout(600); await shot('kw-old'); check(await p.evaluate(() => /In A: Said in A\./.test(document.querySelector('.kw-others').textContent)), '4: notes written for sections are not shown'); await p.click('.kw-panel .close'); await p.waitForTimeout(600); check(JSON.stringify(await words('ezr.10')) === was, '4: opened and closed, the old words changed');
    // one word, one entry: "house" was only counted: added by hand it becomes a key word, with no second entry
    await setWords(OLD.filter((x) => ['w0', 'w6'].includes(x.id))); await keyWords(10); await p.fill('.kw-in', 'house'); await p.keyboard.press('Enter'); await p.click('.kw-keep'); await p.waitForFunction(() => /house/.test((document.querySelector('.ss-q') || {}).textContent)); w = await words('ezr.10'); check(w.length === 2 && w.find((x) => x.id === 'w6').rank === 'key', '4: a word only counted is kept twice: ' + JSON.stringify(w)); await setWords(OLD);
    // 5: typed and closed at once; Next leads to Check; Ask Claude names the word
    await keyWords(10); await p.click('.kw-word[data-id="w0"]'); await p.waitForTimeout(500); await p.keyboard.type(' More.'); await p.click('.kw-panel .close'); await p.waitForTimeout(700); check((await words('ezr.10'))[0].why === 'Note 0 More.', '5: closed right after typing, the words are lost');
    await keyWords(10); await p.click('.kw-word[data-id="w0"]'); await p.waitForTimeout(1200); await p.evaluate(() => { window.__q = ''; navigator.clipboard.writeText = async (t) => { window.__q = t; }; window.open = () => null; [...document.querySelectorAll('button')].filter((b) => /^💬/.test(b.textContent) && b.getClientRects().length).pop().click(); }); await p.waitForTimeout(500); check(/What does “wives” help/.test(await p.evaluate(() => window.__q)), '5: Ask Claude does not name the word');
    // 6: the long way, and back
    await keyWords(10); await p.click('.kw-all'); check(await p.waitForSelector('.wsg-overlay', { timeout: 20000 }).then(() => true, () => false), '6: the long way does not open'); await p.waitForTimeout(900); await p.locator('.wsg-overlay button', { hasText: 'Back to Key words' }).first().click(); check(await p.waitForSelector('.kw-panel', { timeout: 8000 }).then(() => true, () => false), '6: no way back from the long way');
    // 7: Still to write never asks for key words
    await start(4); await p.evaluate(async () => (await import('/storage.js')).setKeyWords('ezr.4', [])); await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]:not([hidden])').click()); await until(() => !!document.querySelector('#cs-stw-btn'), 15000); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('#cs-stw-btn').click()); await p.waitForSelector('.stw-body .stw-row, .stw-overlay'); await p.waitForTimeout(1200); check(await p.evaluate(() => { const t = document.querySelector('.stw-overlay').innerText; return /Main point/.test(t) && !/none kept yet/.test(t); }), '7: Still to write asks for key words');
    // 8: a phone; a restart
    await p.setViewportSize({ width: 390, height: 760 }); await start(10); await p.evaluate(() => document.querySelector('#sb-steps [data-step="words"]').click()); await p.waitForSelector('.kw-panel'); await p.waitForTimeout(600); await shot('kw-phone'); check(await p.evaluate(() => { const q = document.querySelector('.kw-panel'); return q.scrollWidth <= q.clientWidth + 1; }), '8: runs off the side of a phone');
    await p.fill('.kw-in', 'covenant'); await p.click('.kw-add button'); await p.waitForTimeout(500); await shot('kw-phone2'); check(await p.evaluate(() => { const r = document.querySelector('.kw-where').getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight; }), '8: on a phone, what was looked up is out of sight');
    // 9: with an outline, the sections that have the word are named
    await p.setViewportSize({ width: 1366, height: 768 }); await keyWords(4); await p.fill('.kw-in', 'build'); await p.click('.kw-add button'); await p.waitForTimeout(500); await shot('kw-sect'); check(await p.evaluate(() => /verses, in sections? /.test(document.querySelector('.kw-where').textContent)), '9: the sections that have the word are not named');
    await p.setViewportSize({ width: 1366, height: 768 }); await keyWords(10); await p.click('.kw-word[data-id="w3"]'); await p.waitForTimeout(3800); await p.goto(U); await until(() => !document.getElementById('boot') && !!document.querySelector('.verse'), 60000); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('#sb-back-top').click()); check(await p.waitForFunction(() => { const o = document.querySelector('.kw-overlay'); return o && o._kwWord() === 'w3'; }, null, { timeout: 15000 }).then(() => true, () => false), '8: after a restart, Back does not lead to the word');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Key words:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Key words offers only the few that return in what he wrote, five at most, none is fine, and nothing asks for them');
})().catch((e) => { console.log(e); process.exit(1); });

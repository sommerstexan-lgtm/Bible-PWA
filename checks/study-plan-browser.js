// Check: Step by step (v8.61.0, study-plan.js). The owner's way of studying in his order: the scriptures for it word for word and in sight,
//  what comes next, each count the same as its own screen's, each step opening where there is something to write, words just typed never
//  lost on the way, nothing optional ever asked for, and "finished" when it is. And the verse in a note: tap a word, Interlinear, colors.
//
// Needs Playwright with Chromium. Run:  node checks/study-plan-browser.js   (exit code 1 when wrong)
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
    // 1: the scriptures are there, word for word, and all of the plan is in sight on his screen
    await p.setViewportSize({ width: 1366, height: 768 }); await start(10); await open(); await shot('plan-new');
    const why = await p.evaluate(async () => { const pl = await import('/study-plan.js'), st = await import('/storage.js'), out = [];
      for (const q of pl.WHY) { const [b, c, v] = q.key.split('.'); const bk = await st.getBook(b); const t = bk && bk.chapters.find((x) => +x.number === +c).verses.find((x) => +x.number === +v).text; out.push({ ref: q.ref, ok: !!t && t.includes(q.text), shown: document.querySelector('.sp-why').textContent.includes(q.text) }); } return out; });
    check(why.length === 3 && why.every((w) => w.ok && w.shown), '1: a scripture is not word for word, or not shown: ' + JSON.stringify(why));
    const inSight = await p.evaluate(() => { const r = document.querySelector('.sp-steps').getBoundingClientRect(), q = document.querySelector('.sp-panel').getBoundingClientRect(); return r.bottom <= Math.min(innerHeight, q.bottom) + 1; });
    check(inSight, '1: the steps run off the screen');
    check(await next() === 'outline' && await p.evaluate(() => document.querySelectorAll('.sp-steps li').length === 8 && !document.querySelector('.sp-steps .is-done')), '1: a chapter not begun does not begin with the outline');
    // 2: sections without an outline: said, and the outline opens. Listen: read counts too
    await step('sections'); await p.waitForTimeout(1200); check(await p.evaluate(() => !document.querySelector('.cs-panel') && document.querySelectorAll('body > .overlay').length === 1), '2: sections with no outline does not lead to the outline'); await shot('plan-outline');
    const box = 'body > .overlay textarea'; await p.fill(box, 'A 10:1-4 They weep'); await p.waitForTimeout(700);
    await p.click('#sp-chip .sp-chip-b'); await p.waitForSelector('.sp-panel'); await step('outline'); await p.waitForSelector(box); check(await p.inputValue(box) === 'A 10:1-4 They weep', '2: an outline half typed is lost by going to the steps'); await p.fill(box, ''); await p.waitForTimeout(700);
    await p.click('#sp-chip .sp-chip-b'); await p.waitForSelector('.sp-panel'); check(await p.evaluate(() => document.querySelectorAll('body > .overlay').length === 1), '2: the outline’s window stays under the steps'); await p.click('.sp-read'); await p.waitForTimeout(500);
    check(/read it/.test(await say('listen')) && await p.evaluate(() => !!document.querySelector('.sp-steps [data-sp="listen"]').closest('.is-done')), '2: “I have read it” is not kept');
    // 3: verses: opens the first empty one; the count; the row of steps saves and leaves
    await step('verses'); await p.waitForSelector('.vn-panel #note-text'); await p.waitForTimeout(500);
    check(await p.evaluate(() => /10:1$/.test(document.querySelector('.vn-panel h2').textContent) && document.querySelectorAll('.sp-row-in button').length === 8 && document.querySelector('.sp-row-in').getBoundingClientRect().left > document.querySelector('.vn-panel h2').getBoundingClientRect().right && document.querySelector('.sp-row [aria-current]').dataset.sp === 'verses'), '3: Verses does not open verse 1 with the row of steps');
    await p.keyboard.type('Ezra wept, and the people came.'); await p.click('.vn-nav [data-vn-go="2"]'); await p.waitForFunction(() => /10:2$/.test((document.querySelector('.vn-panel h2') || {}).textContent)); await p.waitForTimeout(400);
    await p.keyboard.type('Shechaniah spoke of hope.'); await shot('plan-verse'); await p.click('.sp-row [data-sp="verses"]'); await p.waitForSelector('.sp-panel'); await p.waitForTimeout(300);
    check(await say('verses') === '2 of 44 verses have a key point' && await p.evaluate(() => !document.querySelector('.vn-panel')), '3: what was just typed is not counted, or its window stays: ' + await say('verses'));
    await step('verses'); await p.waitForSelector('.vn-panel #note-text'); check(await p.evaluate(() => /10:2$/.test(document.querySelector('.vn-panel h2').textContent)), '3: it does not open where he was (step-place-browser.js)'); await p.click('.vn-nav [data-vn-go="3"]'); await p.waitForFunction(() => /10:3$/.test((document.querySelector('.vn-panel h2') || {}).textContent));
    // 4: the verse: a word's meaning, the Interlinear, colors, and back in the note
    await p.waitForTimeout(500);
    const word = await p.evaluate(() => { const el = document.querySelector('.vn-verse'), w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.nodeValue.indexOf('covenant'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 8); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2, w: b.width }; } } });
    await p.mouse.click(word.x + word.w / 2, word.y); await p.waitForSelector('.gl-heb-pop', { timeout: 60000 }); await p.waitForTimeout(1500); await shot('plan-word');
    check(await p.evaluate(() => /Ezra 10:3/.test(document.querySelector('.gl-heb-where').textContent) && /H\d+/.test(document.querySelector('.gl-heb-pop').textContent) && /my key point/.test(document.querySelector('.gl-heb-use').textContent)), '4: the word card is not for this verse, or has no Hebrew, or does not name the note');
    await p.click('.gl-heb-back'); await p.waitForTimeout(300); check(await p.evaluate(() => !!document.querySelector('.vn-panel') && !document.querySelector('.gl-heb-pop')), '4: back from the word, the note is gone');
    await p.click('.vn-il'); await p.waitForSelector('.il-cell', { timeout: 60000 }); await p.waitForTimeout(800); await shot('plan-il'); await p.click('.search-close'); await p.waitForTimeout(300); check(await p.evaluate(() => !!document.querySelector('.vn-panel')), '4: closing the Interlinear closed the note');
    await p.mouse.move(word.x + 1, word.y); await p.mouse.down(); await p.mouse.move(word.x + word.w - 1, word.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(400); await shot('plan-color');
    check(await p.evaluate(() => { const t = document.querySelector('.vn-colors'); return !t.hidden && t.querySelector('b').textContent === 'covenant'; }), '4: words selected do not offer the colors');
    await p.click('.vn-colors [data-color="lblue"]'); await p.waitForTimeout(1200);
    const col = () => p.evaluate(async () => ({ kept: await (await import('/storage.js')).getHighlights('ezr.10.3'), seen: [...document.querySelectorAll('.vn-verse [data-color="lblue"]')].map((x) => x.textContent).join(''), reader: [...document.querySelectorAll('.verse[data-key="ezr.10.3"] [data-color="lblue"]')].map((x) => x.textContent).join('') }));
    let c = await col(); check(c.kept.length === 1 && c.seen === 'covenant' && c.reader.startsWith('covenant'), '4: the color is not kept, or not seen in the note and the reader: ' + JSON.stringify(c));
    await p.mouse.move(word.x + 1, word.y); await p.mouse.down(); await p.mouse.move(word.x + word.w - 1, word.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(400); await p.click('.vn-c-clear'); await p.waitForTimeout(1200); c = await col(); check(!c.kept.length && !c.seen, '4: Clear leaves the color: ' + JSON.stringify(c));
    await p.click('.vn-panel .close'); await p.waitForTimeout(300);
    // 5: the last verse ends the verses
    await p.evaluate(() => document.querySelector('.verse-actions [data-act="note"][data-key="ezr.10.44"]').click()); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400); await p.click('.vn-nav [data-sp="end"]'); await p.waitForSelector('.sp-panel'); await p.waitForTimeout(300);
    check(await p.evaluate(() => !!document.querySelector('.sp-steps [data-sp="verses"]').closest('.is-done')), '5: Verses done is not kept'); await shut();
    // 6: a chapter part written: each step says what its own screen says, and opens where there is something to write
    await start(4); await open(); await shot('plan-part');
    const num = await p.evaluate(async () => { const r = await (await import('/storage.js')).getLiteraryStructureUser('ezr.4'); return { all: r.structure.elements.length, mains: r.structure.elements.filter((e) => String((e.answers || [])[0] || '').trim()).length }; });
    check((await say('sections')).startsWith(num.mains + ' of ' + num.all + ' sections written'), '6: the sections are not counted right: ' + await say('sections') + ' ' + JSON.stringify(num));
    const kept = (await say('words')).match(/\d+/)[0]; await step('words'); await p.waitForSelector('.kw-overlay .kw-word'); await p.waitForTimeout(800);
    const ws = await p.evaluate(() => String(document.querySelectorAll('.kw-word[data-id]').length)); check(ws === kept, '6: Step by step says ' + kept + ' words, Key words shows ' + ws); await shot('plan-words');
    await p.click('#sp-chip .sp-chip-b'); await p.waitForSelector('.sp-panel'); await step('sections'); await p.waitForTimeout(2500); await shot('plan-sections');
    check(await p.evaluate(() => { const a = document.activeElement; if (!a || a.tagName !== 'TEXTAREA') return false; const r = a.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(20, r.height / 2)); return top === a && !document.querySelector('.wsg-overlay:not(.is-minimized)') && !a.value.trim() && a.matches('.ss-text') && !!document.querySelector('.sp-row [data-sp="all"]'); }), '6: Sections does not put the cursor in an empty box with the way back');
    await p.keyboard.type('What happened here, just now.'); await p.click('#sp-chip .sp-chip-b'); await p.waitForSelector('.sp-panel'); await p.waitForTimeout(500);
    check((await say('sections')) !== '' && ((await say('sections')).startsWith((num.mains + 1) + ' of') || num.mains === num.all), '6: a section just written is not counted: ' + await say('sections'));
    for (const [id, sel] of [['check', '.rc-overlay, .rc-panel, .gdc-overlay'], ['teaching', '.tf-overlay'], ['wrap', '.wrap-overlay']]) { await step(id); check(await p.waitForSelector(sel, { timeout: 15000 }).then(() => true, () => false), '6: ' + id + ' does not open'); await p.waitForTimeout(1500); await shot('plan-' + id); await p.click('#sp-chip .sp-chip-b'); await p.waitForSelector('.sp-panel'); await p.waitForTimeout(300); }
    const st = await p.evaluate(async () => { const { stand } = await import('/study-plan.js'), n = { sections: 7, mains: 7, pairs: 3, pairsDone: 0, verses: 44, noted: 14, heard: 1, words: 0, check: null }; return [stand(n).next, stand(Object.assign({}, n, { pairsDone: 3 })).next, stand(Object.assign({}, n, { teaching: true })).next].join(); });
    check(st === 'sections,check,check', '6: pairs not written are passed over, or hold the chapter up: ' + st);
    // 7: finished says so and asks nothing, whatever optional things are open
    await shut(); await p.evaluate(async () => (await import('/storage.js')).setStudySteps('ezr.4', { listened: 1, units: {}, wrapped: new Date().toISOString() })); await start(4); await open(); await shot('plan-done');
    check(await next() === '' && await p.evaluate(() => /Ezra 4 is finished/.test(document.querySelector('.sp-next').textContent)), '7: a finished chapter still asks for something');
    // 8: the sidebar: all eight steps in sight as the app opens, on his screen, with Back and an alarm above them; each opens its step
    await p.setViewportSize({ width: 1366, height: 599 }); await p.evaluate(() => { localStorage.setItem('kjv-back', JSON.stringify({ steps: [{ bookId: 'ezr', chapter: 9, label: 'Ezra 9' }], open: null })); }); await start(4); await p.waitForTimeout(1200);
    await p.evaluate(() => { const c = document.querySelector('.study-sidebar .sb-clock'), d = document.createElement('div'); d.id = 'pill-stand-in'; d.style.height = '34px'; if (c) c.after(d); }); await shot('plan-side');
    const sideSteps = () => p.evaluate(() => { const sb = document.getElementById('study-sidebar'); return { top: sb.scrollTop, back: document.getElementById('sb-back-top').getClientRects().length > 0, all: [...document.querySelectorAll('#sb-steps [data-step]')].map((b) => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b.dataset.step + (r.bottom <= innerHeight && b.contains(t) && r.height >= 32 ? '' : '!'); }).join() }; });
    const ssx = await sideSteps(); check(ssx.back && ssx.all === 'all,outline,listen,verses,sections,words,check,teaching,wrap', '8: a step is not in sight in the sidebar as the app opens: ' + JSON.stringify(ssx));
    for (const [id, sel] of [['verses', '.vn-panel'], ['sections', '.ss-overlay'], ['teaching', '.tf-overlay'], ['sections', '.ss-overlay'], ['wrap', '.wrap-overlay'], ['all', '.sp-overlay']]) { await start(4); await p.click('#sb-steps [data-step="' + id + '"]'); check(await p.waitForSelector(sel, { timeout: 15000 }).then(() => true, () => false), '8: the sidebar’s ' + id + ' does not open'); await p.waitForTimeout(400); }
    await start(10); await p.waitForTimeout(800); check(await p.evaluate(() => /Ezra 10/.test(document.querySelector('.sb-steps-h').textContent) && document.querySelector('#sb-steps .is-next')), '8: the sidebar’s steps are not of the chapter in the reader'); await start(4); await open();
    // 9: a phone
    await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(400); await shot('plan-phone');
    const wide = () => p.evaluate(() => { const q = document.querySelector('body > .overlay .panel'); return q.scrollWidth > q.clientWidth + 1; });
    check(!(await wide()), '9: the steps run off the side of a phone'); await step('verses'); await p.waitForSelector('.vn-panel'); await p.waitForTimeout(400); await shot('plan-phone-note'); check(!(await wide()) && await p.evaluate(() => !!document.querySelector('.sp-all').getClientRects().length), '9: the note runs off a phone, or has no Steps button');
    check(!errs.length, errs[0]);
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Step by step:'); [...new Set(bad)].forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Step by step shows why, what comes next and where each step stands, and opens each step where there is something to write');
})().catch((e) => { console.log(e); process.exit(1); });

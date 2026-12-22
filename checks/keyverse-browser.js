// Check: Key verse answers the app saved over are found and put back (keyverse-check.js, v8.43.4).
//
// Five Ezra chapters as the old fault left them, each with its original kept in a different place:
//  1: the published study (studies/notes/ezra-1.txt)   3: a backup file   4: the app's copy of what was typed
//  5: a General note, one answer kept nowhere, and one lost (empty)        6: good answers: no false alarm
// The check must never open by itself (v8.43.8), keep older backups until settled, and from Backups show the right ones, put them back, undo, and lead to the box and back.
//
// Needs Playwright with Chromium. Run:  node checks/keyverse-browser.js   (exit code 1 when wrong)
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const bad = [];
const check = (cond, wrong) => { if (!cond) bad.push(wrong); };

let chromium;
try { ({ chromium } = require('playwright')); } catch (_) {
  if (bad.length) { console.log('Key verse check broken:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('skipped browser part: Playwright is not installed (npm i playwright && npx playwright install chromium)');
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('ezr'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const SEC = {
      1: ['', 'The Lord stirs up Cyrus in the first year of his reign to fulfil the word spoken by Jeremiah', 'It opens the book and begins where Chronicles stopped', 'Who will answer the call of the king'],
      3: ['', 'The people gather themselves together as one man to Jerusalem in the seventh month', 'It follows the return of all Israel to their cities', 'Will the foundation be laid at last'],
      4: ['', 'The adversaries ask to build with them and are refused by Zerubbabel and Jeshua', 'It answers the shout heard afar off', 'What will the adversaries do next'],
      5: ['', 'Haggai and Zechariah prophesy and the building of the house of God begins again', 'The work that ceased in the last chapter now rises', 'Will the governor beyond the river stop the work'],
      6: ['', 'Darius makes a decree and search is made in the house of the rolls at Babylon', 'It answers the letter Tatnai sent', 'Will the decree of Cyrus be found in time']
    };
    const OWN = { 3: ['Ezra 3:11', 'Before it the altar was set upon his bases for fear was upon them', 'After it the noise of weeping and joy mixed so none could discern', 'Why did the ancient men weep with a loud voice'],
      4: ['Ezra 4:4', 'Typed: before the key the adversaries offered help with a hidden aim', 'Typed: after the key letters were written to stop the building', 'Typed: how long will the work cease at Jerusalem'],
      5: ['Ezra 5:5', 'Noted: before the key the prophets of God were with them helping them', '', 'Noted: what will the search in the treasure house at Babylon show'],
      6: ['Ezra 6:14', 'Darius confirms the decree and orders that the expenses be given from the tribute', 'They keep the dedication and then the passover with joy', 'Who will teach the people the law of the Lord'] };
    await p.evaluate(async ({ SEC, OWN }) => {
      const st = await import('/storage.js');
      const QS = ['What is the key verse in this chapter?', 'What happened before the key?', 'What happened after the key?', 'What is still unresolved?'];
      for (const c of [1, 3, 4, 5, 6]) {
        const answers = SEC[c].concat(['It shows that God keeps his word in chapter ' + c]);
        await st.saveLiteraryStructure('ezr.' + c, 'A 1-2 x\nX 3-4 y\nA′ 5-6 z', { type: 'concentric', center: 'X', v: 3, elements: [
          // Ezra 4's section was edited a little after the fault saved it over the answer.
          { label: 'A', range: '1-2', note: 'x', answers: c === 4 ? answers.map((x) => x.replace('are refused', 'they are refused')) : answers },
          { label: 'X', range: '3-4', note: 'y', answers: [] }, { label: 'A′', range: '5-6', note: 'z', answers: [] }], groups: [{ labels: ['A', 'A′'], answers: [] }] });
        const now = c === 6 ? OWN[6] : c === 1 ? ['Ezra 1:5'].concat(SEC[1].slice(1)) : c === 5 ? [OWN[5][0], SEC[5][1], SEC[5][2], ''] : [OWN[c][0]].concat(SEC[c].slice(1));
        await st.saveSummaryNote({ kind: 'chapter', title: 'Ezra ' + c, ref: 'Ezra ' + c, answers: now, text: QS.map((q, i) => 'Ezra ' + c + ' — ' + q + (now[i] ? '\n' + now[i] : '')).join('\n\n') });
      }
      const d = {};
      [1, 2, 3].forEach((i) => { d['v3|ezr.4|Chapter study · Ezra 4|#cs-body|' + '|' + '|cs-answer.sn-answer|i=' + i + '|0'] = { t: OWN[4][i], at: Date.now() - 5000, closed: 1 }; });
      d['v3|ezr.4|Chapter study · Ezra 4|sect=el-0|||cs-answer.cs-struct-answer.sn-answer|ei=0&kind=el&pi=0|0'] = { t: 'A section box draft is never offered here', at: Date.now(), closed: 1 };
      localStorage.setItem('kjv-drafts', JSON.stringify(d));
      await st.saveGeneralNote({ title: 'Ezra 5 — The eye of their God', text: '## Overview\nKey verse — Ezra 5:5\n\nBefore the key — ' + OWN[5][1] + '\n\nStill unresolved — ' + OWN[5][3] + '\n\n## The story\nA — x', category: 'General' });
      await st.saveLastPosition({ bookId: 'ezr', chapter: 6 });
    }, { SEC, OWN });
    const answers = (c) => p.evaluate(async (c) => { const st = await import('/storage.js'); const n = (await st.getAllSummaryNotes()).filter((x) => x.title === 'Ezra ' + c); return n.length === 1 ? { a: n[0].answers, t: n[0].text } : { a: ['notes: ' + n.length], t: '' }; }, c);
    await p.goto(U);
    check(await until(() => /5 chapters outlined/.test((document.getElementById('boot-steps') || {}).textContent || ''), 30000), 'the opening screen did not check the writing');
    check(await until(() => !document.getElementById('boot'), 30000), 'the opening screen did not close');
    await p.waitForTimeout(4000);
    check(!(await p.evaluate(() => document.querySelector('.kvc-overlay'))), 'the check opened by itself over the chapter');

    // A backup folder (the browser's private one) with 10 older automatic backups: "Back up now" removes none yet.
    await p.evaluate(async () => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('bk', { create: true });
      for (let i = 1; i <= 10; i++) { const w = await (await dir.getFileHandle('kjv-study-autobackup-2020-01-' + String(i).padStart(2, '0') + '.json', { create: true })).createWritable(); await w.write('{"summaryNotes":[],"literaryStructures":[]}'); await w.close(); }
      const db = await new Promise((res, rej) => { const r = indexedDB.open('kjv-backup', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      await new Promise((res, rej) => { const r = db.transaction('h', 'readwrite').objectStore('h').put(dir, 'dir'); r.onsuccess = res; r.onerror = () => rej(r.error); });
      db.close();
    });
    const backups = () => p.evaluate(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('bk'); let n = 0; for await (const e of dir.keys()) if (e) n++; return n; });
    const openBackups = async () => { await p.evaluate(() => document.querySelector('[data-sb="export"]').click()); await p.locator('.bk-now').waitFor(); };
    const backUp = async () => { await p.locator('.bk-now').click(); await until(() => /Backed up to/.test((document.querySelector('.bk-msg') || {}).textContent || '')); await p.waitForTimeout(500); };
    await openBackups(); await backUp();
    check(await backups() === 11, 'with answers still to put back, 11 backups should be kept, and there are ' + await backups());
    await p.locator('.bk-kvc').click();
    check(await until(() => !!document.querySelector('.kvc-card'), 30000), 'the check did not open from Backups');
    const cards = () => p.evaluate(() => [...document.querySelectorAll('.kvc-card')].map((c) => c.querySelector('h3').textContent + (c.querySelector('.kvc-put') ? ' ✓' : ' ?')).sort().join('; '));
    const N = ['Key verse', 'Before the key', 'After the key', 'Still unresolved'];
    const want1 = [];
    [1, 4].forEach((c) => [1, 2, 3].forEach((i) => want1.push('Ezra ' + c + ' · ' + N[i] + ' ✓')));
    [1, 2, 3].forEach((i) => want1.push('Ezra 3 · ' + N[i] + ' ?'));
    want1.push('Ezra 5 · Before the key ✓', 'Ezra 5 · After the key ?', 'Ezra 5 · Still unresolved ✓');
    check(await cards() === want1.sort().join('; '), 'the check should list ' + want1.join('; ') + ' and lists ' + await cards());
    check(!/section box draft/.test(await p.evaluate(() => document.body.innerText)), 'a section box\'s draft is offered as a Key verse answer');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/kvc-1.png' });

    // Put all back.
    await p.locator('.kvc-all').click(); await until(() => !document.querySelector('.kvc-all'), 8000); await p.waitForTimeout(500);
    const a4 = await answers(4), a5 = await answers(5), a1 = await answers(1);
    check(a4.a.join('|') === OWN[4].join('|') && a4.t.includes(OWN[4][2]) && !a4.t.includes(SEC[4][1]), 'Ezra 4 was not put back from what was typed: ' + a4.a.join(' | '));
    check(a5.a[1] === OWN[5][1] && a5.a[2] === SEC[5][2] && a5.a[3] === OWN[5][3], 'Ezra 5 was not put back from its General note: ' + a5.a.join(' | '));
    check(/^In Ezra 1:1–4, God stirs up/.test(a1.a[1]) && /^Two possible things/.test(a1.a[3]), 'Ezra 1 was not put back from the published study: ' + a1.a.join(' | '));

    // Undo one, and put it back again.
    const undo = p.locator('.kvc-done', { hasText: 'Ezra 4 · Before the key' }).locator('.kvc-undo');
    await undo.click(); await until(() => [...document.querySelectorAll('.kvc-card h3')].some((h) => /Ezra 4/.test(h.textContent)), 8000);
    check((await answers(4)).a[1] === SEC[4][1], 'Undo did not bring back what was there');
    await p.locator('.kvc-card', { hasText: 'Ezra 4' }).locator('.kvc-put').first().click(); await p.waitForTimeout(800);
    check((await answers(4)).a[1] === OWN[4][1], 'Put this back did not work after Undo');

    // A backup made before the fault gives Ezra 3.
    await p.locator('.kvc-file input').setInputFiles({ name: 'kjv-study-backup-2026-12-19.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'kjv-study-backup', exportedAt: '2026-12-19T12:00:00.000Z', summaryNotes: [{ kind: 'chapter', title: 'Ezra 3', answers: OWN[3], updatedAt: '2026-12-19T11:00:00.000Z' }], literaryStructures: [] })) });
    await until(() => document.querySelectorAll('.kvc-card .kvc-put').length === 3, 8000);
    await p.locator('.kvc-all').click(); await until(() => document.querySelectorAll('.kvc-card').length === 1, 8000);
    check((await answers(3)).a.join('|') === OWN[3].join('|'), 'Ezra 3 was not put back from the backup file: ' + (await answers(3)).a.join(' | '));

    // Kept nowhere: Write it again leads to that box, and back to a check that is clean.
    await p.locator('.kvc-write').click();
    check(await until(() => { const a = document.activeElement; return !!(a && a.matches('textarea.cs-answer[data-i="2"]:not(.cs-struct-answer)') && /Ezra 5/.test(document.querySelector('.cs-panel .search-title').textContent)); }, 15000), 'Write it again did not open Ezra 5\'s After the key box');
    await p.waitForTimeout(500);
    await p.keyboard.press('Control+A'); await p.keyboard.type('Written again: the elders answer that they are the servants of the God of heaven');
    const backBtn = p.locator('button:visible', { hasText: 'Back to Key verse check' });
    check(await backBtn.count() === 1, 'the box has ' + await backBtn.count() + ' "Back to Key verse check" buttons, not one');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/kvc-2.png' });
    if (await backBtn.count()) await backBtn.first().click();
    check(await until(() => /All put right/.test((document.querySelector('.kvc-body') || {}).innerText || ''), 10000), 'after writing it, the check is not clean');
    check(/^Written again/.test((await answers(5)).a[2]), 'what was written again was not saved: ' + (await answers(5)).a.join(' | '));
    check(await until(() => /Ezra 6$/.test(document.getElementById('header-title').textContent.trim()), 8000), 'after Write it again in Ezra 5, the reader was not put back on Ezra 6');
    check(!(await p.evaluate(() => document.querySelector('.cs-panel'))), 'Chapter study, closed before, was left open on Ezra 5');
    check((await answers(6)).a.join('|') === OWN[6].join('|'), 'Ezra 6, which was good, was changed');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/kvc-3.png' });

    // Done: it does not open by itself again.
    await p.goto(U); await p.waitForTimeout(12000);
    check(await p.evaluate(() => /Ezra 6$/.test(document.getElementById('header-title').textContent.trim())), 'the app did not reopen on Ezra 6 after the check');
    check(!(await p.evaluate(() => document.querySelector('.kvc-overlay'))), 'the check opened again after everything was put right');

    await openBackups(); await backUp();
    check(await backups() === 7, 'once everything is put right, the 7 newest backups should be kept, and there are ' + await backups());

    // Settled without ever opening the check: a quiet look finds no damage, so backups do not pile up.
    await p.evaluate(async () => { localStorage.removeItem('kjv-backup-kvcheck'); const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('bk'); await (await dir.getFileHandle('kjv-study-autobackup-2019-01-01.json', { create: true })).createWritable().then((w) => w.close()); });
    await backUp();
    check(await backups() === 7, 'with no damage left, old backups are not removed: ' + await backups());

    check(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
  } catch (e) {
    bad.push('the check itself failed: ' + e.message.split('\n').slice(0, 4).join(' '));
  } finally {
    await browser.close();
    server.close();
  }
  if (bad.length) {
    console.log('Key verse check broken:');
    bad.forEach((b) => console.log('  ' + b));
    process.exit(1);
  }
  console.log('ok: overwritten and lost Key verse answers are found and put back from drafts, backups, General notes and the published study; good ones are left alone');
})();

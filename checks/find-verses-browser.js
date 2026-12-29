// Check: 🔎 Find verses, in the app (v8.50.0).
//  1. Nothing shows above the title of a window that scrolls: every kind of window with a title that stays put is made and scrolled.
//  2. In Teaching point: the button is there; commentary finds the verses that quote the chapter; ✍️ puts references where the cursor was,
//     in one pair of brackets, and they are saved; a typed reference from another book goes in; one that is not a verse says so.
//  3. An AI's answer pasted there shows its verses. The button is not over what you write, on a computer or a phone.
//
// Needs Playwright with Chromium. Run:  node checks/find-verses-browser.js   (exit code 1 when wrong)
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
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 565 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('kjv-backup-kvcheck', 'off'); localStorage.setItem('kjv-cs-face', 'full'); } catch (_) {} }); // its own check: keyverse-browser.js
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
    await p.goto(U); await p.waitForTimeout(2000);
    const load = p.locator('text=Load missing books');
    if (await load.count()) await load.first().click();
    await until(async () => { const st = await import('/storage.js'); const b = await st.getBook('isa'); return !!(b && b.chapters && b.chapters.length > 3); }, 90000);
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/fv-' + n + '.png' }); };
    // The Teaching point needs a chapter with sections: a small outline of Isaiah 53.
    const el = (label, range) => ({ label, range, answers: [], text: label + ' (' + range + ')' });
    await p.evaluate(async (els) => { const st = await import('/storage.js'); await st.saveLiteraryStructure('isa.53', els.map((e) => e.label + ' (53:' + e.range + ') part ' + e.label).join('\n'), { center: 'B', elements: els }); }, [el('A', '1-3'), el('B', '4-6'), el("A'", '7-12')]);
    const ready = () => until(() => !document.getElementById('boot') && !!document.getElementById('sb-back-top'), 30000);
    for (let i = 0; i < 4; i++) { // the first load of the books saves its own place: set it until it holds
      await p.evaluate(async () => { const st = await import('/storage.js'); await st.saveLastPosition({ bookId: 'isa', chapter: 53 }); });
      await p.goto(U); await ready(); await p.waitForTimeout(500);
      if (await p.evaluate(() => /Isaiah 53$/.test(document.getElementById('header-title').textContent.trim()))) break;
    }
    // 1
    const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8') + fs.readFileSync(path.join(root, 'find-verses-view.js'), 'utf8');
    const kinds = [...new Set([...app.matchAll(/class="((?:panel|modal)(?: [\w -]+)?)"[^<>]*(?:\$\{[^}]*\}[^<>]*)*>(?:['\s+]|\n)*<div class="((?:search|research|context)-header)"/g)].map((m) => m[1] + '|' + m[2]))];
    check(kinds.length >= 12, '1: the windows could not be read from app.js: ' + kinds.length);
    for (const k of kinds) {
      const over = await p.evaluate(async (k) => {
        const [cls, head] = k.split('|');
        const o = document.createElement('div'); o.className = 'overlay'; o.style.zIndex = 99999;
        o.innerHTML = '<div class="' + cls + '"><div class="' + head + '">Title</div><div class="chk-long">' + '<button type="button" style="display:block;width:100%;height:40px;margin:0">x</button>'.repeat(60) + '</div></div>';
        document.body.appendChild(o);
        const pn = o.firstChild, h = pn.firstChild;
        pn.scrollTop = 333;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const a = pn.getBoundingClientRect(), b = h.getBoundingClientRect(), out = [];
        for (let y = a.top + 3; y < b.top; y += 2) for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) { h.style.pointerEvents = 'auto'; const s = document.createElement('style'); s.textContent = '.' + head + '::before{pointer-events:auto!important}'; document.head.appendChild(s); const el = document.elementFromPoint(a.left + a.width * f, y); s.remove(); if (el && el.closest('.chk-long')) out.push(Math.round(y - a.top)); }
        o.remove();
        return pn.scrollTop >= 0 ? out.length : 0;
      }, k);
      check(!over, '1: what is scrolled past shows above the title of a window: ' + k);
    }
    // 2
    await p.evaluate(() => document.querySelector('.sb-tool[data-sb="chapter-study"]:not([hidden])').click());
    await until(() => !!document.querySelector('#cs-tp-btn')); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#cs-tp-btn').click()); await until(() => !!document.querySelector('.tf-full'), 10000); await p.evaluate(() => document.querySelector('.tf-full').click());
    await until(() => !!document.querySelector('.tp-text'));
    const tp = p.locator('.tp-text').first(), W = 'He was burdened with all the sins of his people as they turned away from him, an offering for them and those that believe in him.';
    await tp.click(); await tp.fill(W); await p.waitForTimeout(700); await shot('box');
    const open = async () => { await tp.click(); await p.keyboard.press('Control+End'); await p.waitForTimeout(500); await p.locator('.fv-float').click({ timeout: 5000 }); await until(() => !!document.querySelector('.fv-pop')); };
    const done = () => until(() => { const o = document.querySelector('.fv-out'); return !!o && !!o.querySelector('h3, .fv-note') && !/Looking/.test(o.textContent); }, 30000);
    const put = (r, how) => p.evaluate(([r, how]) => { const b = [...document.querySelectorAll('.fv-out button[data-fv="' + how + '"]')].find((x) => x.dataset.r === r); if (b) b.click(); return !!b; }, [r, how]);
    const find = async (t) => { await p.locator('#fv-in').fill(t); await p.locator('.fv-go').click(); await done(); };
    const val = () => tp.inputValue();
    await open(); await done(); await shot('found');
    check(await p.evaluate(() => { const b = document.querySelector('.fv-out li').getBoundingClientRect(); return b.top > 0 && b.top < innerHeight - 120; }), '2: the first verse found is not in sight');
    for (const r of ['John 12:38', 'Acts 8:32', 'Romans 10:16', '1 Peter 2:24', 'Isaiah 53:11']) check(await p.evaluate((r) => !!document.querySelector('.fv-out button[data-r="' + r + '"]'), r), '2: ' + r + ' is not found');
    check(await put('1 Peter 2:24', 'ref') && (await val()) === W.slice(0, -1) + ' (1 Peter 2:24).', '2: the reference is not at the cursor: ' + await val());
    await find('Acts 10:43'); await shot('typed');
    check(/remission of sins/.test(await p.locator('.fv-out').innerText()), '2: a typed reference does not show its verse');
    await put('Acts 10:43', 'ref');
    check((await val()).endsWith('(1 Peter 2:24; Acts 10:43).') , '2: two references are not in one pair of brackets: ' + await val());
    await find('Acts 99:1'); check(/not a verse in the KJV/.test(await p.locator('.fv-out').innerText()), '2: a verse that is not there is not said to be');
    await find('Jn 3:16; 1 cor 15:3-4'); check((await p.locator('.fv-out button[data-fv="ref"]').count()) === 2, '2: short names are not read');
    // 3
    await find('Here is what I found.\nActs 8:32-35 quotes it directly, and Romans 4:25 shares the idea of being delivered.\nMatthew 99:9 fits as well.');
    const ai = await p.locator('.fv-out').innerText();
    check(/Acts 8:32–35[\s\S]*preached unto him Jesus/.test(ai) && /Romans 4:25[\s\S]*raised again/.test(ai) && /Matthew 99:9 is not a verse/.test(ai), '3: the verses of a pasted answer are not shown: ' + ai.slice(0, 200));
    await p.evaluate(() => { document.querySelector('.fv-pop .search-body').scrollTop = 200; }); await shot('scrolled');
    await p.locator('.fv-pop .search-close').click(); await p.waitForTimeout(600);
    check(await p.evaluate(() => { const t = document.activeElement; return t.matches('.tp-text') && /Acts 10:43\)\.$/.test(t.value.slice(0, t.selectionEnd)); }), '3: closed, the cursor is not after what went in');
    const before = await val();
    for (const [w, h] of [[1366, 565], [390, 760]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await tp.click(); await p.waitForTimeout(700); await shot('w' + w);
      const r = await p.evaluate(() => { const q = (s) => { const x = document.querySelector(s); const b = x.getBoundingClientRect(); return x.hidden ? null : [b.left, b.top, b.right, b.bottom]; }; return { f: q('.fv-float'), c: q('.wc-float'), t: q('.tp-text'), p: q('.tp-panel'), mini: document.querySelector('.fv-float').classList.contains('wc-mini') }; });
      check(r.f && r.c && r.f[0] >= r.p[0] && r.f[2] <= r.c[0] + 1, '3: at ' + w + ' the two buttons are not side by side in the window: ' + JSON.stringify(r));
      check(!r.f || r.mini || r.f[1] >= r.t[3] || r.f[3] <= r.t[1], '3: at ' + w + ' Find verses is over what you write');
    }
    await p.setViewportSize({ width: 1366, height: 700 });
    await p.reload(); await ready(); await p.waitForTimeout(500);
    await p.evaluate(() => { const o = document.querySelector('#cs-tp-btn'); if (!o) document.querySelector('.sb-tool[data-sb="chapter-study"]:not([hidden])').click(); });
    await until(() => !!document.querySelector('#cs-tp-btn')); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('#cs-tp-btn').click()); await until(() => !!document.querySelector('.tf-full'), 10000); await p.evaluate(() => document.querySelector('.tf-full').click()); await until(() => !!document.querySelector('.tp-panel')); await p.waitForTimeout(600);
    const kept = await p.evaluate(() => { const o = document.querySelector('.tp-panel'); return o.innerText + [...o.querySelectorAll('textarea')].map((t) => t.value).join(' '); });
    check(before.length > 100 && kept.replace(/\s+/g, ' ').includes('(1 Peter 2:24; Acts 10:43).'), '3: what was put in is not saved: ' + kept.slice(0, 300));
    // 4. From the sidebar, no note open: a subject in plain words, its topic first; + Collect and Open; there again when opened again.
    await p.reload(); await ready(); await p.waitForTimeout(500);
    const side = () => p.evaluate(() => document.querySelector('.sb-tool[data-sb="find-verses"]:not([hidden])').click());
    await side(); await until(() => !!document.querySelector('.fv-pop')); await shot('side');
    await find("prayer for those you don't know"); await shot('subject');
    const sub = await p.locator('.fv-out').innerText();
    check(/^Topic: Prayer, Intercessory/.test(sub) && /1 Timothy 2:1/.test(sub) && /John 17:20[\s\S]*The topic gives John 17:9–24/.test(sub) && !/quotes or repeats/.test(sub), '4: the subject is not found, topic first: ' + sub.slice(0, 200));
    check(!(await p.locator('.fv-out button[data-fv="ref"]').count()), '4: offers to put a verse in a box when there is none');
    await p.locator('.fv-out .collect-btn[data-ref="1 Timothy 2:1"]').first().click(); await p.waitForTimeout(500);
    check((await p.evaluate(() => localStorage.getItem('kjv-collected-verses'))) === '["1ti.2.1"]', '4: + Collect does not keep the verse');
    await p.locator('.fv-out button[data-fv="open"][data-k="1ti.2.1"]').first().click();
    check(await until(() => /1 Timothy 2$/.test(document.getElementById('header-title').textContent.trim()) && !document.querySelector('.fv-pop')), '4: Open does not go to the verse');
    check(await p.evaluate(() => { const b = document.getElementById('sb-back-top'); if (!b.getClientRects().length) return false; b.click(); return true; }) && await until(() => /Isaiah 53$/.test(document.getElementById('header-title').textContent.trim())), '4: Back does not lead to where you were');
    await p.waitForTimeout(1500); await p.evaluate(() => { document.querySelectorAll('body > .overlay').forEach((o) => { const x = o.querySelector('.close, .search-close'); if (x) x.click(); }); });
    await side(); await done(); check(/1 Timothy 2:1/.test(await p.locator('.fv-out').innerText()), '4: what you looked for is not there again');
    check(!errs.length, 'page errors: ' + errs.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (bad.length) { console.log('Find verses:'); bad.forEach((b) => console.log('  ' + b)); process.exit(1); }
  console.log('ok: Find verses works from your own words, a reference or an AI answer, and puts verses where the cursor was; a subject is found from the sidebar; nothing shows above a window title');
})().catch((e) => { console.error(e); process.exit(1); });

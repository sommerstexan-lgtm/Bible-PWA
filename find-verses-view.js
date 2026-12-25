// The 🔎 Find verses window (v8.50.0): what you wrote goes in, the scripture for it comes out, each verse with a button that puts it in
// your box. find-verses.js does the looking. Opened by 🔎 Find verses at the corner of every writing box and under a General note.
// Guarded by checks/find-verses-browser.js.
import { thoughts, verseFinder, topicsFor, askPrompt } from './find-verses.js';

let finder = null; // built once, from the whole KJV
let lastAsked = ''; // what was looked for from the sidebar: there again when it is opened again
/** Puts text where the cursor was. A reference after another in brackets joins it: (Isaiah 53:5; Acts 10:43). Returns the new cursor. */
export function putAt(value, at, ref, words) {
  const before = value.slice(0, at), after = value.slice(at);
  if (!words) {
    const open = /^([\s\S]*\([^()]*\d+:\d+[^()]*)\)([.!?]?)$/.exec(before);
    if (open) { const t = open[1] + '; ' + ref + ')' + open[2]; return { value: t + after, at: t.length }; }
  }
  const text = words ? ref + ' “' + words + '”' : '(' + ref + ')';
  // before a full stop, not after it: "… for them (Acts 10:43)."
  const stop = !words && /[.!?]$/.test(before) && !after.trim() ? before.slice(-1) : '';
  const b = stop ? before.slice(0, -1) : before;
  const t = (b && !/\s$/.test(b) ? b + ' ' : b) + text + stop;
  return { value: t + (after && !/^[\s.,;:!?)]/.test(after) ? ' ' : '') + after, at: t.length };
}

/** ta: the box you are writing in, or null (from the sidebar: nothing to put a verse in, so each is collected or opened). */
export async function openFindVerses(ta, d) {
  const { esc, ref } = d;
  document.querySelectorAll('.fv-pop').forEach((o) => d.closeOverlay(o));
  const sel = !ta ? '' : ta.value.slice(ta.selectionStart, ta.selectionEnd).trim();
  let at = !ta ? 0 : ta.selectionEnd == null ? ta.value.length : ta.selectionEnd, put = false;
  const where = ta ? d.where(ta) : null; // { bookId, chapter, name, keys, text } of the chapter the box is about
  const ov = d.showOverlay('<div class="panel search-panel fv-panel"><div class="search-header"><div class="search-header-top"><h2 class="search-title">🔎 Find verses</h2>' +
    '<button type="button" class="close search-close" aria-label="Close">×</button></div></div><div class="search-body">' +
    '<label class="fv-label" for="fv-in">' + (ta ? 'What you wrote, a subject, or a verse to put in (Acts 10:43)' : 'A subject, a question, or your own words') + '</label>' +
    '<textarea id="fv-in" class="fv-in" rows="2" data-nospell data-nodraft data-rc="off" placeholder="prayer for those you don’t know"></textarea>' +
    '<div class="fv-row"><button type="button" class="fv-go">🔎 Find</button><button type="button" class="fv-ask" title="Copies your writing and the chapter, with what to look for, to paste into any AI">📋 Copy to ask an AI</button></div>' +
    '<p class="fv-where"></p><div class="fv-out" aria-live="polite"></div></div></div>');
  ov.classList.add('fv-pop');
  if (ta) ov.style.zIndex = '10080'; // above the one-box writer and Word study, as 🔎 Find this phrase
  const $ = (q) => ov.querySelector(q), inp = $('#fv-in'), out = $('.fv-out');
  const mine = inp.value = ta ? sel || ta.value.trim() : lastAsked;
  const say = () => {
    if (!ta) { $('.fv-where').textContent = '+ Collect keeps a verse to put in a note later. Open goes to it in its chapter.'; return; }
    const b = ta.value.slice(0, at).replace(/\s+/g, ' ').trim();
    $('.fv-where').textContent = '✍️ puts a verse in your box, ' + (b ? 'after “' + (b.length > 40 ? '…' + b.slice(-40).replace(/^\S*\s/, ' ') : b) + '”' : 'at the start');
  };
  say();
  const close = () => { d.closeOverlay(ov); if (ta && ta.isConnected) { try { ta.focus({ preventScroll: true }); if (put) ta.setSelectionRange(at, at); } catch (_) {} } };
  $('.search-close').onclick = close;
  ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  const marked = (t, spans) => { let h = '', a = 0; (spans || []).forEach(([x, y]) => { h += esc(t.slice(a, x)) + '<mark>' + esc(t.slice(x, y)) + '</mark>'; a = y; }); return h + esc(t.slice(a)); };
  const item = (keys, label, html, why) => '<li><b>' + esc(label) + '</b> ' + html + (why ? '<span class="fv-why">' + esc(why) + '</span>' : '') +
    '<span class="fv-btns">' + (ta ? '<button type="button" data-fv="ref" data-k="' + esc(keys.join('|')) + '" data-r="' + esc(label) + '">✍️ Reference</button>' +
    '<button type="button" data-fv="words" data-k="' + esc(keys.join('|')) + '" data-r="' + esc(label) + '">✍️ With the verse</button>'
      : '<button type="button" class="collect-btn" data-ref="' + esc(label) + '">+ Collect</button><button type="button" data-fv="open" data-k="' + esc(keys[0]) + '">Open</button>') + '</span></li>';
  const list = (items, more) => '<ul class="fv-list">' + items.slice(0, more).join('') + '</ul>' + (items.length > more ? '<details class="fv-more"><summary>' + (items.length - more) + ' more</summary><ul class="fv-list">' + items.slice(more).join('') + '</ul></details>' : '');
  const KIND = { same: 'Has the words of ', says: 'It says Scripture is fulfilled here. The cross-references tie it to ', near: 'Shares its words with ' };

  // The topics a subject is found under, each with its verses: those with your words first, neighbors as one passage.
  const topicHtml = async (text, own) => {
    let html = '';
    for (const t of topicsFor(text, await d.topics(), own ? 2 : 3)) {
      const near = new Map(thoughts(text).flatMap((p) => finder.find(p, { limit: 400 })).map((x) => [x.key, x.score]));
      const runs = d.runs(t.refs).map((k, i) => ({ k, i, s: Math.max(0, ...k.keys.map((x) => near.get(x) || 0)) })).sort((a, b) => b.s - a.s || a.i - b.i);
      const items = [];
      for (const { k, s } of runs) {
        // A long passage: its verse with the most of your words, and the passage named.
        const top = s && k.keys.length > 3 ? k.keys.find((x) => near.get(x) === s) : '';
        if (top) { items.push(item([top], ref(top), esc(await d.textOf(top) || ''), 'The topic gives ' + d.label(k))); continue; }
        const ts = []; for (const x of k.keys) ts.push(await d.textOf(x) || ''); const all = ts.join(' ').trim(); if (all) items.push(item(k.keys, d.label(k), esc(all.length > 420 ? all.slice(0, 420).replace(/\s\S*$/, '') + ' …' : all)));
      }
      if (items.length) html += '<h3 class="fv-topic">Topic: ' + esc(t.name) + '</h3>' + list(items, 4);
    }
    return html;
  };

  let turn = 0;
  const run = async () => {
    const text = inp.value.trim(), n = ++turn, own = !!ta && text === mine; // your own writing, or something you ask
    if (!ta) lastAsked = text;
    if (!text) { out.innerHTML = '<p class="fv-note">Write something above, then tap Find.</p>'; return; }
    out.innerHTML = '<p class="fv-note">Looking through the KJV…</p>';
    await new Promise((r) => setTimeout(r, 30)); // let that show
    try {
      let html = '';
      // Verses named in it: what you typed to put in, or an AI's answer pasted here. The words shown are the KJV's.
      const named = [], seen = new Set();
      const parts0 = text.split(/[;\n]+/).map((x) => x.trim()).filter(Boolean);
      const only = /[A-Za-z]/.test(parts0[0]) && parts0.every((x) => /^(?:[1-3]\s*)?[A-Za-z. ]{0,18}\s*\d+(?::[\d\s,–-]+)?$/.test(x)); // nothing but references
      const refs = only ? parts0 : d.refsIn(text);
      for (const r of refs.slice(0, 60)) {
        const keys = await d.readRefs(r);
        for (const k of d.runs(keys)) {
          const label = d.label(k);
          if (seen.has(label)) continue;
          seen.add(label);
          const ts = []; for (const x of k.keys.slice(0, 12)) ts.push(await d.textOf(x) || '');
          named.push(item(k.keys, label, esc(ts.join(' ')) + (k.keys.length > 12 ? ' …' : '')));
        }
        if (!keys.length && r.trim()) named.push('<li class="fv-bad"><b>' + esc(r.trim()) + '</b> is not a verse in the KJV.</li>');
      }
      const verses = named.length ? '<h3>' + (only ? (named.length > 1 ? 'The verses' : 'The verse') : 'Verses named in it, as the KJV has them') + '</h3>' + list(named, 12) : '';
      if (only || (text !== mine && named.length > 2)) html = verses || '<p class="fv-note">No verse was found.</p>'; // an AI's answer: its verses are what you want
      else {
        if (!finder) finder = verseFinder(await d.allVerses());
        const tied = new Map();
        for (const k of own && where ? where.keys : []) for (const t of await d.tiedTo(k)) if (!tied.has(t)) tied.set(t, k);
        if (n !== turn || !ov.isConnected) return;
        const here = new Set(own && where ? where.keys : []);
        if (own && where) {
          const q = finder.quotedElsewhere(where.keys, tied).slice(0, 30);
          html += '<h3>Where Scripture quotes or repeats ' + esc(where.name) + '</h3>' + (q.length ? list(q.map((x) => item([x.key], ref(x.key), marked(x.text, x.spans), KIND[x.kind] + ref(x.from))), 6) : '<p class="fv-note">No verse was found with its words.</p>');
        }
        const topics = await topicHtml(text, own);
        if (n !== turn || !ov.isConnected) return;
        html += topics;
        thoughts(text).slice(0, 12).forEach((p) => {
          const got = finder.find(p, { tied, here, limit: 6 });
          html += '<h3 class="fv-said">' + (own ? 'For “' : 'Verses with the words of “') + esc(p) + '”</h3>' + (got.length ? list(got.map((x) => item([x.key], ref(x.key), marked(x.text, x.spans), x.here ? '' : x.tie ? 'Cross-reference of ' + ref(x.tie) : '')), 5)
            : '<p class="fv-note">No verse shares enough of these words. Try it in other words.</p>');
        });
        html += verses;
        html += '<p class="fv-note">These share words with yours, are cross-references, or are listed under a topic (Torrey, 1897). The app cannot tell whether a verse means what you mean: read it before you use it. For that, tap <b>Copy to ask an AI</b>, then paste the answer in the box above and tap Find: each verse it names is shown as the KJV has it.</p>';
      }
      if (n !== turn || !ov.isConnected) return;
      out.innerHTML = html;
      const sc = $('.search-body'); // what was found, in sight without scrolling for it
      sc.scrollTop += out.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8;
    } catch (err) { console.error('Find verses:', err); if (n === turn) out.innerHTML = '<p class="fv-note">The Bible text could not be read. Close this and try again.</p>'; }
  };
  $('.fv-go').onclick = run;
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
  $('.fv-ask').onclick = async () => {
    const ok = await d.copyText(askPrompt({ question: !ta || inp.value.trim() !== mine, writing: inp.value, name: where ? where.name : '', chapter: where ? where.text : '' }));
    d.status(ok ? 'Copied. Paste it into any AI, then paste its answer in the box here and tap Find.' : 'Could not copy.', ok ? 'ok' : 'fail');
  };
  out.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-fv]');
    if (!b) return;
    if (b.dataset.fv === 'open') { d.closeOverlay(ov); d.open(b.dataset.k); return; }
    if (!ta.isConnected) { d.status('The box you were writing in was closed.', 'fail'); return; }
    let words = '';
    if (b.dataset.fv === 'words') { const ts = []; for (const k of b.dataset.k.split('|')) ts.push(await d.textOf(k) || ''); words = ts.join(' ').trim(); }
    const r = putAt(ta.value, Math.min(at, ta.value.length), b.dataset.r, words);
    ta.value = r.value; at = r.at; put = true;
    try { ta.setSelectionRange(at, at); } catch (_) {}
    ta.dispatchEvent(new Event('input', { bubbles: true })); // the box saves itself
    b.textContent = '✓ Put in'; b.disabled = true;
    say();
    d.status('Put in your box: ' + b.dataset.r + '.', 'ok');
  });
  if (inp.value) run(); else inp.focus();
  return ov;
}

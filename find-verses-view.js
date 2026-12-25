// The 🔎 Find verses window (v8.50.0): what you wrote goes in, the scripture for it comes out, each verse with a button that puts it in
// your box. find-verses.js does the looking. Opened by 🔎 Find verses at the corner of every writing box and under a General note.
// Guarded by checks/find-verses-browser.js.
import { thoughts, verseFinder, askPrompt } from './find-verses.js';

let finder = null; // built once, from the whole KJV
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

export async function openFindVerses(ta, d) {
  const { esc, ref } = d;
  document.querySelectorAll('.fv-pop').forEach((o) => d.closeOverlay(o));
  const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd).trim();
  let at = ta.selectionEnd == null ? ta.value.length : ta.selectionEnd, put = false;
  const where = d.where(ta); // { bookId, chapter, name, keys, text } of the chapter the box is about
  const ov = d.showOverlay('<div class="panel search-panel fv-panel"><div class="search-header"><div class="search-header-top"><h2 class="search-title">🔎 Find verses</h2>' +
    '<button type="button" class="close search-close" aria-label="Close">×</button></div></div><div class="search-body">' +
    '<label class="fv-label" for="fv-in">What you wrote, or a verse to put in (Acts 10:43)</label>' +
    '<textarea id="fv-in" class="fv-in" rows="2" data-nospell data-nodraft data-rc="off" placeholder="Your own words, a question, or a reference"></textarea>' +
    '<div class="fv-row"><button type="button" class="fv-go">🔎 Find</button><button type="button" class="fv-ask" title="Copies your writing and the chapter, with what to look for, to paste into any AI">📋 Copy to ask an AI</button></div>' +
    '<p class="fv-where"></p><div class="fv-out" aria-live="polite"></div></div></div>');
  ov.classList.add('fv-pop');
  ov.style.zIndex = '10080'; // above the one-box writer and Word study, as 🔎 Find this phrase
  const $ = (q) => ov.querySelector(q), inp = $('#fv-in'), out = $('.fv-out');
  const mine = inp.value = sel || ta.value.trim();
  const say = () => {
    const b = ta.value.slice(0, at).replace(/\s+/g, ' ').trim();
    $('.fv-where').textContent = '✍️ puts a verse in your box, ' + (b ? 'after “' + (b.length > 40 ? '…' + b.slice(-40).replace(/^\S*\s/, ' ') : b) + '”' : 'at the start');
  };
  say();
  const close = () => { d.closeOverlay(ov); if (ta.isConnected) { try { ta.focus({ preventScroll: true }); if (put) ta.setSelectionRange(at, at); } catch (_) {} } };
  $('.search-close').onclick = close;
  ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  const marked = (t, spans) => { let h = '', a = 0; (spans || []).forEach(([x, y]) => { h += esc(t.slice(a, x)) + '<mark>' + esc(t.slice(x, y)) + '</mark>'; a = y; }); return h + esc(t.slice(a)); };
  const item = (keys, label, html, why) => '<li><b>' + esc(label) + '</b> ' + html + (why ? '<span class="fv-why">' + esc(why) + '</span>' : '') +
    '<span class="fv-btns"><button type="button" data-fv="ref" data-k="' + esc(keys.join('|')) + '" data-r="' + esc(label) + '">✍️ Reference</button>' +
    '<button type="button" data-fv="words" data-k="' + esc(keys.join('|')) + '" data-r="' + esc(label) + '">✍️ With the verse</button></span></li>';
  const list = (items, more) => '<ul class="fv-list">' + items.slice(0, more).join('') + '</ul>' + (items.length > more ? '<details class="fv-more"><summary>' + (items.length - more) + ' more</summary><ul class="fv-list">' + items.slice(more).join('') + '</ul></details>' : '');
  const KIND = { same: 'Has the words of ', says: 'It says Scripture is fulfilled here. The cross-references tie it to ', near: 'Shares its words with ' };

  let turn = 0;
  const run = async () => {
    const text = inp.value.trim(), n = ++turn;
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
        for (const k of where ? where.keys : []) for (const t of await d.tiedTo(k)) if (!tied.has(t)) tied.set(t, k);
        if (n !== turn || !ov.isConnected) return;
        const here = new Set(where ? where.keys : []);
        if (where) {
          const q = finder.quotedElsewhere(where.keys, tied).slice(0, 30);
          html += '<h3>Where Scripture quotes or repeats ' + esc(where.name) + '</h3>' + (q.length ? list(q.map((x) => item([x.key], ref(x.key), marked(x.text, x.spans), KIND[x.kind] + ref(x.from))), 6) : '<p class="fv-note">No verse was found with its words.</p>');
        }
        thoughts(text).slice(0, 12).forEach((p) => {
          const got = finder.find(p, { tied, here, limit: 6 });
          html += '<h3 class="fv-said">For “' + esc(p) + '”</h3>' + (got.length ? list(got.map((x) => item([x.key], ref(x.key), marked(x.text, x.spans), x.here ? '' : x.tie ? 'Cross-reference of ' + ref(x.tie) : '')), 5)
            : '<p class="fv-note">No verse shares enough of these words. Try it in other words.</p>');
        });
        html += verses;
        html += '<p class="fv-note">These share words with yours or are cross-references. The app cannot tell whether a verse means what you mean: read it before you use it. For that, tap <b>Copy to ask an AI</b>, then paste the answer in the box above and tap Find: each verse it names is shown as the KJV has it.</p>';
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
    const ok = await d.copyText(askPrompt({ writing: inp.value, name: where ? where.name : '', chapter: where ? where.text : '' }));
    d.status(ok ? 'Copied. Paste it into any AI, then paste its answer in the box here and tap Find.' : 'Could not copy.', ok ? 'ok' : 'fail');
  };
  out.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-fv]');
    if (!b) return;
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

// His questions underlined in his notes (v8.90.0). He writes a verse's note as questions, each answered by Scripture: who makes up this congregation?
// "all the congregation of them that were come again out of the captivity" (Nehemiah 8:17). "A way to underline … the question would make it actually
// easier to find how scripture answers that part." So the app does it, with nothing to select. The line is only drawn: no letter of a note, no copy of
// it, no color and no cursor changes. Scripture in quotation marks is never underlined, also when the verse asks. Guarded by checks/question-lines.mjs
// (what is a question) and checks/question-lines-browser.js (the line is under its words, in every box).
import { quoteMarks } from './quote-check.js';

const AUX = '(?:is|are|was|were|am|do|does|did|has|have|had|will|would|shall|should|can|could|may|might|must|isn[’\']t|wasn[’\']t|didn[’\']t|doesn[’\']t)';
const LEAD = '(?:(?:and|so|but|then|now|to|about|from|with|by|for|of|in|on|at|unto)\\s+){0,2}';
const WH = '(?:who|whom|whose|what|when|where|why|which|how)';
// A question by how it begins, with no "?" at its end: only right before a quotation, and only where nothing else could be meant. "When the people heard",
// "What God had commanded", "who try to" and "to which" are statements (they stand in whole studies: checks/question-lines.mjs). "?" always makes it sure.
const ASKS = new RegExp('^' + LEAD + '(?:' +
  '(?:what|where|when|why|how)(?:\\s+else)?\\s*[,:—–-]*$|(?:to|about|from|with|by|for|of)\\s+(?:who|whom)\\s*[,:—–-]*$|' + // where "into the street", to who "Ezra"
  '(?:what|where|when|why|how)(?:\\s+(?:else|kind|sort|time|day|place|book|people))?\\s+' + AUX + '\\b|who\\s+(?:is|are|was|were)\\s+\\w+ing\\b|' +
  'how\\s+(?:long|many|much|often|far|old|soon)\\b|what\\s+happen(?:s|ed)\\b)', 'i');
// The same where a sentence begins: there "who" has no one before it to speak of.
const FIRST = new RegExp('^(?:and\\s+|so\\s+)?(?:who|whom|why)\\b', 'i');
const STARTS = new RegExp('^' + LEAD + '(?:' + WH + '|' + AUX + ')\\b', 'i');
const INSIDE = new RegExp('(?<![\\w’\'])' + LEAD + WH + '(?:\\s+\\w+)?\\s+' + AUX + '\\b', 'i');
const REF = /\((?:[1-3] )?(?:[A-Z][A-Za-z]+(?: of [A-Z][a-z]+)? )?(?:\d+:|v+\.? ?)?\d+[a-d]?[\d:;, –-]*[a-d]?\)/g;

/** Where his questions stand in a text: [[start, end]]. */
export function questionsOf(text) {
  const out = [];
  let off = 0;
  for (const line of String(text || '').split('\n')) {
    // Scripture, and the verse named after it, divide his own words into stretches.
    const m = quoteMarks(line), cuts = m.pairs.map(([a, b]) => [a, b, true]);
    m.open.forEach((a) => { const next = m.pairs.map((p) => p[0]).filter((x) => x > a); cuts.push([a, next.length ? Math.min(...next) : line.length, true]); }); // still typing it
    for (const r of line.matchAll(REF)) if (!cuts.some(([a, b]) => r.index >= a && r.index < b)) cuts.push([r.index, r.index + r[0].length, false]);
    cuts.sort((a, b) => a[0] - b[0]);
    let at = 0;
    for (const [a, b, quote] of cuts.concat([[line.length, line.length, false]])) {
      if (a > at) stretch(line.slice(at, a), off + at, quote, !at, out);
      at = Math.max(at, b);
    }
    off += line.length + 1;
  }
  return out;
}
function stretch(s, off, beforeQuote, begins, out) {
  const parts = [...s.matchAll(/[^.?!]*(?:[.?!](?![\s"”’')\]]|$)[^.?!]*)*(?:[.?!]+["”’')\]]*|$)/g)].filter((m) => m[0]);
  parts.forEach((m, i) => {
    const lead = /^[\s,;:)\]—–-]*/.exec(m[0])[0].length;
    let from = m.index + lead, t = m[0].slice(lead).replace(/\s+$/, '');
    if (!/[A-Za-z]/.test(t)) return;
    if (/\?["”’')\]]*$/.test(t)) {
      // "The people made booths why is that important?": from where he begins to ask
      if (!STARTS.test(t)) { const d = [...t.matchAll(/[—:]\s+/g)].map((x) => x.index + x[0].length).find((x) => STARTS.test(t.slice(x))), q = d ? { index: d } : INSIDE.exec(t); if (q) { from += q.index; t = t.slice(q.index); } }
      t = t.replace(/["”’')\]]+$/, '');
    } else if (!(beforeQuote && i === parts.length - 1 && !/^for what\b/i.test(t) && (ASKS.test(t) || (begins || i) && FIRST.test(t) && !/:$/.test(t)))) return;
    else t = t.replace(/[\s,;:—–-]+$/, '');
    if (t) out.push([off + from, off + from + t.length]);
  });
}

// ---------- On the screen ----------
const BOXES = '#note-text, .av-text, .ss-text', SHOWN = '.cp-t';
const layers = new Map(); // box → { el, in, last }
const COPY = ['font', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontKerning', 'fontFeatureSettings', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textIndent', 'textAlign', 'tabSize', 'direction', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];
// A box cannot hold a line under some of its words. A layer with the same words, unseen, lies over it: only its lines show. In a shadow root, so its
// words are in no search, copy or check of the page.
function layer(ta) {
  const el = document.createElement('div');
  el.className = 'q-lines'; el.setAttribute('aria-hidden', 'true');
  const root = el.attachShadow({ mode: 'open' }), inner = document.createElement('div');
  root.innerHTML = '<style>div { box-sizing: border-box; white-space: pre-wrap; overflow-wrap: break-word; color: transparent; } u { text-decoration: underline 2px var(--q-line, #f4c430); text-underline-offset: 0.22em; text-decoration-skip-ink: none; }</style>';
  root.append(inner);
  // Placed in what scrolls, so it moves with the box.
  for (let p = ta.parentElement; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.position !== 'static') break; if (/auto|scroll/.test(c.overflowY)) { p.style.position = 'relative'; break; } }
  ta.before(el);
  const l = { el, in: inner, last: '' };
  layers.set(ta, l);
  const now = () => draw(ta);
  ta.addEventListener('input', now);
  ta.addEventListener('scroll', () => { l.in.style.transform = 'translateY(' + -ta.scrollTop + 'px)'; }, { passive: true });
  l.size = new ResizeObserver(now); l.size.observe(ta);
  return l;
}
function draw(ta) {
  const l = layers.get(ta);
  if (!l) return;
  const text = ta.value, place = [ta.offsetLeft + ta.clientLeft, ta.offsetTop + ta.clientTop, ta.clientWidth, ta.clientHeight].join(' '), cs = getComputedStyle(ta);
  const sig = place + '|' + cs.font + '|' + cs.lineHeight + '|' + text;
  if (sig === l.last) return;
  l.last = sig;
  const [x, y, w, h] = place.split(' ');
  Object.assign(l.el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  COPY.forEach((k) => { l.in.style[k] = cs[k]; });
  l.in.textContent = '';
  let at = 0;
  questionsOf(text).forEach(([a, b]) => { const u = document.createElement('u'); u.textContent = text.slice(a, b); l.in.append(text.slice(at, a), u); at = b; });
  l.in.append(text.slice(at) + '\n');
  l.in.style.transform = 'translateY(' + -ta.scrollTop + 'px)';
}
function shown() {
  if (!(window.Highlight && window.CSS && CSS.highlights)) return;
  const rs = [];
  document.querySelectorAll(SHOWN).forEach((el) => {
    const qs = questionsOf(el.textContent);
    if (!qs.length) return;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n, at = 0;
    while ((n = w.nextNode())) {
      const len = n.data.length;
      qs.forEach(([a, b]) => { const s = Math.max(a, at), e = Math.min(b, at + len); if (s < e) { const r = new Range(); r.setStart(n, s - at); r.setEnd(n, e - at); rs.push(r); } });
      at += len;
    }
  });
  if (rs.length) CSS.highlights.set('q-line', new window.Highlight(...rs)); else CSS.highlights.delete('q-line');
}
function look() {
  layers.forEach((l, ta) => { if (!ta.isConnected) { l.size.disconnect(); l.el.remove(); layers.delete(ta); } });
  document.querySelectorAll(BOXES).forEach((ta) => { if (!layers.has(ta)) layer(ta); draw(ta); });
  shown();
}
/** Once, at the start: every note box and every note shown, now and later. */
export function watchQuestions() {
  let t = 0;
  const soon = () => { if (!t) t = setTimeout(() => { t = 0; try { look(); } catch (err) { console.error('Questions:', err); } }, 60); };
  new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
  // Words put in by the app itself, and a box moved by what opens above it, give no sign of their own.
  setInterval(() => { if (layers.size && document.visibilityState !== 'hidden') layers.forEach((l, ta) => { if (ta.isConnected) draw(ta); }); }, 700);
  soon();
}

// Builds the public study site from General Notes.
// Each study is a General Note pasted as-is into studies/notes/<book>-<chapter>.txt
// (e.g. ezra-1.txt). Run:  node studies/build.mjs
// It writes studies/<book>-<chapter>.html and studies/index.html.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://sommerstexan-lgtm.github.io/Bible-PWA/studies/';
const APP = 'https://sommerstexan-lgtm.github.io/Bible-PWA/';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LABELS = ['Connects', 'Still open', 'What it shows', 'How they correspond', 'Clearer together', 'In the whole chapter', 'In one sentence', 'Still unresolved'];
const SKIP_SECTIONS = /^(The chapter map|Use this as a study guide|Why study this way)/;
const base = (l) => String(l).replace(/[′'’].*$/, '').replace(/\..*$/, '');

// Inline text: quotes stay as written; Strong's numbers and verse refs stay plain.
const inline = (s) => esc(s);

function parse(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const out = { point: '', key: '', sections: [], rows: [] };
  let cur = null;
  for (const raw of lines) {
    const l = raw.trimEnd();
    let m;
    if ((m = l.match(/^📌\s*Point:\s*(.*?)(?:\s*Key verse:\s*(.+?)\.?)?$/))) { out.point = m[1].trim(); out.key = (m[2] || '').trim(); continue; }
    if (/^⏱|^————/.test(l)) continue;
    if ((m = l.match(/^##\s+(.*)$/))) { cur = { title: m[1].trim(), lines: [] }; out.sections.push(cur); continue; }
    if (cur) cur.lines.push(l);
  }
  // No 📌 Point (it is optional): the first sentence of the teaching point says what the chapter teaches.
  if (!out.point) { const tp = out.sections.find((s) => /^The teaching point/.test(s.title)); if (tp) { const t = tp.lines.join(' ').trim(), one = (t.match(/^.*?[.!?](?=\s|$)/) || [''])[0]; out.point = one.length < 60 ? (t.match(/^.*?[.!?]\s.*?[.!?](?=\s|$)/) || [one])[0] : one; } } // a very short first sentence says too little by itself: the next goes with it
  const glance = out.sections.find((s) => /^The chapter at a glance/.test(s.title));
  if (glance) {
    glance.lines.filter((l) => /^\|/.test(l) && !/^\|\s*-/.test(l) && !/^\|\s*Verses/.test(l)).forEach((l) => {
      const c = l.split('|').slice(1, -1).map((x) => x.trim());
      out.rows.push({ verses: c[0], letter: c[1], words: c[2], echo: c[3] });
    });
  }
  return out;
}

// The chapter map: each section as a bar, indented by its place, a pair in one colour.
function mapHtml(rows) {
  const order = [];
  rows.forEach((r) => { const b = base(r.letter); if (!order.includes(b)) order.push(b); });
  return '<ol class="map">' + rows.map((r) => {
    const b = base(r.letter);
    const depth = Math.min(order.indexOf(b), 4);
    return '<li class="p' + (order.indexOf(b) % 6) + '" style="--d:' + depth + '"><b>' + esc(r.letter) + '</b><span class="v">' + esc(r.verses) +
      '</span><span class="w">' + inline(r.words) + '</span></li>';
  }).join('') + '</ol>';
}

function bodyLines(lines) {
  let html = '', list = null;
  const close = () => { if (list) { html += '</' + list + '>'; list = null; } };
  for (const l of lines) {
    if (!l.trim()) { close(); continue; }
    let m;
    if ((m = l.match(/^•\s*(.*)$/))) {
      if (list !== 'ul') { close(); html += '<ul class="kw">'; list = 'ul'; }
      const k = m[1].match(/^(.+?\))\s+—\s+(.*)$/);
      html += '<li>' + (k ? '<b>' + inline(k[1]) + '</b> — ' + inline(k[2]) : inline(m[1])) + '</li>';
      continue;
    }
    if ((m = l.match(/^\d+\.\s+(.*)$/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += '<li>' + inline(m[1]) + '</li>'; continue; }
    if (/^\|/.test(l) || /^\[picture:/.test(l)) continue;
    close();
    const lab = LABELS.find((x) => l.startsWith(x + ' — '));
    html += lab ? '<p><span class="lab">' + lab + '</span> ' + inline(l.slice(lab.length + 3)) + '</p>' : '<p>' + inline(l) + '</p>';
  }
  close();
  return html;
}

function sectionHtml(s, order) {
  let m;
  if ((m = s.title.match(/^([A-Z](?:\.\d+)?[′']?(?:\s*\/\s*[A-Z](?:\.\d+)?[′']?)?)\s*(?:·\s*(.*?))?\s*(?:—\s*(.*))?$/)) && /^[A-Z]/.test(s.title) && (s.title.includes('·') || /together$/.test(s.title))) {
    const letters = m[1];
    const idx = order.indexOf(base(letters.split('/')[0].trim()));
    const rest = s.title.slice(letters.length).replace(/^\s*·\s*/, '');
    const [ref, words] = rest.split(/\s+—\s+/);
    return '<section class="st p' + (idx < 0 ? 0 : idx % 6) + '"><h3><span class="badge">' + esc(letters) + '</span> ' + esc(ref || '') +
      (words ? '<span class="hw">' + inline(words) + '</span>' : '') + '</h3>' + bodyLines(s.lines) + '</section>';
  }
  if (!s.lines.some((l) => l.trim())) return '<h2 class="part">' + esc(s.title) + '</h2>';
  return '<section><h2>' + esc(s.title) + '</h2>' + bodyLines(s.lines) + '</section>';
}

const head = (title, desc, url, extra = '') => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">${extra}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Libre+Franklin:wght@500;700&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
</head><body>`;

const STUDIES = [];
for (const f of fs.readdirSync(path.join(dir, 'notes')).filter((x) => x.endsWith('.txt')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
  const slug = f.replace(/\.txt$/, '');
  const name = slug.replace(/-(\d+)$/, ' $1').replace(/(^|\s|-)([a-z])/g, (a, s, c) => s + c.toUpperCase()).replace(/-/g, ' ');
  const n = parse(fs.readFileSync(path.join(dir, 'notes', f), 'utf8'));
  const order = [];
  n.rows.forEach((r) => { const b = base(r.letter); if (!order.includes(b)) order.push(b); });
  const shape = n.rows.map((r) => r.letter).join(' ');
  const img = fs.existsSync(path.join(dir, slug + '-map.png')) ? `\n<meta property="og:image" content="${SITE}${slug}-map.png">` : '';
  const body = n.sections.filter((s) => !SKIP_SECTIONS.test(s.title) && !/^The chapter at a glance/.test(s.title)).map((s) => sectionHtml(s, order)).join('\n');
  const html = head(name + ': a KJV chapter study', n.point, SITE + slug + '.html', img) + `
<header class="top"><div class="in"><a class="home" href="./">KJV chapter studies</a>
<h1>${esc(name)}</h1>
<p class="point">${inline(n.point)}</p>${n.key ? `<p class="key">Key verse: ${esc(n.key)}</p>` : ''}</div></header>
<main class="in">
<section class="glance" id="map"><h2>The chapter map</h2><p class="shape">The shape: <b>${esc(shape)}</b>. Sections in the same colour answer each other. Read each pair side by side.</p>
${mapHtml(n.rows)}</section>
${body}
<p class="new">New to reading in pairs? <a href="./">Start here: how these studies work</a>.</p>
</main>
<footer><div class="in">Scripture quoted from the King James Version. Test every note against your own Bible (Acts 17:11). · <a href="./">All studies</a> · <a href="${APP}">The study app</a></div></footer>
</body></html>
`;
  fs.writeFileSync(path.join(dir, slug + '.html'), html);
  STUDIES.push({ slug, name, point: n.point, shape });
}

const index = head('KJV chapter studies: reading the Bible the way it was written', 'Chapter-by-chapter KJV Bible studies that read each chapter in the pairs its writer built: A with A′, B with B′. Start here to learn the method.', SITE) + `
<header class="top"><div class="in">
<h1>KJV chapter studies</h1>
<p class="point">Reading each chapter of the Bible the way its writer built it: in pairs that answer each other.</p></div></header>
<main class="in">
<section><h2>Start here</h2>
<p>Writers of scripture often say a thing twice. A chapter sets one part to answer another, so that the reader notices what is stressed. When you read the chapter in those pairs, side by side, its main point comes out of the text itself, not out of our own outline.</p>
<p>Each study here does four things:</p>
<ol class="steps">
<li><b>Hear it.</b> The chapter is listened to and read through several times before any notes are made. Scripture was written to be read aloud: “thou shalt read this law before all Israel in their hearing” (Deuteronomy 31:11). “So then faith cometh by hearing, and hearing by the word of God” (Romans 10:17).</li>
<li><b>Find the sections.</b> The writer’s own repeated words mark where each section starts and ends. Each is given a letter: A, B, C…</li>
<li><b>Read the pairs side by side.</b> A with A′, B with B′. Ask what the second adds to the first. Some chapters turn on a center; others run A B C, then answer in the same order A′ B′ C′.</li>
<li><b>Say the point in one sentence.</b> Each chapter has one main point the writer is driving at. The other lessons support it. Knowing it keeps a quoted verse in the sense the writer gave it.</li>
</ol>
<p>This is part of “rightly dividing the word of truth” (2 Timothy 2:15), as in Nehemiah’s day, when “they read in the book in the law of God distinctly, and gave the sense, and caused them to understand the reading” (Nehemiah 8:8).</p>
</section>
<section><h2>How to use a study</h2>
<ol class="steps">
<li>Listen to the chapter once or twice before reading the notes.</li>
<li>With the chapter map at the top of the study, find each section in your Bible.</li>
<li>Read each pair side by side, in order, and ask what the second adds to the first.</li>
<li>For each section ask: what does it say, and what does it show about God?</li>
<li>Say the chapter’s point in one sentence yourself, then read the notes and compare.</li>
</ol>
<p>“It is the glory of God to conceal a thing: but the honour of kings is to search out a matter” (Proverbs 25:2). Like the Bereans, who “searched the scriptures daily, whether those things were so” (Acts 17:11), test every note here against your own Bible.</p>
</section>
<section><h2>The studies</h2>
<ul class="list">${STUDIES.map((s) => `<li><a href="${s.slug}.html"><b>${esc(s.name)}</b><span class="sh">${esc(s.shape)}</span><span class="pt">${inline(s.point)}</span></a></li>`).join('')}</ul>
</section>
<section><h2>Study this way yourself</h2>
<p>These studies were made with a free KJV study app that walks you through each step: <a href="${APP}">open the study app</a>.</p>
</section>
</main>
<footer><div class="in">Scripture quoted from the King James Version.</div></footer>
</body></html>
`;
fs.writeFileSync(path.join(dir, 'index.html'), index);
console.log('built', STUDIES.map((s) => s.slug).join(', '));

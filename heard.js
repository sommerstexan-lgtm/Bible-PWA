// ---------- “Is it so?”: what you heard, beside what is written (v8.73.0) ----------
// "They received the word with all readiness of mind, and searched the scriptures daily, whether those things were so" (Acts 17:11).
// The owner: "I read or hear someone quoting a verse and something sounds off or I just want to verify". You type it as you remember it; this
// finds the verse it is from and says, word by word, what is the same, what differs and what was left out. It compares words. It never says that
// a speaker is wrong (another translation says it otherwise) and never what a verse means.
// Tested in checks/heard.mjs. Nothing here touches the page; heard-view.js is the window.

// Words of the KJV that are said another way now, with nothing else changed: "thee" and "you", "hath" and "has".
const NOW = new Map();
('you:thee thou ye you|your:thy thine your yours|yourself:thyself yourself yourselves|have:hath has have hast|had:had hadst|does:doth does doest dost doeth do|did:did didst|are:art are|was:was wast wert|' +
  'says:saith says sayeth sayest|will:shall will shalt wilt|should:should shouldest shouldst|would:would wouldest wouldst|can:can canst|could:could couldest|may:may mayest|might:might mightest|to:to unto|on:on upon|who:who which whom|a:a an|my:my mine|' +
  'whoever:whosoever whoever whomsoever|whatever:whatsoever whatever|spoke:spake spoke|broke:brake broke|bore:bare bore|got:gat got|showed:shewed showed|shown:shewn shown|show:shew show|shows:sheweth shows shews|' +
  'built:builded built|brothers:brethren brothers|savior:saviour savior|honor:honour honor|honored:honoured honored|labor:labour labor|favor:favour favor|color:colour color|neighbor:neighbour neighbor|neighbors:neighbours neighbors|' +
  'before:afore before|among:amongst among|while:whilst while|truly:verily truly|nothing:nought nothing|gave:gave gavest|toward:towards toward|jerusalem:jerusalem|isaiah:esaias isaiah|elijah:elias elijah|jeremiah:jeremy jeremias jeremiah').split('|').forEach((l) => { const [k, v] = l.split(':'); v.split(' ').forEach((w) => NOW.set(w, k)); });
const EST = new Set('greatest highest lowest youngest eldest oldest smallest chiefest strongest mightiest holiest nearest dearest fairest hardest richest weakest latest harvest forest interest conquest request tempest honest earnest manifest protest molest infest priest breast feast beast finest purest sweetest fattest choicest'.split(' '));
const base = (x) => x.replace(/([^aeiouls])\1$/, '$1').replace(/e$/, '').replace(/y$/, 'i');
/** One key for a word and its older form: loveth and loves; not for loved, love or loving, which say something else. */
export function keyOf(w) {
  let x = w.toLowerCase().replace(/’/g, "'").replace(/'$/, '');
  if (/'s$/.test(x)) return base(x.slice(0, -2)) + "'";
  x = x.replace(/'/g, '');
  const n = NOW.get(x);
  if (n) return n;
  if (x.length > 4 && /eth$/.test(x) && !/^(?:nazareth|elizabeth|teeth|beneath|japheth|seventieth|twentieth|thirtieth|fortieth|fiftieth|sabbath|death|breath)$/.test(x)) return base(x.slice(0, -3)) + '+';
  if (x.length > 5 && /edst$/.test(x)) return base(x.slice(0, -4)) + '=';
  if (x.length > 5 && /est$/.test(x) && !EST.has(x)) return base(x.slice(0, -3));
  if (x.length > 3 && /ed$/.test(x) && !/eed$/.test(x)) return base(x.slice(0, -2)) + '=';
  if (x.length > 3 && /[^s]s$/.test(x) && !/(?:us|is)$/.test(x)) return base(x.slice(0, -1).replace(/(ch|sh|x|ss|z)e$/, '$1')) + '+';
  return base(x);
}
// The same word in another form (gave and giveth, need and needs), or its plain modern word (nigh: near). It helps to find the verse, and still counts as different.
const FORM = new Map();
('give gave given|take took taken|come came|go went gone|know knew known|see saw seen|speak spoke spoken|say said|make made|bring brought|think thought|find found|keep kept|sow sown|write wrote written|rise rose risen arise arose|fall fell fallen|eat ate eaten|drink drank drunk|' +
  'choose chose chosen|break broke broken|bear bore borne|begin began begun|build built|buy bought|cast|do does did done|have had|be am is are was were been|die died dead death|draw drew drawn|drive drove driven|fight fought|flee fled|forget forgot forgotten|forgive forgave forgiven|get got gotten|' +
  'grow grew grown|hear heard|hide hid hidden|hold held|leave left|lead led|lend lent|lose lost|love|meet met|pay paid|run ran|seek sought|sell sold|send sent|set|shine shone|sing sang sung|sit sat|slay slew slain kill|sleep slept|smite smote smitten|stand stood|steal stole stolen|strike struck|swear swore sworn|' +
  'teach taught|tell told|understand understood|weep wept|win won|child children|man men|woman women|near nigh|eternal everlasting|nothing nought|happy blessed|worry careful|hell|freely free|sin sins|money silver|silent silence').split('|').forEach((l) => { const w = l.split(' '); w.forEach((x) => FORM.set(keyOf(x), w[0])); });
const looseOf = (k) => { const f = FORM.get(k); if (f) return f; const b = k.replace(/[+=']$/, ''); return FORM.get(b) || b; };
const SPLIT = { forever: ['for', 'ever'], forevermore: ['for', 'evermore'], cannot: ['can', 'not'], "can't": ['can', 'not'], "won't": ['will', 'not'], "shan't": ['shall', 'not'], everyone: ['every', 'one'], anyone: ['any', 'one'], anything: ['any', 'thing'], anybody: ['any', 'man'], today: ['to', 'day'], tomorrow: ['to', 'morrow'], "let's": ['let', 'us'] };
const TAIL = { "n't": 'not', "'re": 'are', "'ve": 'have', "'ll": 'will', "'m": 'am', "'d": 'would' };
/** The words of a text: { a, b (where), w (as compared), k }. "forever" is "for ever", "don't" is "do not". */
export function toks(text) {
  const out = [];
  for (const m of String(text || '').matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*['’]?/g)) {
    const a = m.index, raw = m[0].replace(/['’]$/, ''), b = a + raw.length, low = raw.toLowerCase().replace(/’/g, "'");
    let ws = SPLIT[low];
    if (!ws) { const t = /^(.+?)(n't|'re|'ve|'ll|'m|'d)$/.exec(low); if (t) ws = [t[1], TAIL[t[2]]]; else if (/^(?:it|he|she|that|there|who|what|here)'s$/.test(low)) ws = [low.slice(0, -2), 'is']; }
    (ws || [low]).forEach((w) => out.push({ a, b, w, k: keyOf(w) })); // l (its loose form) is added where passages are compared
  }
  return out;
}
const SMALL = new Set('a the of and to in that it is be for not with as on by he his him they them their i me my you your we us our will who which this these those are was were have from at but or if so do does did had has all there then when what no nor am she her one let may can us'.split(' ').map(keyOf));
const LEAD = new Set('for and but that now therefore then so yet because also behold verily wherefore truly lo or if o'.split(' ').map(keyOf)); // a verse quoted without these is quoted whole
const LEADIN = /^\s*(?:(?:i|we) (?:heard|read)(?: (?:that|someone say|somebody say|a man say|him say|her say))?|(?:the |our )?(?:bible|scriptures?|word of god|word|good book|preacher|pastor|lord|book|verse|apostle|prophet)(?: \w+)? (?:says?|said|tells? us|teach(?:es)?|declares?)(?: us)?(?: that)?|(?:he|she|they|someone|somebody|paul|jesus|david|moses|solomon|peter|john|james|isaiah|jeremiah) (?:says?|said|quoted|wrote)(?: that)?|it (?:says|is written)(?: in (?:the )?(?:bible|scriptures?))?(?: that)?|(?:doesn['’]t|does not|does|didn['’]t) (?:the )?(?:bible|scriptures?) (?:say|teach|tell us)(?: that)?|as (?:the )?(?:bible|scriptures?) says?|(?:says?|said|states?|reads?|teaches)(?: that)?)\s*[,:;–—-]*\s*/i;
/** The verses, chapters or book named in what he typed: { refs: ['John 3:16'], rest: the text with them blanked, every letter still in its place }. */
export function refsOf(text, names) {
  const blank = (t, a, n) => t.slice(0, a) + ' '.repeat(n) + t.slice(a + n), refs = [];
  let rest = String(text || '');
  const NUM = { first: 1, '1st': 1, i: 1, second: 2, '2nd': 2, ii: 2, third: 3, '3rd': 3, iii: 3 }, list = names.concat(['Psalm']).sort((a, b) => b.length - a.length).map((n) => n.replace(/^([123]) /, '(?:$1|N$1) ').replace(/ /g, '\\s*'));
  const re = new RegExp('\\b(?:in |from )?(?:the book of )?(' + list.join('|').replace(/N1/g, 'first|1st|I').replace(/N2/g, 'second|2nd|II').replace(/N3/g, 'third|3rd|III') + ')\\s*,?\\s*(?:chapter\\s*)?(\\d{1,3})(?:\\s*(?::|,?\\s*verses?\\s|\\bv(?:v|er)?\\.?\\s*)\\s*(\\d{1,3})(?:\\s*(?:[-–]|to|through|and)\\s*(\\d{1,3}))?)?(?![\\d:])', 'gi');
  for (const m of String(text || '').matchAll(re)) {
    const n = /^(first|1st|second|2nd|third|3rd|i{1,3})\s+/i.exec(m[1]), book = (n ? NUM[n[1].toLowerCase()] + ' ' + m[1].slice(n[0].length) : m[1]).replace(/\s+/g, ' ');
    refs.push(book + ' ' + m[2] + (m[3] ? ':' + m[3] + (m[4] ? '-' + m[4] : '') : '')); rest = blank(rest, m.index, m[0].length);
  }
  return { refs, rest: rest.replace(/\(\s*\)|\[\s*\]/g, (x) => ' '.repeat(x.length)) };
}
/** What is the quotation itself: the words inside quotation marks when there are some, and without "the Bible says". → [start, end] in the text. */
export function quoteIn(text) {
  const q = /[“"]([^”"]+)[”"]/.exec(text);
  if (q && toks(q[1]).length >= 3) return [q.index + 1, q.index + 1 + q[1].length];
  let a = 0;
  for (let i = 0; i < 2; i++) { const m = LEADIN.exec(text.slice(a)); if (!m || toks(text.slice(a + m[0].length)).length < 2) break; a += m[0].length; }
  return [a, text.length];
}

// Sayings often given as scripture whose words are not in the KJV, and the wording of other translations. keys: where it comes from, or comes near.
const SAYINGS = [
  [/god helps (?:those|them|people)?.*help (?:themselves|himself|yourself)/i, [], 'It is an old proverb. It is not in the KJV.'],
  [/cleanliness is next to god/i, [], 'It is an old proverb. It is not in the KJV.'],
  [/this too shall pass/i, [], 'It is an old saying. It is not in the KJV.'],
  [/god (?:works|moves) in (?:a )?mysterious ways?/i, [], 'It comes from a hymn by William Cowper. It is not in the KJV.'],
  [/spare the rod/i, ['pro.13.24', 'pro.23.13'], 'The saying is not in the KJV in these words. These verses speak of the rod.'],
  [/lion .*(?:lie|lay|lies|lying).* lamb/i, ['isa.11.6', 'isa.65.25'], 'In the KJV it is the wolf that is with the lamb.'],
  [/more than (?:you|we|i|he|she|they|one|a person)(?: can| are able to| could)? (?:handle|bear|carry|stand)/i, ['1co.10.13'], 'The saying is not in the KJV in these words. This verse speaks of temptation.'],
  [/\b(?:ate|eat|eating|took|bit).*\bapple\b|\bapple\b.*\b(?:eve|adam|eden)\b/i, ['gen.3.3', 'gen.3.6'], 'The KJV says “the fruit of the tree”. It names no apple.'],
  [/three (?:wise men|kings|magi)/i, ['mat.2.1', 'mat.2.11'], 'The KJV says “wise men” and names three gifts. It does not say how many men came.'],
  [/ashes to ashes/i, ['gen.3.19'], 'The words are from a burial service. This verse says “dust”.'],
  [/moderation in all things|all things in moderation/i, ['php.4.5', '1co.9.25'], 'The saying is not in the KJV in these words.'],
  [/love the sinner|hate the sin\b/i, [], 'The saying is not in the KJV.'],
  [/seven deadly sins/i, ['pro.6.16'], 'The KJV has no list by this name. This verse begins a list of seven.'],
  [/everything happens for a reason/i, [], 'The saying is not in the KJV.'],
  [/do (?:un)?to others/i, ['mat.7.12', 'luk.6.31'], 'The KJV says it in other words.'],
  [/reap what (?:you|we|they|ye) (?:have )?sow/i, ['gal.6.7', 'job.4.8'], 'The KJV says it in other words.'],
  [/turn the other cheek/i, ['mat.5.39', 'luk.6.29'], 'The KJV says it in other words.'],
  [/to thine own self be true/i, [], 'It is from Shakespeare’s Hamlet. It is not in the KJV.'],
  [/idle (?:mind|hands?)\b.*devil/i, [], 'It is an old proverb. It is not in the KJV.'],
  [/know the plans i have|plans to prosper you/i, ['jer.29.11'], 'Another translation words it this way.'],
  [/love is patient|love is kind/i, ['1co.13.4'], 'Another translation words it this way.'],
  [/god[- ]breathed/i, ['2ti.3.16'], 'Another translation words it this way.'],
  [/do not be anxious about anything/i, ['php.4.6'], 'Another translation words it this way.'],
  [/power is made perfect in weakness/i, ['2co.12.9'], 'Another translation words it this way.'],
  [/make your paths straight/i, ['pro.3.6'], 'Another translation words it this way.']
];

/** verses: [[key, text]] of the whole KJV, in order. Gone through once; check() is quick after that. */
export function hearing(verses) { const g = gather(); verses.forEach(g.add); return finish(g); }
/** The same, a little at a time: he may be typing already, and his letters come first. */
export async function hearingSoon(verses, wait = () => new Promise((r) => setTimeout(r, 0))) {
  const g = gather();
  for (let i = 0; i < verses.length; i++) { g.add(verses[i]); if (i % 700 === 699) await wait(); }
  return finish(g);
}
function gather() {
  const V = [], ch = new Map(), at = new Map();
  const add = ([key, text]) => {
    const i = V.length, c = key.slice(0, key.lastIndexOf('.')), ks = toks(text).map((t) => t.k);
    V.push({ key, c, text: String(text) });
    let C = ch.get(c); if (!C) ch.set(c, C = { s: ' ', first: i, last: i, off: [] });
    C.off.push(C.s.length - 1); C.s += ks.join(' ') + (ks.length ? ' ' : ''); C.last = i;
    new Set(ks).forEach((k) => { let l = at.get(k); if (!l) at.set(k, l = []); l.push(i); });
  };
  return { V, ch, at, add };
}
function finish({ V, ch, at }) {
  const N = V.length || 1, idx = new Map(V.map((v, i) => [v.key, i])), rare = (k) => { const l = at.get(k); return Math.log(1 + N / (l ? l.length : 1)); };
  const weigh = (k) => (SMALL.has(k) ? 0.3 : 0.35 + Math.min(rare(k), 8) / 8);
  const forms = new Map(); at.forEach((_, k) => { const f = looseOf(k), l = forms.get(f); if (l) l.push(k); else forms.set(f, [k]); });
  /** Every place these keys stand one after another: verse indexes where they begin. */
  const places = (ks, max = 400) => {
    const q = ' ' + ks.join(' ') + ' ', out = [];
    for (const C of ch.values()) { let p = C.s.indexOf(q); while (p >= 0 && out.length < max) { let i = 0; while (i + 1 < C.off.length && C.off[i + 1] <= p) i++; out.push(C.first + i); p = C.s.indexOf(q, p + 1); } if (out.length >= max) break; }
    return out;
  };
  const stop = (text, a, b) => /[.,;:?!()]/.test(text.slice(a, b));
  const passages = new Map();
  const passage = (i) => { // the verse with one before it and two after it, of its chapter
    let P = passages.get(i);
    if (!P) {
      const C = ch.get(V[i].c); P = [];
      for (let j = Math.max(C.first, i - 1); j <= Math.min(C.last, i + 2); j++) toks(V[j].text).forEach((t) => P.push(Object.assign(t, { v: j, l: looseOf(t.k) })));
      if (passages.size > 600) passages.clear(); passages.set(i, P);
    }
    return P;
  };
  // The best way to lay a piece of what was heard along a passage. → { score, pairs: [[qi, pi]], q0, q1, p0, p1 }
  const lay = (Q, P) => {
    const n = Q.length, m = P.length, W = m + 1, S = new Float32Array((n + 1) * W), F = new Uint8Array((n + 1) * W);
    let best = 0, bi = 0, bj = 0;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const q = Q[i - 1], p = P[j - 1], same = q.k === p.k, near = !same && q.l === p.l && q.wt > 0.3;
      const d = S[(i - 1) * W + j - 1] + (same ? q.wt * (q.w === p.w ? 1 : 0.97) + (i > 1 && j > 1 && Q[i - 2].k === P[j - 2].k ? 0.12 : 0) : near ? q.wt * 0.7 : -0.45), u = S[(i - 1) * W + j] - 0.35, l = S[i * W + j - 1] - 0.16;
      let s = 0, f = 0;
      if (d > s) { s = d; f = 1; } if (u > s) { s = u; f = 2; } if (l > s) { s = l; f = 3; }
      S[i * W + j] = s; F[i * W + j] = f;
      if (s > best + 1e-6) { best = s; bi = i; bj = j; }
    }
    const pairs = []; let i = bi, j = bj;
    while (i > 0 && j > 0 && F[i * W + j]) { const f = F[i * W + j]; if (f === 1) { i--; j--; if (Q[i].k === P[j].k || (Q[i].l === P[j].l && Q[i].wt > 0.3)) pairs.unshift([i, j]); } else if (f === 2) i--; else j--; }
    // A few small words caught in the verse beside it are not a part of the quotation: they belong to what was said before or after.
    for (const back of [false, true]) {
      const L = back ? pairs.slice().reverse() : pairs; let e = 1; while (e < L.length && Math.abs(L[e][0] - L[e - 1][0]) === 1 && Math.abs(L[e][1] - L[e - 1][1]) === 1) e++;
      while (e < L.length && P[L[e][1]].v === P[L[0][1]].v) e++;
      if (e < L.length && L.slice(0, e).reduce((x, [q]) => x + Q[q].wt, 0) < 1.9) pairs.splice(back ? pairs.length - e : 0, e);
    }
    // Small words just before and after, in the same sentence: "he is like a tree" and "he shall be like a tree" both have "he".
    if (pairs.length) for (const d of [-1, 1]) {
      let [i, j] = d < 0 ? pairs[0] : pairs[pairs.length - 1], far = 0;
      for (let q = i + d; q >= 0 && q < n && far < 4; q += d) {
        let p = j + d, k = 0;
        while (p >= 0 && p < m && P[p].v === P[j].v && k < 4 && P[p].k !== Q[q].k) { p += d; k++; }
        if (p >= 0 && p < m && P[p].v === P[j].v && k < 4 && !stop(V[P[j].v].text, Math.min(P[j].b, P[p].b), Math.max(P[j].a, P[p].a))) { if (d < 0) pairs.unshift([q, p]); else pairs.push([q, p]); j = p; far = 0; } else far++;
      }
    }
    return pairs.length ? { score: best, pairs, q0: pairs[0][0], q1: pairs[pairs.length - 1][0], p0: pairs[0][1], p1: pairs[pairs.length - 1][1] } : null;
  };
  const candidates = (Q, claimed) => {
    const got = new Map(), add = (i, s) => got.set(i, (got.get(i) || 0) + s), ks = [...new Set(Q.map((q) => q.k))];
    ks.forEach((k) => { const l = at.get(k); if (l && l.length < 5000) { const r = rare(k); l.forEach((i) => add(i, r)); } if (!SMALL.has(k)) (forms.get(looseOf(k)) || []).forEach((o) => { const m = o !== k && at.get(o); if (m && m.length < 5000) m.forEach((i) => add(i, rare(o) * 0.6)); }); });
    const top = new Set([...got].sort((a, b) => b[1] - a[1]).slice(0, 90).map((x) => x[0]));
    for (const L of [5, 3]) for (let i = 0; i + L <= Q.length && i < 60; i++) { const p = places(Q.slice(i, i + L).map((q) => q.k), 60); if (p.length < 60) p.forEach((x) => top.add(x)); }
    places(Q.map((q) => q.k), 200).forEach((x) => top.add(x));
    claimed.forEach((i) => top.add(i));
    return [...top];
  };
  const measure = (Q, P, L) => {
    let all = 0, got = 0, big = 0, run = 0, r = 0; const hit = new Map(L.pairs);
    Q.forEach((q, i) => { all += q.wt; if (hit.has(i)) { got += q.wt * (q.k === P[hit.get(i)].k ? 1 : 0.75); if (!SMALL.has(q.k)) big++; r = i && hit.get(i - 1) === hit.get(i) - 1 ? r + 1 : 1; run = Math.max(run, r); } else r = 0; });
    return { q: got / all, big, run, got, n: L.pairs.length, span: L.p1 - L.p0 + 1 };
  };
  const good = (M, Q, rest) => {
    if (M.q > 0.985 && M.run === Q.length) return Q.length >= 2 && (M.big >= 1 || Q.length >= 4);
    if (M.n / M.span < 0.42) return false; // its words are there, but scattered
    if (Q.length <= 8 && M.q < 0.7) return false; // few words, and one that matters is not there: “the tithe belongs to the Lord”
    if (rest) return (M.q >= 0.72 && M.big >= 2 && M.run >= 3) || (M.run >= 5 && M.big >= 2);
    return (M.q >= 0.62 && M.big >= 2 && M.run >= 3) || (M.q >= 0.4 && M.run >= 5 && M.big >= 3) || (M.q >= 0.7 && M.big >= 3) || (M.q >= 0.6 && M.big >= 2 && M.n >= 4 && M.n / M.span >= 0.6 && M.run >= 2) || (M.q >= 0.5 && M.big >= 4 && M.run >= 3) || (M.run >= 7 && M.big >= 3);
  };
  const best = (Q, claimed, rest) => {
    const tried = candidates(Q, claimed).map((i) => { const P = passage(i), L = lay(Q, P); return L && { i, P, L, s: L.score * (P.slice(L.p0, L.p1 + 1).some((p) => claimed.has(p.v)) ? 1.12 : 1) }; }).filter(Boolean).sort((a, b) => b.s - a.s || a.i - b.i);
    const seen = new Set(), list = tried.filter((x) => { const k = x.P[x.L.p0].v + ':' + x.L.pairs.length + ':' + x.P[x.L.p1].v; if (seen.has(k)) return false; seen.add(k); return true; });
    // Of several places with the same words, one where they stand as a sentence of their own comes first: "Judge not" (Matthew 7:1).
    const clean = (x) => { const { P, L } = x, a = P[L.p0 - 1], b = P[L.p1 + 1], p = P[L.p0], q = P[L.p1]; return (!a || a.v !== p.v || stop(V[p.v].text, a.b, p.a) || LEAD.has(a.k) ? 1 : 0) + (!b || b.v !== q.v || stop(V[q.v].text, q.b, b.a) ? 1 : 0); };
    if (list.length) { const m = list[0].s, n = list.filter((x) => x.s >= m - 0.02).length; list.splice(0, n, ...list.slice(0, n).sort((a, b) => clean(b) - clean(a) || a.i - b.i)); }
    const ok = list.filter((x) => good(x.M = measure(Q, x.P, x.L), Q, rest));
    return { top: ok[0] || null, same: ok.length ? ok.filter((x) => x.s >= ok[0].s - 0.02 || (x.M.q > 0.985 && ok[0].M.q > 0.985 && x.L.score >= ok[0].L.score - 0.02)) : [], near: list.slice(0, 6) };
  };
  /** One quotation found: what is the same, what differs, what was left out. Q: its words; x: from best(). */
  const pieceOf = (Q, x) => {
    const { P, L } = x, hit = new Map(L.pairs), back = new Map(L.pairs.map(([a, b]) => [b, a])), heard = [], marks = new Map();
    const mark = (p, kind) => { const l = marks.get(p.v) || []; const z = l[l.length - 1]; if (z && z[2] === kind && !/[A-Za-z]/.test(V[p.v].text.slice(z[1], p.a))) z[1] = Math.max(z[1], p.b); else if (!(z && z[0] === p.a)) l.push([p.a, p.b, kind]); marks.set(p.v, l); };
    let newer = 0, extra = 0, miss = 0;
    Q.forEach((q, i) => { const p = hit.has(i) && P[hit.get(i)]; if (!p || p.k !== q.k) { extra++; heard.push([q.a, q.b, 'not']); } else if (q.w !== P[hit.get(i)].w) { newer++; heard.push([q.a, q.b, 'new']); } });
    // What was left out at the ends, in the same clause: "money is the root of all evil" has every word right, and lacks "the love of".
    let a = L.p0, b = L.p1;
    while (a > 0 && P[a - 1].v === P[a].v && !stop(V[P[a].v].text, P[a - 1].b, P[a].a)) a--;
    while (b < P.length - 1 && P[b + 1].v === P[b].v && !stop(V[P[b].v].text, P[b].b, P[b + 1].a)) b++;
    const lead = P.slice(a, L.p0), tail = P.slice(L.p1 + 1, b + 1), cut = !lead.every((p) => LEAD.has(p.k)) || tail.length > 0;
    if (!cut) a = L.p0;
    while (a < L.p0 && LEAD.has(P[a].k)) a++; // "the love of", not "For the love of"
    for (let j = a; j <= b; j++) { const inside = j >= L.p0 && j <= L.p1; if (back.has(j)) mark(P[j], P[j].w === Q[back.get(j)].w ? 'hit' : P[j].k === Q[back.get(j)].k ? 'new' : 'out'); else { if (inside) miss++; mark(P[j], 'out'); } }
    const vs = [...new Set(P.slice(L.p0, L.p1 + 1).map((p) => p.v))], one = vs.length === 1 ? V[vs[0]].text : '';
    const say = extra || miss ? 'close' : cut ? 'cut' : newer ? 'newer' : 'same';
    const before = P.slice(0, L.p0).some((p) => p.v === vs[0] && !LEAD.has(p.k)), after = V[vs[vs.length - 1]].text.slice(P[L.p1].b).replace(/^[\s.,;:?!)]+/, '').trim();
    return { say, newer, extra, miss, heard, verses: vs.map((v) => ({ key: V[v].key, marks: marks.get(v) || [] })), whole: !before && !after, from: Q[0].a, to: Q[Q.length - 1].b, q: x.M.q };
  };
  /** claimed: verse keys named with it ("John 3:16 says …"). → { pieces, nearest: [key], saying: null | { keys, note } }.
   *  A piece: { say: same · newer · cut · close, heard: [[a, b, new|not]], verses: [{ key, marks: [[a, b, hit|new|out]] }], others: [first key …], named: false when the verse named has not these words } */
  function check(text, { claimed = [] } = {}) {
    const [a0, b] = quoteIn(text), a = a0 && places(toks(text).map((t) => t.k), 1).length ? 0 : a0, all = toks(text.slice(a, b)).map((t) => Object.assign(t, { a: t.a + a, b: t.b + a, wt: weigh(t.k), l: looseOf(t.k) })).slice(0, 220), said = new Set(claimed.map((k) => idx.get(k)).filter((i) => i != null));
    const pieces = [];
    const go = (Q, rest) => {
      if (Q.length < (rest ? 4 : 2)) return false;
      const B = best(Q, said, rest);
      if (!B.top) return false;
      const { L } = B.top, head = Q.slice(0, L.q0), end = Q.slice(L.q1 + 1);
      const h = go(head, true), core = [h ? L.q0 : 0, 0];
      const put = { x: B.top, same: B.same };
      const spot = pieces.length;
      const e = go(end, true); core[1] = e ? L.q1 + 1 : Q.length;
      const Q2 = Q.slice(core[0], core[1]);
      // laid again without the words that belong to another verse
      const L2 = lay(Q2, put.x.P), x2 = Object.assign({}, put.x, { L: L2, M: measure(Q2, put.x.P, L2) });
      const pc = pieceOf(Q2, x2), firstKey = pc.verses[0].key;
      pc.others = [...new Set(B.same.map((y) => V[y.P[y.L.p0].v].key))].filter((k) => k !== firstKey);
      pc.named = !said.size || pc.verses.some((v) => said.has(idx.get(v.key)));
      pieces.splice(spot, 0, pc);
      return true;
    };
    const sy = SAYINGS.find(([re]) => re.test(text));
    const found = !(sy && !claimed.length) && go(all, false);
    const saying = !found && sy ? { keys: sy[1], note: sy[2] } : null;
    let nearest = [];
    if (!found && !saying && all.length > 2) nearest = best(all, said, false).near.filter((x) => { const M = x.M || measure(all, x.P, x.L); return M.big >= 2 && M.q >= 0.5 && M.run >= 2; }).slice(0, 3).map((x) => V[x.P[x.L.p0].v].key);
    return { pieces, saying, nearest: [...new Set(nearest)], from: a, to: b };
  }
  return { check, chapter: (c) => { const C = ch.get(c); return C ? V.slice(C.first, C.last + 1).map((v) => v.key) : []; }, text: (k) => { const i = idx.get(k); return i == null ? '' : V[i].text; }, around: (k, n = 2) => { const i = idx.get(k); if (i == null) return { before: [], after: [] }; const C = ch.get(V[i].c); return { before: V.slice(Math.max(C.first, i - n), i).map((v) => v.key), after: V.slice(i + 1, Math.min(C.last, i + n) + 1).map((v) => v.key) }; } };
}

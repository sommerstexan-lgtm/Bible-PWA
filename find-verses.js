// ---------- 🔎 Find verses: from what you wrote to the scripture for it (v8.50.0) ----------
// You give it your own commentary, not a search term. Each thought in it is looked for on its own, by its words, by the KJV's
// words for them (sins: iniquities, transgressions) and by the cross-references of the chapter you are studying.
// It matches words; it does not understand a thought: the screen says so, and hands the harder questions to an AI (askPrompt),
// whose answer can be pasted back here, where every verse it names is shown as the KJV has it.
// Tested in checks/find-verses.mjs. Nothing here touches the page.
import { kjvSuggestions } from './modern-kjv.js';

// Words that say nothing about which verse is meant.
const SMALL = new Set(('a about after again all also am an and any are as at away be because been before being both but by came can come could did do does doing done down each even ever ' +
  'every for from gave get give go goes going gone got had has have having he her here hers him himself his how i if in into is it its itself just let like made make makes many may me might more most much must my ' +
  'no nor not now o of off on one only or other our out over own put say says shall she should show shows shown so some still such take than that the thee their them then there therefore these they thing things this those thou ' +
  'though through thus thy to too unto up upon us very was we well went were what when where which while who whom whose why will with within without would ye yet you your ' +
  'verse verses chapter writer section text passage isaiah even wasn weren didn don considered considering result resulting go through teaches teaching teach means mean point').split(' '));

// Words that stand for the same thing: what you may write, and what the KJV may say. Only words, never a doctrine.
const ALIKE = [
  'sin sins sinned sinner sinners iniquity iniquities transgression transgressions trespass trespasses offences offence',
  'burden burdened bear bare borne bearing carry carried laid',
  'offering sacrifice sacrificed offered propitiation atonement ransom',
  'believe believed believes believing believeth faith trust',
  'reject rejected rejecting ignore ignored ignoring despised despise refused',
  'genealogy genealogies generation generations lineage ancestry descendants',
  'suffer suffered suffering suffers afflicted affliction sufferings wounded bruised stripes smitten',
  'heal healed healing whole', 'forgive forgave forgiven forgiveness remission pardon pardoned',
  'die died death dead slain killed kill crucified', 'rise rose risen raised resurrection',
  'prophecy prophesy prophesied prophet prophets foretold esaias', 'jesus christ messiah saviour messias',
  'strength strong might mighty power arm', 'works miracles signs wonders deeds', 'words word saying sayings report speech',
  'turn turned astray wandered strayed backslidden hid', 'save saved salvation deliver delivered redeem redeemed redemption',
  'righteous righteousness justify justified just upright', 'pray prayed prayer prayers supplication', 'thank thanks thanksgiving',
  'hebrews hebrew jews israel israelites', 'gentiles gentile nations heathen', 'angry anger wrath fury', 'fear afraid feared', 'rich riches wealth', 'poor needy',
  'build built rebuild rebuilt building builded', 'temple sanctuary house', 'rejoice joy rejoiced glad gladness', 'obey obeyed obedience hearken hearkened', 'command commanded commandment commandments',
  'holy holiness sanctified sanctify', 'humble humbled humility lowly', 'silent silence dumb opened mouth', 'innocent guiltless blameless guile', 'buried burial grave tomb sepulchre',
  'servant servants', 'lamb sheep flock', 'shepherd pastor', 'king kings', 'priest priests', 'peace', 'enemy enemies adversary adversaries foe foes', 'punish punished punishment chastisement', 'grief griefs sorrow sorrows'
];
// Thoughts the KJV has in other words altogether: when yours are there, verses with these are looked for (v8.51.0).
const WORDINGS = [
  [/\b(?:(?:people|those|someone|somebody|anyone|others?|them|men|women|believers|christians)\s+(?:that |who |whom )?)?(?:you|we|i|they|he|she)(?:'ve|’ve| have)?\s+(?:don['’]?t|do not|didn['’]?t|did not|never|not|haven['’]?t|have not|hasn['’]?t)\s+(?:even |ever |yet )?(?:know|knew|known|met|meet|seen|see)\b|\bpeople unknown to \w+|\bstrangers?\b/gi,
    ['all men', 'not seen my face', 'all saints', 'stranger', 'strangers', 'them also which']],
  [/\b(?:for|of) (?:others|other people|everyone|everybody|someone(?: else)?|one another|each other)\b/gi, ['for all men', 'one for another', 'for all saints', 'for them', 'for you', 'for us']]
];
// “I pray thee” is “please”: no prayer is meant.
const PLEASE = /\bpray (?:thee|you|ye|him|my|let|tell|and tell)\b/i;
const root = (w) => {
  let x = w.toLowerCase().replace(/[’']s?$/, '').replace(/[’']/g, '');
  if (x.length > 4) x = x.replace(/ies$/, 'y').replace(/ied$/, 'y').replace(/(?:ings?|eth|est|edst|ed|es|s)$/, '');
  else if (x.length === 4) x = x.replace(/s$/, '');
  return x.length > 3 ? x.replace(/e$/, '').replace(/([^aeiouls])\1$/, '$1') : x;
};
export const small = (w) => SMALL.has(w.toLowerCase()) || /^(?:do|does|did|ca|wo|is|are|was|were|has|have|had|could|would|should)n['’]?t$/i.test(w);
export const words = (t) => [...String(t || '').matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)].map((m) => ({ raw: m[0], a: m.index, b: m.index + m[0].length, r: root(m[0]) }));
export const alikeOf = new Map();
ALIKE.forEach((line) => { const g = [...new Set(line.split(' ').map(root))]; g.forEach((r) => { const s = alikeOf.get(r) || new Set(); g.forEach((x) => { if (x !== r) s.add(x); }); alikeOf.set(r, s); }); });
const MARK = /\s*[([][^)\]]*\d+:\d+[^)\]]*[)\]]/g; // "(Isaiah 53:5)" in your writing is not one of its words

/** The thoughts of a piece of writing, each looked for on its own: its sentences, and a long one at its joints. */
export function thoughts(text) {
  const out = [];
  String(text || '').replace(MARK, '').split(/\n+|(?<=[.!?;:])\s+/).forEach((s) => {
    s = s.trim();
    if (!s) return;
    if (words(s).length <= 16) { out.push(s); return; }
    let cur = '';
    s.split(/(?<=,)\s+|\s+(?=(?:as|but|yet|because|resulting|so that|and (?:he|they|how|who|did|was|those))\s)/i).forEach((p) => {
      if (cur && words(cur).filter((w) => !small(w.raw)).length >= 3) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p;
    });
    if (cur) { if (out.length && words(cur).filter((w) => !small(w.raw)).length < 2) out[out.length - 1] += ' ' + cur; else out.push(cur); }
  });
  return out.map((s) => s.replace(/^[\s,;:.–—-]+|[\s,;:–—-]+$/g, '')).filter((s) => words(s).some((w) => !small(w.raw)));
}

const NT = new Set('mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev'.split(' '));
const isNT = (key) => NT.has(key.split('.')[0]);
// How the New Testament says it is quoting: the prophet's own name, or that what was written is fulfilled.
const PROPHET = { isa: /\bEsaias\b/, jer: /\bJerem(?:y|ias)\b/, hos: /\bOsee\b/, joe: /\bJoel\b/, dan: /\bDaniel\b/, psa: /\bDavid\b(?=.*\b(?:saith|speaketh|said)\b)/ };
const NAMED = /\b(?:Esaias|Jerem(?:y|ias)|Osee|Joel|Daniel|the prophet)\b/;
const DONE = /\b(?:fulfilled|accomplished)\b/;
const saysSo = (text, book) => { const p = PROPHET[book] && PROPHET[book].exec(text); if (p) return p; return !NAMED.test(text) && /\b(?:written|scriptures?)\b/.test(text) ? DONE.exec(text) : null; };

/** verses: [[key, text]]. Gone through once; find() is quick after that. */
export function verseFinder(verses) {
  const at = new Map(), all = [];
  for (const [key, text] of verses) {
    const ws = words(text), set = new Set(ws.map((w) => w.r));
    if (set.has('pray') && PLEASE.test(text) && !/\bpray(?:ed|ing|er|ers)\b/i.test(text)) set.delete('pray');
    const i = all.push({ key, text: String(text), n: ws.length }) - 1;
    set.forEach((r) => { const l = at.get(r); if (l) l.push(i); else at.set(r, [i]); });
  }
  // A verse's words are read again when passages are compared: keeping them all would fill a small device's memory.
  const read = new Map();
  const wordsOf = (v) => { let w = read.get(v.key); if (!w) { if (read.size > 6000) read.clear(); read.set(v.key, w = words(v.text)); } return w; };
  const N = all.length || 1, byKey = new Map(all.map((v) => [v.key, v]));
  const has = (text, k) => { const t = text.toLowerCase(), i = t.indexOf(k); return i >= 0 && !/[a-z]/.test((t[i - 1] || ' ') + (t[i + k.length] || ' ')); };
  const rare = (r) => { const l = at.get(r); return l ? Math.log(1 + N / l.length) : 0; };

  /** tied: Map of verse key → the verse of your chapter whose cross-references name it. here: Set of the chapter's own keys. */
  function find(asking, { tied = new Map(), here = new Set(), limit = 5 } = {}) {
    const asked = new Map(); // root → { w, why } : your word, or one that stands for it
    const mine = [], said = [];
    let thought = asking; // what is left when a thought with its own wordings is taken out
    WORDINGS.forEach(([re, say]) => { const t = thought.replace(re, ' '); if (t !== thought) { thought = t; said.push(say); } });
    words(thought).forEach((w) => { if (!small(w.raw) && w.r.length > 1 && !mine.includes(w.r)) mine.push(w.r); });
    if (!mine.length && !said.length) return [];
    const groups = mine.map((r) => {
      const g = new Map([[r, 1]]);
      (alikeOf.get(r) || []).forEach((x) => g.set(x, 0.7));
      return g;
    });
    const phrases = []; // “worry” is “take no thought” in the KJV
    kjvSuggestions(thought).forEach((s) => s.kjv.forEach((k) => { const g = groups[mine.indexOf(root(s.word))], ks = words(k); if (!g) return; if (ks.length > 1) phrases.push([k.toLowerCase(), mine.indexOf(root(s.word))]); else if (!g.has(ks[0].r)) g.set(ks[0].r, 0.7); }));
    const got = new Map(); // verse → Map(group → score)
    groups.forEach((g, gi) => g.forEach((f, r) => {
      asked.set(r, gi);
      const v = Math.min(rare(r), 7) * f;
      (at.get(r) || []).forEach((i) => { let m = got.get(i); if (!m) got.set(i, m = new Map()); if (v > (m.get(gi) || 0)) m.set(gi, v); });
    }));
    said.forEach((say) => { groups.push(new Map()); say.forEach((k) => phrases.push([k, groups.length - 1])); });
    if (phrases.length) all.forEach((v, i) => phrases.forEach(([k, gi]) => { if (has(v.text, k)) { let m = got.get(i); if (!m) got.set(i, m = new Map()); m.set(gi, 8); } }));
    // a word the KJV has nowhere (treat) asks for nothing; with no verse for two of the words together, one is enough
    const live = new Set(); got.forEach((m) => m.forEach((x, gi) => live.add(gi)));
    let need = Math.min(2, live.size);
    const list = [];
    const gather = () => got.forEach((m, i) => {
      const v = all[i], own = here.has(v.key), tie = !own && tied.get(v.key);
      if (m.size < (tie || own ? 1 : need)) return;
      let s = 0;
      m.forEach((x) => { s += x; });
      s *= (0.5 + 0.5 * m.size / live.size) / (0.75 + 0.25 * v.n / 26);
      if (tie) s = s * 1.6 + 2; else if (own) s *= 1.5;
      list.push({ key: v.key, text: v.text, score: s, tie: tie || '', here: own, hits: m.size });
    });
    gather();
    if (!list.length && need > 1) { need = 1; gather(); }
    list.sort((a, b) => b.score - a.score);
    // The chapter's own verses first (two at most), then the rest of Scripture.
    const cut = (l, n) => l.filter((x) => x.score >= l[0].score * 0.45).slice(0, n);
    const spansOf = (t) => {
      const s = words(t).filter((w) => asked.has(w.r)).map((w) => [w.a, w.b]);
      phrases.forEach(([k]) => { const i = has(t, k) ? t.toLowerCase().indexOf(k) : -1; if (i >= 0) s.push([i, i + k.length]); });
      s.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
      return s.filter((x, i) => !s.slice(0, i).some((y) => y[1] > x[0])); // none within another
    };
    return cut(list.filter((x) => x.here), 2).concat(cut(list.filter((x) => !x.here), limit)).map((x) => Object.assign(x, { spans: spansOf(x.text) }));
  }
  /** Where the rest of Scripture has a chapter's own words: runs of words the two verses share in the same order, enough of them, and rare
   *  enough. keys: the chapter's verses. → [{ key, text, from: chapter verse, spans, score }], the other Testament first, the surest first.
   *  kind: same (its words) · says (it says it is quoting) · near (reworded). */
  function quotedElsewhere(keys, tied = new Map()) {
    const mine = new Set(keys), best = new Map(), KIND = { same: 3, says: 2, near: 1 };
    const put = (x) => { const was = best.get(x.key); if (!was || KIND[x.kind] > KIND[was.kind] || (x.kind === was.kind && x.score > was.score)) best.set(x.key, x); };
    keys.forEach((k) => {
      const v = byKey.get(k);
      if (!v) return;
      const vw = wordsOf(v);
      const count = new Map();
      new Set(vw.map((w) => w.r)).forEach((r) => { const l = at.get(r); if (l.length < 3000) l.forEach((i) => count.set(i, (count.get(i) || 0) + 1)); });
      count.forEach((n, i) => {
        const u = all[i];
        if (n < 3 || mine.has(u.key)) return;
        const uw = wordsOf(u);
        // runs of 3 or more words, the longest first from each place
        let score = 0, len = 0;
        const spans = [];
        for (let a = 0; a < uw.length;) {
          let run = 0;
          for (let b = 0; b < vw.length; b++) { let L = 0; while (a + L < uw.length && b + L < vw.length && uw[a + L].r === vw[b + L].r) L++; if (L > run) run = L; }
          const part = uw.slice(a, a + run), big = part.filter((w) => !small(w.raw));
          if (run >= 3 && big.length) { len += run; big.forEach((w) => { score += Math.min(rare(w.r), 8); }); spans.push([part[0].a, part[run - 1].b]); a += run; } else a++;
        }
        const tie = tied.has(u.key), over = tie && isNT(u.key) !== isNT(k); // from one Testament to the other
        let kind = 'same';
        if (len < 4 || score * (tie ? 1.5 : 1) < (tie ? 17 : 22)) {
          // reworded: only a cross-reference to the other Testament, with two or more of the verse's rarer words
          const big = over ? [...new Set(vw.filter((w) => !small(w.raw) && rare(w.r) > 3.5).map((w) => w.r))].filter((r) => uw.some((w) => w.r === r)) : [];
          score = big.reduce((x, r) => x + rare(r), 0);
          if (big.length < 2 || score < 10.5) return;
          kind = 'near'; spans.length = 0;
          uw.forEach((w) => { if (big.includes(w.r)) spans.push([w.a, w.b]); });
        }
        put({ key: u.key, text: u.text, from: k, spans, score, kind });
      });
    });
    // A New Testament verse that says it is quoting ("spoken by Esaias", "it is written"), tied to this chapter by the cross-references.
    tied.forEach((k, key) => {
      const u = byKey.get(key);
      if (!u || !mine.has(k) || !isNT(key) || isNT(k)) return;
      const m = saysSo(u.text, k.split('.')[0]);
      if (m) put({ key, text: u.text, from: k, spans: [[m.index, m.index + m[0].length]], score: 9, kind: 'says' });
    });
    return [...best.values()].map((x) => Object.assign(x, { over: isNT(x.key) !== isNT(x.from) })).sort((a, b) => b.over - a.over || KIND[b.kind] - KIND[a.kind] || b.score - a.score);
  }
  return { find, quotedElsewhere };
}

// Topics of Torrey's whose name is not the word you would use.
const TOPIC_ALSO = [[/\bpray|\bintercess/i, /\b(?:for|on behalf of) (?!me\b|myself\b|my\b)\w+/i, 'Prayer, Intercessory'], [/\b(?:worry|worried|anxious|anxiety)/i, null, 'Care, Overmuch'], [/\bstrangers?\b|\bguests?\b/i, null, 'Hospitality'],
  [/\b(?:prophec|prophes|foretold)/i, /\b(?:jesus|christ|messiah)\b/i, 'Prophecies Respecting Christ'], [/\bgiving\b|\bgenerous|\bgave freely/i, null, 'Liberality'], [/\benem(?:y|ies)\b/i, null, 'Enemies'], [/\bforgiv/i, null, 'Forgiveness of Injuries'], [/\bforgiv/i, null, 'Pardon'], [/\bneighbou?rs?\b/i, null, 'Love to Man'], [/\blaz(?:y|iness)/i, null, 'Idleness and Sloth'], [/\bpatien/i, null, 'Patience'],
  [/\bthank/i, null, 'Thanksgiving'], [/\bafter (?:we|you|i|they|people|someone) die|\bafterlife/i, null, 'Resurrection, the'], [/\b(?:death|die|dying)\b/i, null, 'Death, Natural']];
/** The topics of a topic list (Torrey's: [{ name, refs }]) that a subject or a piece of writing is about: { name, refs }, the nearest first. */
export function topicsFor(text, topics, limit = 3) {
  const mine = new Set(words(String(text || '').replace(MARK, '')).filter((w) => !small(w.raw)).map((w) => w.r)), also = new Map();
  TOPIC_ALSO.forEach(([a, b, name]) => { if (a.test(text) && (!b || b.test(text))) also.set(name, 3); });
  const by = new Map();
  (topics || []).forEach((t) => {
    const ns = [...new Set(words(t.name).filter((w) => !small(w.raw)).map((w) => w.r))];
    if (!ns.length || !t.refs || !t.refs.length) return;
    let hit = 0;
    ns.forEach((r, i) => { if (mine.has(r)) hit += i ? 0.8 : 1; });
    const score = (hit ? hit / Math.sqrt(ns.length) + (hit >= ns.length - 0.3 ? 0.5 : 0) : 0) + (also.get(t.name) || 0);
    if (score < 0.7) return;
    const was = by.get(t.name);
    if (was) was.refs = [...new Set(was.refs.concat(t.refs))]; else by.set(t.name, { name: t.name, refs: t.refs.slice(), score });
  });
  const list = [...by.values()].sort((a, b) => b.score - a.score);
  return list.filter((x) => x.score >= list[0].score * 0.3).slice(0, limit);
}

/** What to ask an AI, when matching words is not enough. chapter: the chapter written out, or ''. */
export function askPrompt({ writing, name, chapter, question }) {
  if (question) return 'Use only the King James Bible. What does Scripture say about this?\n\n' + String(writing || '').trim() + '\n\n' +
    '1. Give the verses that speak of it most directly, then those that come close, and say which is which. Write each reference in full (1 Timothy 2:1), one to a line, with a few words on why it fits.\n' +
    '2. Look for the thought, not only the words: the KJV may say it another way.\n3. If no verse says it outright, tell me so. If you are not sure of a verse, leave it out.\n';
  return 'I am studying the King James Bible' + (name ? ', now ' + name : '') + '. Below is commentary I wrote. Use only the KJV.\n\n' +
    '1. For each thought in it, give the verses that say it, those in ' + (name || 'the passage') + ' first, then where the rest of Scripture quotes, fulfils or repeats it. Write each reference in full (Acts 8:32-35), one to a line, with a few words on why it fits.\n' +
    '2. Say which are direct quotations and which only share the idea.\n' +
    '3. Say plainly where my commentary claims something the text does not say, or gets it wrong.\n' +
    'If you are not sure of a verse, leave it out.\n\nMY COMMENTARY\n' + String(writing || '').trim() + (chapter ? '\n\n' + (name || 'THE CHAPTER').toUpperCase() + ' (KJV)\n' + chapter : '') + '\n';
}

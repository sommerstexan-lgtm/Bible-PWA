// Study step by step (v8.61.0). The owner's own way of studying, in his order: the outline, listen and read, a key point for each verse,
// each section, a few key words, Check, the teaching point, Wrap up. He said the app had become "over engineered" and only what matters
// should show: so one window says where a chapter stands and what comes next, and nothing optional is ever asked for.
// Only the words and the markup are here, with what follows from the numbers; app.js reads the study and opens each step.
export const STEPS = [
  { id: 'outline', name: 'Outline', go: 'Open the outline' },
  { id: 'listen', name: 'Listen', go: '▶ Listen' },
  { id: 'verses', name: 'Verses', go: 'Write key points' },
  { id: 'sections', name: 'Sections', go: 'Write the sections' },
  { id: 'words', name: 'Key words', go: 'Open Key words' },
  { id: 'check', name: 'Check', go: 'Check it' },
  { id: 'teaching', name: 'Teaching point', go: 'Open Teaching point' },
  { id: 'wrap', name: 'Wrap up', go: 'Wrap up' }
];
// Why study this way, in Scripture's own words. The owner asked for these to be prominent. Exact KJV: checks/study-plan-browser.js compares them.
export const WHY = [
  { say: 'Check what you hear', ref: 'Acts 17:11', key: 'act.17.11', text: 'searched the scriptures daily, whether those things were so.' },
  { say: 'Add nothing to it', ref: 'Proverbs 30:6', key: 'pro.30.6', text: 'Add thou not unto his words, lest he reprove thee, and thou be found a liar.' },
  { say: 'Do not twist it', ref: '2 Peter 3:16', key: '2pe.3.16', text: 'they that are unlearned and unstable wrest, as they do also the other scriptures, unto their own destruction.' }
];
export const WHY_HEAD = 'Know what scripture says before anyone tells you what it means';
export const WHY_TEXT = 'Tie every point you write to its verse. Then, when you hear a verse quoted, you can check it.';

export const whyHtml = (esc) => '<section class="sp-why"><h3>' + esc(WHY_HEAD) + '</h3><p>' + esc(WHY_TEXT) + '</p><div class="sp-quotes">' +
  WHY.map((q) => '<blockquote><b>' + esc(q.say) + '</b><span>“' + esc(q.text) + '”</span><cite>' + esc(q.ref) + '</cite></blockquote>').join('') + '</div></section>';

const day = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');

/** Where each step stands. n: { sections, mains, pairs, pairsDone, verses, noted, versesEnd, heard, read, words, check: { at, left, good } | null, changed, teaching, half, wrapped }
 *  → { outline: { done, say, optional }, … , next: the step to go on with, or '' when the chapter is finished }. */
export function stand(n) {
  const written = n.sections > 0 && n.mains >= n.sections, fin = !!n.wrapped;
  const st = {
    outline: { done: n.sections > 0, say: n.sections ? many(n.sections, 'section') : 'Your own, or ask Claude for one' },
    listen: { done: fin || written || n.heard > 0 || n.read, say: n.heard ? 'Heard ' + many(n.heard, 'time') : n.read ? 'You have read it' : 'As often as you need' },
    verses: { done: fin || written || n.versesEnd || n.noted >= n.verses, say: n.noted ? n.noted + ' of ' + many(n.verses, 'verse') + ' have a key point' : 'One key point for a verse, or none' },
    // The pairs are the next thing to do until the teaching point is written; a pair with no clear link never holds the chapter up.
    sections: { done: fin || (written && (n.pairsDone >= n.pairs || n.teaching)), say: n.sections ? n.mains + ' of ' + many(n.sections, 'section') + ' written' + (n.pairs ? ', ' + n.pairsDone + ' of ' + many(n.pairs, 'pair') : '') : 'What happened in each section' },
    words: { done: n.words > 0, optional: true, say: n.words ? many(n.words, 'word') + ' kept' : 'Only if one helps. None is fine' },
    check: { done: !!(n.check && (n.check.good || n.wrapped) && !n.check.left && !n.changed), say: !n.check || !(n.check.good || n.wrapped) ? 'Not checked yet' : n.check.left ? n.check.left + ' to look at' : n.changed ? 'You changed something since ' + day(n.check.at) : 'Nothing left, ' + day(n.check.at) },
    teaching: { done: n.teaching, say: n.teaching ? 'Written' : n.half ? 'Now write what we learn from it' : 'What scripture says, then what we learn' },
    wrap: { done: fin, say: fin ? 'Finished ' + day(n.wrapped) : 'One finished note, saved' }
  };
  const left = fin ? null : STEPS.find((s) => !st[s.id].done && !st[s.id].optional);
  st.next = left ? left.id : '';
  // Where he is in a step (step-place.js): "Verses 3:26".
  if (!fin) Object.entries(n.places || {}).forEach(([id, p]) => { if (p && p.label) st[id].at = p.label; });
  return st;
}

/** The row of steps over a screen. cur: the step this screen is. */
export const rowHtml = (st, cur, esc) => '<nav class="sp-row" aria-label="Study steps"><button type="button" class="sp-all" data-sp="all">☰ Steps</button><span class="sp-row-in">' +
  STEPS.map((s, i) => '<button type="button" data-sp="' + s.id + '"' + (s.id === cur ? ' aria-current="step"' : st[s.id].done ? ' class="is-done"' : '') + '>' + (s.id !== cur && st[s.id].done ? '✓' : i + 1) + ' ' + esc(s.name) + '</button>').join('') + '</span></nav>';

/** The window: why, what comes next, and every step. */
export function planHtml(title, st, esc) {
  const nx = STEPS.find((s) => s.id === st.next);
  return '<div class="panel sp-panel" role="dialog" aria-label="' + esc(title) + ', step by step"><div class="sp-head"><h2>' + esc(title) + ', step by step</h2><button type="button" class="close" aria-label="Close">×</button></div>' +
    whyHtml(esc) +
    '<div class="sp-next" role="status">' + (nx ? '<span>' + (st.outline.done || st.listen.done ? 'Next' : 'Begin here') + ': <b>' + esc(nx.name) + '</b>. ' + esc(st[nx.id].say) + '.</span><button type="button" class="sp-go" data-sp="' + nx.id + '">' + esc(nx.go) + ' ›</button>'
      : '<span><b>✓ ' + esc(title) + ' is finished.</b> Nothing is left to do.</span>') + '</div>' +
    '<ol class="sp-steps">' + STEPS.map((s, i) => '<li class="' + (st[s.id].done ? 'is-done' : '') + (s.id === st.next ? ' is-next' : '') + '"><button type="button" class="sp-step" data-sp="' + s.id + '"><span class="sp-n" aria-hidden="true">' + (st[s.id].done ? '✓' : i + 1) + '</span><span><b>' + esc(s.name) + (st[s.id].at ? '<small> at ' + esc(st[s.id].at) + '</small>' : '') + '</b><span class="sp-say">' + esc(st[s.id].say) + '</span></span></button>' +
      (s.id === 'listen' && !st.listen.done ? '<button type="button" class="sp-read" data-sp="read">I have read it</button>' : '') + '</li>').join('') + '</ol></div>';
}

/** The steps in the sidebar, always in sight: their names, what is done, and the next one in gold. */
export const sideHtml = (title, st, esc) => '<button type="button" class="sb-steps-h" data-step="all" title="Where you are, and why study this way">📋 ' + esc(title) + '</button>' +
  STEPS.map((s, i) => '<button type="button" class="sb-step' + (st[s.id].done ? ' is-done' : '') + (s.id === st.next ? ' is-next' : '') + '" data-step="' + s.id + '" title="' + esc(st[s.id].say) + '"' + (s.id === st.next ? ' aria-label="' + esc(s.name) + ', next"' : '') + '><span class="sb-step-n" aria-hidden="true">' + (st[s.id].done ? '✓' : i + 1) + '</span>' + esc(s.name) + (st[s.id].at ? '<small>' + esc(st[s.id].at) + '</small>' : '') + '</button>').join('');

// Check your writing: the verses behind a warning, to read there and then (v8.45.2): the one you named, and
// each one the words are really in, with them marked and its button beside it.

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Where the words (or the number) are in a verse: [[start, end], …], in order, none overlapping.
export function spansIn(verse, iss, numberHits) {
  let out = [];
  if (iss.number && numberHits) { const hit = numberHits(iss.number); out = hit ? hit(verse).map((x) => (Array.isArray(x) ? [x[0], x[1]] : [x.start, x.end])) : []; }
  (iss.find || []).forEach((p) => {
    const m = verse.match(new RegExp('(?<![A-Za-z0-9])' + p.split(' ').filter(Boolean).map((w) => [...w].map(reEsc).join("['’]?")).join('[^A-Za-z0-9]+') + '(?![A-Za-z0-9])', 'i'));
    if (m) out.push([m.index, m.index + m[0].length]);
  });
  out = out.filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  return out.filter(([a], i) => !i || a >= out[i - 1][1]);
}

// The verses a warning is about: { named, there } (keys), at most 4 of each.
export const versesOf = (iss) => ({ named: (iss.named || []).slice(0, 4), there: (iss.keys || []).slice(0, 4), more: Math.max(0, (iss.named || []).length - 4) });

// o: { text(key), ref(key), esc, attr, numberHits, button(fix index) → its html }
export function proofHtml(iss, o) {
  const v = versesOf(iss);
  const row = (k, cls) => {
    const t = o.text(k) || '';
    if (!t) return '';
    let h = '', at = 0;
    spansIn(t, iss, o.numberHits).forEach(([a, b]) => { h += o.esc(t.slice(at, a)) + '<mark class="rc-mark">' + o.esc(t.slice(a, b)) + '</mark>'; at = b; });
    const fi = cls === 'is-there' ? (iss.fixes || []).findIndex((f) => f.key === k) : -1;
    return '<div class="vp-row ' + cls + '"><p class="vp-t" data-vkey="' + o.attr(k) + '"><b>' + o.esc(o.ref(k)) + '</b> ' + h + o.esc(t.slice(at)) + '</p>' + (fi >= 0 ? o.button(fi) : '') + '</div>';
  };
  const named = v.named.map((k) => row(k, 'is-named')).join(''), there = v.there.map((k) => row(k, 'is-there')).join('');
  if (!named && !there) return '';
  return '<div class="vp">' +
    (named ? '<p class="vp-h vp-no">✗ The verse you named</p>' + named + (v.more ? '<p class="vp-more">and ' + v.more + ' more</p>' : '') : '') +
    (there ? '<p class="vp-h vp-yes">✓ Where ' + (iss.number ? 'the number is' : 'those words are') + '</p>' + there : '') + '</div>';
}

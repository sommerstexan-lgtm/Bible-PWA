// ---------- What was corrected, and why (v8.54.1) ----------
// A list of corrections (studies/fixes) may give the reason for each: { find, text, why }. The owner asked to see what he had missed, so
// he can learn from it. The words that change are marked: what he wrote, what it becomes, and the reason with its verse.
const words = (s) => String(s).split(/(\s+)/);
// The words both have at the start and at the end are left plain; those between are marked.
export function marked(was, now, esc) {
  const a = words(was), b = words(now);
  let i = 0, j = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const one = (x, tag) => { const m = x.slice(i, x.length - j).join(''); return esc(x.slice(0, i).join('')) + (m.trim() ? '<' + tag + '>' + esc(m) + '</' + tag + '>' : esc(m)) + esc(x.slice(x.length - j).join('')); };
  return [one(a, 'del'), one(b, 'ins')];
}
export const hasWhy = (data) => !!(data && data.fixes.some((f) => f.why));
export function whyHtml(data, esc) {
  return '<ol class="corr-why">' + data.fixes.filter((f) => f.why).map((f) => {
    const [was, now] = marked(f.find, f.text, esc);
    return '<li><p class="cw-was"><b>You wrote</b> ' + was + '</p><p class="cw-now"><b>Corrected</b> ' + now + '</p><p class="cw-why"><b>Why</b> ' + esc(f.why) + '</p></li>';
  }).join('') + '</ol>';
}

// The numbers on Chapter study's buttons (v8.53.2). A button says what its own screen says when it opens, and names what it counts:
// the Shape button once said "0 of 3" (pairs) while Shape said "2 of 3" (boxes of A / A′), and work done looked lost.
// units: studyUnitWriting's { name, done, total }. Guarded by checks/tile-counts-browser.js.

/** The pair to go on with: the one you are on when it is begun and not finished, else the first begun, else the first not written. */
export function pairToWrite(units, here) {
  const open = units.filter((u) => u.done < u.total), begun = open.filter((u) => u.done > 0);
  return begun.find((u) => here && u.name.split(' / ').includes(here)) || begun[0] || open[0] || null;
}
export function shapeSub(units, here) {
  if (!units.length) return 'Pairs side by side';
  const u = pairToWrite(units, here), all = units.filter((x) => x.done >= x.total).length;
  if (!u) return '✓ ' + units.length + ' of ' + units.length + ' pairs';
  if (u.done) return u.name + ' · ' + u.done + ' of ' + u.total; // short: the button is narrow, and a cut-off count is no count
  return all ? all + ' of ' + units.length + ' pairs done' : 'Start with ' + u.name;
}
/** m: wsgModel's { items, done }, what the Word study window counts at its top. */
export const wordsSub = (m) => (!m || !m.items.length ? 'No words yet' : (m.done === m.items.length ? '✓ ' : '') + m.done + ' of ' + m.items.length + ' words');

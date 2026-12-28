// ---------- Wrap up: a sentence is not said twice (v8.11.4; its own file, and mended, v8.55.1) ----------
// blocks: [{ heading, body }], in the order they are read. Guarded by checks/writing-check.mjs (part 9).
export function wrapDedupe(blocks) {
  const seen = new Set();
  const norm = (x) => String(x).toLowerCase().replace(/^\s*[a-z][a-z’' ]{0,30} — /, '').replace(/\b(?:[1-3]\s)?[a-z]+\s\d+\s*:\s*\d+[a-d]?\b/g, ' ').replace(/[^a-z]+/g, ' ').trim();
  return blocks.map((bl) => {
    // The teaching point is made of what the boxes say: it never takes a sentence out of its own box (Ezra 9: C′ lost its opening, and
    // A / A′'s one sentence became "Ezra 9:12 (quoted above)").
    if (/^The teaching point/.test(String(bl.heading || ''))) return bl;
    if (/^Back to the center/.test(String(bl.heading || ''))) return bl; // v8.46.0: the center keeps its verse, not "(quoted above)"
    const lines = String(bl.body || '').split('\n').map((line) => {
      if (!line.trim()) return line;
      const sents = line.match(/[^.!?]+[.!?]+["”’)]*|[^.!?]+$/g) || [line];
      const kept = sents.filter((x) => {
        const n = norm(x);
        if (n.split(' ').length < 6) return true;
        if (seen.has(n)) return false;
        seen.add(n);
        return true;
      });
      if (!kept.length) {
        const ref = (line.match(/(?:[1-3]\s)?[A-Z][a-z]+\s\d+\s*:\s*\d+[a-d]?/) || [])[0];
        const lab = (line.match(/^\s*([A-Z][A-Za-z’' ]{0,30}) — /) || [])[1];
        return ref ? (lab ? lab + ' — ' : '') + ref + ' (quoted above)' : null;
      }
      return kept.join('').trim();
    }).filter((x) => x !== null);
    return Object.assign({}, bl, { body: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() });
  }).filter((bl) => bl.heading || bl.body);
}

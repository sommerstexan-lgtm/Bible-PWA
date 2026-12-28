// ---------- 💬 Ask Claude, on every study box (v8.55.0) ----------
// The owner wrote a box, was not sure of it, or could not write it at all, and had to copy the question, his words and the verses into
// Claude himself. This writes all of it: what the box asks, the box's own verses under their section letters, and what he has so far.
// Nothing is sent by the app: the question is copied, and he pastes it. Guarded by checks/ask-claude-browser.js.

/** Questions that look past the box's own verses: they need the rest of the chapter too. */
export const looksBeyond = (question) => /^(Connects|Toward the center|In the whole chapter|How is “)/.test(String(question || ''));

const QUOTE = 'Quote the KJV exactly, word for word, in double quotation marks, each quotation with its verse after it in brackets, like (Genesis 1:1).';

/** text: what is in the box; where: "A / A′ of Ezra 9"; question: what the box asks; parts: [{ label, verses: [{ ref, text }] }]; rest: the
 *  other verses of the chapter, for a question that looks beyond the box; whole: a finished note, not the answer to one question. */
export function askClaudePrompt({ text, where, question, parts, rest, whole }) {
  const mine = String(text || '').trim();
  const lines = (vs) => vs.map((v) => v.ref + ' ' + v.text).join('\n');
  const verses = parts.map((p) => (p.label ? p.label + '\n' : '') + lines(p.verses)).join('\n\n');
  return 'I am writing ' + (whole ? 'my note on ' : 'commentary on ') + where + ' and need help getting it right. Use only the King James text below.\n\n' +
    (question ? 'WHAT THE BOX ASKS\n' + question + '\n\n' : '') +
    (mine
      ? '1. First give me my note corrected, ready to copy and paste into my study: plain words, no headings, no bold. ' + (question ? 'It must answer what the box asks. ' : '') +
        'Keep my thought and my own words wherever they are right, and about the same length. Change only what the verses do not say, what goes further than they do, a wrong person, number, place or order of events, a wrong word, and what is hard to follow.\n' +
        '2. Under it, list what you changed: my words, the verse that shows it, and why, in a few words each.\n' +
        QUOTE + ' Do not praise it. Where something is only a matter of opinion, leave my words alone. If nothing is wrong, say so and do not rewrite it.\n\n' +
        'WHAT I WROTE\n' + mine
      : 'I could not write this one. Write it for me to start from, ready to copy and paste into my study: two to four plain sentences, no headings, no bold, that answer what the box asks and say no more than the verses say. ' +
        QUOTE + ' If the verses do not answer it, tell me so instead.') +
    '\n\nTHE VERSES (KJV)\n' + verses + (rest && rest.length ? '\n\nTHE REST OF THE CHAPTER (KJV)\n' + lines(rest) : '') + '\n';
}

// ---------- Does it say more than the verses say? (v8.54.0) ----------
// The checks in this app compare words. They cannot tell that "they met no enemies" is not what "he delivered us from the hand of the
// enemy" says: that takes a reader. This writes the question for an AI, with the box's own words and its own verses, and asks only for
// what is wrong. Nothing is sent by the app: the question is copied, and you paste it.

/** text: what is in the box; where: "B, Ezra 8:15–20"; verses: [{ ref, text }] */
export function meaningPrompt({ text, where, verses }) {
  return 'I wrote the note below on ' + where + '. Check it against the King James text under it, and nothing else.\n\n' +
    'Tell me only what is wrong. For each one give my words, the verse that shows it, and the fewest words that put it right:\n' +
    '1. Anything I say that the verses do not say, or that goes further than they do.\n' +
    '2. A wrong person, number, place or order of events, and anyone the verses name that I left out of a list.\n' +
    '3. An English word that means something other than what I plainly meant.\n' +
    'Do not rewrite my note, do not praise it, and do not add thoughts of your own. If a point is only a matter of opinion, leave it out. If nothing is wrong, say so.\n\n' +
    'MY NOTE\n' + String(text || '').trim() + '\n\nTHE VERSES (KJV)\n' + verses.map((v) => v.ref + ' ' + v.text).join('\n') + '\n';
}

/** A note long enough to say something of its own. */
export const worthAsking = (text) => (String(text || '').replace(/["“][^"“”\n]*["”]/g, ' ').match(/[A-Za-z]{2,}/g) || []).length >= 12;

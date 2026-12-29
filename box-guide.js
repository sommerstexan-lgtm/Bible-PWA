// What to write in each box (v8.70.0): one wording for every writing screen. The owner: "a much better message must appear above the text box for
// what the commentary should be about, without that, consistency and clarity breaks down". So above every box: whose box it is (section and
// verses), then what to tell, in the same order: who, what, why. Never only as grey words inside the box: they are gone once you type.
export const POINT_SAY = 'Tell what happens in this verse: who speaks or acts, what he says or does, and why, if the verse tells you. One sentence is enough.';
export const guide = {
  /** o: { ref: 'Nehemiah 1:11a', label: 'B′' or '' , half } */
  verse: (o) => ({ title: 'Your note on ' + o.ref + (o.label ? ', in section ' + o.label : ''), say: o.half ? POINT_SAY.replace('in this verse', 'in this part of the verse').replace('the verse tells', 'it tells') : POINT_SAY }),
  section: (o) => ({ title: 'Your commentary for ' + o.label + ', ' + o.ref, say: 'Tell what happens here: who speaks or acts, what they say or do, and why, if the verses tell you. One to three sentences.' }),
  pair: (o) => ({ title: 'Your commentary for ' + o.a + ' beside ' + o.b, say: 'Tell what changes from ' + o.a + ' to ' + o.b + ', or what ' + o.b + ' adds. One or two sentences. If you see no clear link, leave it empty and go on.' }),
  says: () => ({ title: '1. What does scripture say?', say: 'Tell what happened, with the verse after each point: 2 to 4 sentences.' }),
  learn: () => ({ title: '2. What do we learn from it?', say: 'Tell what it teaches about God, and what to do: 1 or 2 sentences.' }),
  word: (o) => ({ title: 'Your note on “' + o.word + '”', say: 'Tell what this word helps a reader see in the chapter. One or two sentences.' })
};
export const guideHtml = (g, id, esc) => '<label class="bg-t" for="' + id + '">' + esc(g.title) + '</label><p class="bg-s">' + esc(g.say) + '</p>';

# Working on this app

Before every commit, run all the checks and fix anything they flag:

    bash checks/run-all.sh

Study time (v8.30.0) is guarded by checks/study-time-browser.js: it asks after a minute of studying, pauses after 5 minutes away at the last action, and never counts General notes or menus.

GitHub runs the same checks on every push (.github/workflows/checks.yml); a red X on a commit means something broke.

## Highlighting: rules that keep it working

Highlighting comes from many sources and shows in many places. These rules are enforced by
checks/highlight-rules.js, checks/highlight-engine.mjs and checks/highlight-browser.js:

- Save highlights only with `hlSet(key, ranges)`, never `storage.setHighlights` directly. hlSet repaints
  every place the verse is shown (Chapter study cards, Shape, Word study, clips, search results).
- A redraw of the current chapter must keep the reader's place: `renderChapter(book, chapter, { preserveScroll: main.scrollTop })`.
  With no options it jumps to verse 1.
- Anything new that shows verse text: give the element `data-vkey="book.ch.v"` (or use a verse-number
  element listed in `GL_NUM_SEL`) so the painter colors it.
- The verse-number tap uses, in this order: structure words (quoted in structure notes, with word forms),
  its own rules (analyze.js suggestWordSpans), and the word study / Shape words (Studied). Keep all three.
- Nothing may cover the color tray's Keep / Clear / Done buttons (the status message has pointer-events: none).
- When the tap's suggestions change on purpose (a new rule, corrected KJV text), the engine check lists
  every changed verse. Look at the list, then save it: `node checks/highlight-engine.mjs --update`.

## Versions

Bump the version in app.js (APP_VERSION), version.json, index.html (?v= twice) and sw.js (header and
CACHE_NAME), and add a "## New in X" entry at the top of README.md.

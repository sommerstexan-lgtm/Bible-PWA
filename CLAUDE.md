# Working on this app

Before every commit, run all the checks and fix anything they flag:

    bash checks/run-all.sh

Study time (v8.30.0) is guarded by checks/study-time-browser.js: it asks after a minute of studying, pauses after 5 minutes away at the last action, and never counts General notes or menus. Its card stands in the middle (he missed it elsewhere), but never on a writing box (`stPlaceCard`), goes when the clock is started any other way, and never counts time from before a pause. The minutes of both, or off (v8.85.0, `stAskMin`, `stPauseMin`), are set in the top bar's Study time panel and in Settings with the same rows (`stSetHtml`): he could not find them in the sidebar.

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

## app.js: split it gradually

app.js is one large file (~39,000 lines). The owner chose to split it gradually, never in one big
rewrite: when you work on an area, move that area's self-contained code into its own module (as
ref-check.js, writing-check.js and structure-shape.js already are), test it, and ship it with that
change. Keep each move small enough to test fully; leave untouched areas where they are.

## Going to a box and coming back

Every screen that sends you to a box uses gdcGo with `back` and a `backLabel` worded
"← Back to <screen>" (Shape, Still to write, Check your writing, Wrap up, Teaching point, Word study,
Fixes). The bar over the box shows "from <screen>" from that label. Never send someone to a box
without a way back, and never add a second back button (no floating pills where the bar has one).

A screen that sends you to write in a Chapter study box must get Chapter study from
`ensureChapterStudyFor(bookId, chapter)`: it opens it, brings it back when minimized or set aside, or
moves it to the right chapter. Never tell the person to "open it from Chapter study" instead.
checks/write-handoff-browser.js opens Shape every way it can be opened (sidebar, the Shape button,
Chapter study, another chapter) and Still to write, and fails unless each ends in the box.
A word tapped in verses shown over your study (Word study's sections, Guided) opens the word card;
its ✍️ fills the note under those verses (`phBoxFor`), never only "the box you were last in", and its
🔤 Interlinear passes that box on as `target`. The same check (case 6) guards this.
Over every box's verses, "📖 Your words in X" (word-strip.js, filled by `wsxFillAll` from
`gdcFocusVersesHtml`'s `.yw-host`) lists the studied words there; a strip word or a green-outlined
word opens your study of it in place (not the dictionary card): under the tapped verse, your notes
first, with ✍️ Back to my writing restoring the box's cursor and scroll. While a box is shown alone
(`cs-focus`), the message line keeps `overlay._csFocusMsg`; never let a refresh replace it.
Case 7 of checks/write-handoff-browser.js guards all of this.

## The sidebar is about the chapter in the reader

A sidebar tool that works through Chapter study gets it from `openChapterStudyForShell()`, which moves it to
`currentBookId`/`currentChapter`. Never use the open Chapter study's chapter as it is: it may have been left
on another one. `applyChapterStudySwitch` saves everything, closes the old chapter's windows
(`closeStudyWindowsOf`: add any new study window there) and takes the reader along. Only one Chapter study
exists at a time (`openChapterStudy` reuses it). Literary structure boxes also have the class `cs-answer`:
for the Key verse boxes use `textarea.cs-answer:not(.cs-struct-answer)`.
Closing Chapter study never moves the reader to another chapter (that is also the chapter the app reopens on),
and a screen that takes you to another chapter to write puts you back where you were.
Guarded by checks/sidebar-chapter-browser.js; a new tool in "Study this chapter" must be added to it.

## Key verse check

keyverse-check.js finds Key verse answers that the old fault saved over and puts the originals back
(`kvLoad`, `kvSave` in app.js). It never opens by itself (the owner found that an interruption): only from Backups.
Until it is settled (`kjv-backup-kvcheck`, or `kvSettled()` finds no damage) no automatic backup is removed.
Guarded by checks/keyverse-browser.js.

## The opening screen

boot-steps.js lists what `init()` checks, over the app, until all of it is finished. Anything new that runs at
start and could open a window or reload must be a step there (`bootStep` … `bootDone` with what was found), never
a timer that goes off while the person is already working. Say only what was really checked, and give anything
that can hang a limit (`within`). Guarded by checks/boot-browser.js.

## What the app writes into a box

Anything the app writes for you into a box (a word's Hebrew and its renderings from the Interlinear,
the word card or Your words) speaks only of the verses that box is about: `csBoxScope(dataset or go,
textarea)` gives them (a section, part, pair, or a key word's section note). Renderings go through
`il.wordNote({ scope, refOf: phCompact })`: never a whole-chapter list in a section's box, never a bare
"v2" (always "Ezra 5:2"), and a meaning in ‘single quotes’ (double quotes are read as quoting the KJV).
Check your writing gets the same scope (`rcCtxFor`, `rcCheckStudy`) and flags an old whole-chapter
sentence with a fix. Guarded by checks/writing-check.mjs (part 3) and write-handoff-browser.js (6, 6b, 8, 9).

## Back

The Back steps (`navStack`) are kept on the device by back-place.js, with the study screen that is open
(`backStudyNow`), so a restart never loses the way back. A new study screen must be added to `backStudyNow`
and `backToStudy`. Nothing opens by itself after a restart. Guarded by checks/back-browser.js and checks/back-update-browser.js.

A look-up (search, cross-reference, a word's verses) remembers where you are with `navPush`, never `navStack.push`: Back leads
to the chapter on the study clock, and a chapter only looked up (`step.to`) is no step. Guarded by case 6 of back-browser.js.
In the chapter on the clock, running or paused, steps to other chapters are used up (`navTidy`, case 7), leftovers of older versions too.
Every change of chapter passes `navLeave` (in `renderChapter`, and `changeChapter` for Next and Previous, v8.49.4), so Books, Next, links and notes make a step too, and when a study
screen was open in the last minutes (`backStudied`, noted before each tap) the step is that screen, word and box. Never add a way to
change chapter that goes round `renderChapter`. Guarded by back-anywhere-browser.js.
A step to the chapter you are in is used up too, unless the look-up stayed within it (`step.here`, case 8: Back then names the verse).

This has broken for the owner before. Rules: a step comes off `navStack` only in `goNavBack`, after its screen is
open, or when you are already there (`bp.atTop`, `navTidy`); a step keeps the box, cursor and unsaved words (`bp.boxOf`, `bp.toBox`); what earlier versions saved under
`kjv-back` must always be readable (the check holds their exact words: never edit them to make it pass).

A verse's note (`openNote`, `_vnStop`) is a study screen like the others (v8.89.0: he wrote on 8:16, searched, and landed on his note on 8:2): kind `note`, with the window under it (`under`). `jumpToRef` saves and puts away
the note and step windows (`stepWindows`), so the verse looked up is seen, and Back opens them again. Never two notes at once. Guarded by checks/back-note-browser.js.

## Floating "Back to …" buttons

Make every one with `backPill` (back-pill.js), never by hand: it has the way back and a ✕ (the owner asked: "when I don't plan to return").
✕ only removes the button. They stand above the narrator bar (`body.narr-on`). Guarded by checks/back-pill-browser.js.

## ☀ Daily listening

daily-listen.js: the owner's morning readings (`kjv-daily-listen`, in every backup), opened from the clock row, verse Tools and the sidebar. It shows
the words in its own window, so the reader's chapter, Back steps and study clock never move. Its verses are numbered as the narrator's units
(`data-u` = `seg.unit`) and laid out in the order they are read (`layout`, `req.orderRead`): the narrator's one Order setting, Structure or Text
(the owner asked for it), changed in the window or on the bar, also in the middle of a verse. Guarded by checks/daily-browser.js.

## The whole document

whole-note.js is the one-page editor for a chapter's General Note, opened from Wrap up (`openWholeDocument`).
A note saved there has `wholeDoc`: `wrapSaveGeneralNote` keeps its text at every wrap-up, and only `opts.rebuild`
makes it from the boxes again. Never replace a General Note's text at wrap-up without `wd.addVersion` (`docVersions`).
Anything there that replaces the page asks first and can be undone. Guarded by checks/whole-note-browser.js.

## Quotation marks and scripture in a note

quote-check.js feeds ✓ Check writing and Check your writing: open quotation marks, KJV words with none, a quote with
no verse, and a point with no scripture quoted (with a verse from the box's own section to add). Its fixes are
guesses (`guess: true`): never put in by a "Fix all". Guarded by checks/writing-check.mjs (part 4).

## The verses behind a warning

verse-proof.js shows, in Check your writing, the verse named (`iss.named`) and the ones the words are in (`iss.keys`), with
the fix's button beside its verse. A new warning that says a verse is wrong must give both. A verse written after one
quotation belongs to that one: a fix for another quotation adds its own (ref-check.js `taken`). Guarded by
checks/writing-check.mjs (part 5) and checks/check-mark-browser.js (2).

A verse in words (v8.84.2): `VERSE_WORD`, `verseSlip` and the `words` form in ref-check.js's findRefs; a new way of writing a verse goes there, and quote-check.js's `REFS`
must know it too. writing-check.mjs part 12 lists every form.
No fix may undo another (v8.84.1): a verse that another quotation rests on (`rests`) is never changed, the missing one is added after its own
quotation. "7:71 and 72" is two verses (`AND_V`), unless a thing counted follows (`AND_WORDS`). writing-check.mjs part 11 taps every fix until it ends.
With a verse on both sides of a quotation, `beside` (ref-check.js) takes the one after it, unless the sentence begins verse first. The owner writes
"A" (Ezra 8:35) "B" (Ezra 8:36): it read B against 8:35. writing-check.mjs (part 6) tries hundreds, right and wrong. A verse quoted in two boxes is no copy, nor is the app's own "means here" line (`ownWords`).

"It is right" is saved under the words of the warning (`rcRightKey`): when you reword one, give it `of`, the old words, or everything the owner settled comes back.
Too many false alarms made him settle a real typo: every false alarm costs a true one.

## Before the public

A false alarm is a bug: run the writing checks over whole real studies before changing their rules, and add the case to
checks/writing-check.mjs. A new outside address or source must be named in `openAbout` (checks/first-visit-browser.js looks).
The owner's backup and private notes never go in this repository, not even as a fixture.

## Corrections sent for a chapter

In chat, always the same way (the owner asked for consistency, Jan 1, 2027): the numbered steps (6 Check, 💬 Read it all for meaning, paste, ✓ Put it in, Done), then one copy block in the READ / BOX / WRONG / RIGHT / WHY / VERSES / CORRECTIONS form. Never as an attached file.

Never send the owner a list of things to copy, paste or change by hand. Put corrections in studies/fixes/<name>.json
({ key, label, fixes: [{ find, text, note? }] }) and name it in studies/fixes/index.json: Chapter study offers them in one
tap (corrections.js; `corrPutIn`), boxes and General Note together, with Undo. Check first that every `find` is in the
owner's text, and that running the list twice changes nothing. Give each its `why`, with the verse (corr-why.js shows them before and after:
the owner asked to see what he missed, to learn from it). The app asks for the list
again on coming back to it and every minute (`lookAgain`): never keep "none" for as long as it is open (the owner's never showed). Guarded by checks/corrections-browser.js.

## The ✓ on Check

check-mark.js remembers each chapter's last check with a print of the words it read; the Check button in Chapter study's
row shows ✓ only while the writing is still those words, nothing at all is listed (errors and small things), and every box was read for meaning
(v8.57.0: `meaning`, `markRead`, box by box; a box changed by hand is to be read again, one mended by the app or by an accepted correction is not). Ezra 9
had its ✓ with 20 mistakes in it: never let one mark stand for both. A new rule in the checks: raise RULES in check-mark.js, or old ✓s stand for what was never looked at. Never show
it from a check that failed or read nothing. Everything Check your writing lists must have a way to settle it (a fix, or
"It is right" / "Leave it as it is"), or a chapter could never get its ✓. Guarded by checks/check-mark-browser.js.

## What you wrote can be changed where it is shown

A screen that shows the owner's writing read only must show at once how to change it: Edit at the top, in sight on every screen size however long
the writing, and a tap on the words opens their box at that word (Teaching point). His did neither and cost him his time.
Guarded by checks/edit-browser.js; add a new read-only view of his writing to it.

## Numbers on buttons

A button that shows a count must show the one its own screen shows when it opens, taken from the same function (study-counts.js), and name
what it counts: "0 of 3" pairs beside Shape's "2 of 3" boxes looked to the owner like lost work. Work done never shows as "0 of".
A new count on a button must be added to checks/tile-counts-browser.js, which opens every screen after every box written and compares.

## The gold tab (Collected verses)

The gold tab (`refreshCollectChip`) shows only while verses are collected: never for an empty list, whatever box the cursor is in.
Guarded by checks/collect-browser.js (4), which puts the cursor in every kind of writing box with nothing collected.

## Find verses

find-verses.js looks (no page in it; checks/find-verses.mjs holds what it must find for real commentary), find-verses-view.js is the window.
Its button is placed with ✓ Check writing (`fvPlace`), so it is on every writing box; a General note has its own. It matches words and
cross-references: never word the screen as if it knew what a verse means. Topics are Torrey's (`topicsFor`; `TOPIC_ALSO` for a
topic you would call something else), thoughts the KJV words otherwise are in `WORDINGS`. With no box (sidebar) a verse is collected or opened.
A new group of words in `ALIKE` is words only, never a doctrine.
Guarded by checks/find-verses-browser.js, which also scrolls every kind of window and fails when anything shows above its title.

## Restore

`importAllData` puts in only what is in the file, so a small file with a few chapters is a safe way to send the owner finished work (he asked for
that instead of tapping corrections in chapter by chapter). Outlines and key words saved later than the device's win; newer ones on the device
stay, and `importAllData` returns them (`kept`) for the window to name. A record with `patch` fills single boxes and leaves all else he wrote: use that to
send the owner lines for a chapter he is still writing in. The window closes Chapter study before and reloads after: its copy in memory (`structDraft`) once
went over three restored lines. Guarded by checks/restore-browser.js.

## Wrap up
It shows its progress beside the button (`say`), never blocks saving once the check is done, and never asks for what a chapter can be finished without
(more key words, the optional point). v8.68.0: it lists only what is not done (done is one line), the note is folded, and the last screen says finished, with his lesson and nothing to do but
go on: never add a list there. Still to write never lists a key word. Guarded by checks/wrap-browser.js.

## The guide

guide.js is the window, guide-pages.js the words, guide/*.webp the pictures (Psalm 1 with a study made up for it: never the
owner's). A new sidebar tool needs a page; a renamed button must be renamed there; a screen that changes much needs a new
picture. Write for someone who has never seen the app: plain words, one step at a time. The way back to the guide is the
chip beside the clock, not a Back step. Guarded by checks/guide-browser.js.

An outline never depends on AI: the owner asked that someone who will not use it can do it by hand (page `outline-by-hand`, opened by `STRUCT_HOW` wherever an outline is typed). Wherever AI is offered
for an outline, this way stands first. Guarded by checks/guide-browser.js (4).

## A note sent to the owner

add-note.html saves one note into General notes from a link: the note is in the part after #, so it never reaches a server or
this repository. It shows the note, saves only by its button, and never writes over one. Guarded by checks/add-note-browser.js.

## Quotations and their verses (quote-check.js)
Each quotation needs its own verse; a finding never goes away because of what is written after it, except by its own verse or "and"/"or"/a
comma joining it to the next (`named`, `JOINED`). The owner lost fixes to looser rules four times. checks/writing-check.mjs types hundreds of
quotations letter by letter to hold this, with other verses written after them and before them (v8.51.1: a verse ahead counts only in the same
sentence, one in brackets only right before; the fifth time the owner lost a fix). verse-offer-browser.js types his note in Shape's word tray. A new false alarm is answered in `whereOf`, not by loosening `named`.

## Mistakes show while he writes
The owner found his mistakes hours later, in Check: never again. The strip under a box (`rcAttach`, `rcPaintStrip`) shows everything Check your writing would say of that
box, mistakes first, three small things at most (`view.all` for the rest); `liveIssues(…, settled)` holds back only the sentence he is still in. A new rule goes in
writing-check.js, quote-check.js or ref-check.js, so all three places have it, never in Check alone. Rules are tried on whole real studies first: none of these may
speak up over right writing. Meaning cannot be checked by rules: meaning-check.js writes the question for an AI; never say the app checked it.
Anything that changes words in many boxes goes through `replaceSafe` (replace-safe.js): it never puts a verse's name inside a quotation.
Guarded by checks/writing-check.mjs (part 7) and checks/live-slips-browser.js.

## 💬 Ask Claude
ask-claude.js writes the question for a box (what it asks, its verses by section, his words, or a request for a draft when it is empty); `askPlaceOf`
and `ASK_BOXES` in app.js say which boxes have it and which verses are theirs. He got stuck on "How they correspond" and the box offered no help: a new
kind of commentary box must be added to `ASK_BOXES`. It must show on an empty box, without opening ✓ Check writing first. The address opened never
holds his words. Guarded by checks/ask-claude-browser.js.

## 💬 Read for meaning
read-chapter.js writes the question for a whole chapter and reads the answer (`parseAnswer`, `placeOf`: only where the words stand in exactly one place);
read-chapter-view.js is the window; `readChapterOpen` in app.js gives it the boxes. Ezra 9 passed Check with 20 mistakes in it, 16 of them in word notes:
every box must go out, also a new kind (`rcStudyBoxes`). The owner decides each correction by itself: never a button that puts them all in, and never
say a chapter is right because it was read. Verses shown are the app's own KJV. Guarded by checks/read-chapter.mjs and checks/read-chapter-browser.js.

## A section's own verses
section-check.js: a Main point that begins with the verses of the section beside it. Verses of its partner (A and A′), or further off, are right writing.
`csBoxScope(...).main` gives it the sections. Before changing it, run it over every study in studies/notes (writing-check.mjs, part 10): none may be flagged.

## A Hebrew word's meaning into its note
verse-meaning.js: the word beside "In X" (`.vm-chip`) opens a card for that section's verses, and a tap writes the line in that section's note (`putIn` in
`wsEditor`): with the verse's own English word, over an older line for the same Strong's number. Never "the box you were last in" where a note is meant.
`wsEditor` is drawn again whenever a note is saved: what is open or half typed must be kept (`wsLexKeep`), and a button near a note keeps the cursor there
(`onmousedown` … `preventDefault`), or the save on leaving it eats the tap. Guarded by checks/verse-meaning-browser.js.

## A verse's note
verse-note-view.js: the owner writes one key point per verse here (or none) and asked for a screen that keeps him focused. The verse, the question, the
box, and the verse before and after stay in sight on his Chromebook with the narrator bar open; anything new goes under "More for this note". Its Next
saves first and stays if it cannot. v8.82.0: "Also in this chapter" (verse-repeats.js) is one line under the note, by his choice never a column: here he says what one verse says, comparing is Sections. It never
explains, links or writes, and everything above stays in sight with it. The word tapped is marked in his own verse too (`::highlight`, so his colors and the verse are not touched), and that verse stays in sight. Not in All verses, where the whole chapter is on the page. `POINT_Q` is the one wording of the question, also in Chapter study's verse notes. Guarded by checks/verse-note-browser.js.

## 📋 Step by step
study-plan.js has the steps, the scriptures for studying this way (`WHY`, word for word) and what each number means (`stand`); app.js counts (`planNumbers`) and opens
(`planGo`). The order is the owner's own (Dec 29, 2026). It asks only for what a chapter needs: Key words are optional and never "next". A step opens where there
is something to write, with the window of the step before closed (`closeStudyWindowsOf`: Word study once covered the box). An outline is never spoken of as scripture.
Built so far: the plan, the Verses screen, Sections, Key words and Teaching point; the others still open the older screens.
The eight steps stand at the top of the sidebar (`sbPaintSteps`, `sideHtml`), above everything but Back, and must all be in sight when the app opens on his screen (1366 × 599
with a Back button and an alarm set): he could not find Sections. A step is a sidebar tool too, so Find a tool knows it.
Guarded by checks/study-plan-browser.js.

## Sections (section-view.js)
One section and one box, or a pair side by side in his own words (`openSections` in app.js; stops 'e3' = section, 'g1' = pair). It writes only in Chapter study's own
Main point (`answers[0]`) and In one sentence (`groups[].answers[3]`), through `studyEnsureDraft`, and puts the same words in the box drawn under it: never a second copy.
The left side is each verse with his note right under it, never one or the other; the box is titled with its section and verses (v8.69.2: he was sent to the screen of boxes and lost his time). Never add a box here: whatever is written in the other boxes is named ("You also wrote here") and opened with the way back. × leaves the reader, not Chapter study.
Guarded by checks/sections-browser.js.

## Teaching point (teaching-view.js)
Two boxes, one text: `s.teaching.text` is the only copy, the lesson first, then "What scripture says: …" (`splitTeaching`, `joinTeaching`). A text without that mark is from before: all of it
is the lesson, never cut or moved, and opening the screen must not change a letter. `halfTeaching` (no lesson yet) is never "written" in any count: he once took the support for the
teaching point. `openTeachingPoint` leads here; the long view opens only with `{ full: true }` or for the 2-sentence point. Guarded by checks/teaching-browser.js.
v8.81.0: he wanted verses for his points and the left column only let him read them. Its Verses tab (chapter-verses.js) puts them in at the cursor of the box he was in last, so Ctrl+Z takes them back. This chapter only (his choice), the rest is Find verses.
It compares words: never say a verse supports or proves a point. `fit` keeps both boxes in sight on his screen; anything new in the right column must leave them so. Guarded also by checks/chapter-verses.mjs.

## Chapter points (chapter-points.js)
What he learned from each chapter, in order, opened on the book in the reader. It read only `teaching.point` (the optional point in 2 sentences), so none of Nehemiah 1-6 showed: `pointOf` takes the short point, else the lesson of the two boxes, and
anything else that lists lessons must use it. A chapter with no lesson is named in one line at the end, never as work to do. Guarded by checks/chapter-points-browser.js.

## Key words (key-words-view.js)
`suggest` offers what returns in the chapter and in what he wrote, five at most (`MOST`), phrases first, no names. Old Word study opened Nehemiah 1 with 15 words to decide on: never
offer more, never put key words on a list of things to do (Still to write, Wrap up, Next), never say one is missing. `openKeyWords` writes `why` in the same records as Word study,
one change after another on the list as it is then; words from before stay as they are. Guarded by checks/key-words-browser.js.
v8.72.0: a tap on a suggestion, or Look up, only shows where the word stands (verses, sections, his notes that have it); it is kept by Keep it alone. Facts that can be counted, never a score and never "important".
Look up, all five words and the box are in sight at 1366 × 599 with the narrator bar: he did not know the suggestions were there, cut off under the list.

## Is it so? (heard.js, heard-view.js)
The reason he studies: "when he hears or sees a verse quoted he can verify what scripture actually says" (Acts 17:11). heard.js finds the verse and compares word by word; the window puts what he heard (left)
beside what is written (right). It never judges a speaker or a meaning: no "wrong", no score. "Word for word" is said only when nothing of the clause is missing: "money is the root of all evil" has every
word right and lacks "the love of" (`cut`). Finding a verse for a saying that is not in the KJV is the worst fault: every change goes through checks/heard.mjs (278 verses heard five ways, and sayings that must
find nothing). A saying is added to `SAYINGS` with where it comes from, only when that is sure. It only reads, and closing it leaves every screen, box and cursor as it was; what stands below in the right column
(Your notes, Elsewhere) is named in the row above it. The clock row must hold it with everything on (`timeBarFit`). Guarded by checks/heard-browser.js.

## Two columns, two shades
`--col-l` (left, lighter) and `--col-r` (right, darker, where he writes) in styles.css color every two-column screen: he could not tell the columns apart. A new one uses `.ss-body` with `.ss-left` and `.ss-right`, and gets them.

## Check (step 6)
`rcAllBoxes` = `rcStudyBoxes` + the key points of the verses (`note: true`, `go: { kind: 'note' }`): checked for mistakes only, never sent apart for meaning, never compared for copies. Only mistakes
(severity error) are counted on the button and stand in the way of the ✓: tips are optional, folded, last. Each mistake shows "What scripture says" beside "What you wrote". `goToBox` opens the new
step's screen for a box when it has one, with the way back. It must go on saying that it cannot tell the meaning. Guarded by checks/check-mark-browser.js (2, 2b, 7, 9, 10).

## A word tapped while you study (word-card.js)
What it means here first, then the Hebrew or Greek, the buttons, the words beside it: all but the last in sight without scrolling on his Chromebook. Everything else (`.wk-more`) stays folded: never put a list of
verses or a dictionary entry back on top. ☆ Keep as a key word keeps it once and asks for nothing (`kwKeepIn`, shared with the Key words step). Guarded by checks/word-card-browser.js.

## Chapter study (chapter-view.js)
The sidebar's and the top row's Chapter study open `openChapterView`: a section beside everything he wrote about it. It only reads: Edit opens the box's own screen with `back` to the same section, never a box in the
view. Nothing empty is shown and nothing is asked for. A new kind of box he can write in must be added to `sectionItems` (or `whole` in app.js), or it is lost to sight. The older screen with all the boxes
(`openAllBoxes`, still where every box lives) opens from "All the boxes"; the checks written for it set `kjv-cs-face` to `full`. Guarded by checks/chapter-view-browser.js.

## What to write, above every box (box-guide.js)
The only place the words above a writing box are: whose box it is (section and verses, title), then what to tell (who, what, why, how long). Verses, Sections, a pair, Teaching point and Key words all use
`guideHtml`; a new writing screen must too. Never only as a placeholder: it is gone once he types. Must stay in sight with the box at 1366 × 599 with the narrator bar.

## Scripture stands where he writes
No screen asks him to write about verses without showing them: he could not write the teaching point from his own commentary alone. The verses come from `sectionRows` (a split verse as its half), drawn by
`versesHtml` (section-view.js): under each verse's note, both sides of a pair, everything found in Teaching point, and the key word that is open. A new writing screen must show its verses too.
Guarded by checks/teaching-browser.js (1b), sections-browser.js (5) and key-words-browser.js (3).

## Half a verse (verse-halves.js)
In the Verses step each half is its own stop (`vnStops`, `openNote(key, place, part)`), with its own words, section and box. Both stay in the verse's one note, labelled "11a: …" and "11b: …" once written
half by half (`labelled`, `joinHalves`); a note from before is parted by what its sentences speak of (`halvesOf`) and is not changed until he types. An empty half always says what stands in the other (`.vn-other`), and the verse opens where his words are: he saw an empty 11a and asked what happened to his notes. Anything that reads a verse's note for a section or a check takes the half.
A split verse has one key point, kept with the whole verse. Sections and Chapter study show each sentence of it only with the half it speaks of (`pointFor`), or in both when the words cannot tell: the owner stopped
studying when B′ (11a) showed his key point about 11b. Any new screen that shows key points by section must use it. Guarded by checks/verse-halves-browser.js, with the sidebar's end above the narrator bar.

## A step opens where he left it (step-place.js)
He closed his note on Nehemiah 3:26 and Verses opened at verse 12, one he had left blank on purpose. Verses, Sections and Chapter study keep their place by chapter on the device (`setPlace`, also after a restart) and opens there: never
at the first blank verse, never treat a blank verse as something to do. A step's window closed with × (or a tap outside a note) leaves "← Back to …" to that very place (`stepAside`), taken away when a step opens or
the chapter changes. Key words opens at its list (his words in gold;
with a word open its "long way" would be out of reach), and only its way back opens the word. A new step screen needs both, and the sidebar says the place ("Verses 3:26"). Guarded by checks/step-place-browser.js.

## Things to look at: one kind of row

The button on a box (`lookAt`, app.js) counts and lists what the line under it says, verses too (v8.85.1): that line can be out of sight. `taVisibleBottom` ends at the row with Done (`taStuckRow`).
Everything the app asks him to look at in his writing is drawn by `rcRowHtml` (app.js): the message on the left, its answers on the right, the same words and buttons in the line under a box, the list ✓ Check writing opens, General notes and Check. The wording comes from `slipIssue` (ref-check.js), `marksIssue` and `sectionIssue`. He had two kinds and found the row much easier: never a second look for the same thing. `rcItIsRight` settles it in all of them. Guarded by `checks/to-look-at-browser.js`.

## The KJV on the device is the KJV (kjv-verify.js)

The owner copied Exodus 28:30 from the app and it was the World English Bible: the device keeps its own copy of each book, imports and backups write there, and the start only counted verses. `kjvSure` (app.js) compares every verse with kjv-ot.json / kjv-nt.json and puts right what differs, moving colors and word marks (v8.86.1). Anything that writes books reads them back with `booksSure()`. Every check of his quotations trusts the loaded text, so this must stay. Guarded by checks/kjv-verify-browser.js.

His notes may hold verses copied before that: `openNotKjv` (app.js, kjv-notes.js) finds them in everything he wrote: once on every device as a line of the opening screen (`kjv-notes-looked-3`; "shouldn't it run for every user … I don't want to have discussions with users about these"), again when books were just corrected, not after every update; else under Find a tool. It shows a window only when it found something. It goes by the exact words of the World English Bible (not-kjv-7.json: only for this, fetched only when it looks, never a Bible to read and so not in sw.js's list). It may never call his own writing wrong: run it over every study in studies/notes (checks/kjv-notes.mjs). On the screen: part 6 of kjv-verify-browser.js.

## Copy, beside every verse and note (copy-button.js)

One button, one way, everywhere (v8.86.0): a screen that shows a verse or something he wrote puts `copyVerse()` in the `[data-vkey]` line, or `copyNote()` inside a `.cp-in` with the words in `.cp-t` (or a textarea). A verse is copied as he quotes it. The button has no text of its own (the styles draw "Copy"), so colors and selections, which count characters, do not move. The box he writes in keeps its cursor. Guarded by checks/copy-button-browser.js.

## The pointer over words

Words to read (Scripture, his notes) have `cursor: text`, even where a tap looks a word up: he selects and copies, and the finger hid where a selection began. The finger is for buttons and lists. A tap there must leave a selection alone (`verse-note-browser.js` 6b).

## Nothing covers his words
The box's buttons (💬 🔎 ✓) and the spelling suggestions both hang under a writing box: the buttons lay over the spellings he needed to read. The spellings go on the row below the buttons, or, where that row
has words in it, the buttons wait until the word is finished (`clear` in `installSpellHelper`). A new writing screen leaves room under its box for the buttons, also with the narrator bar at 1366 × 599, and is added to
checks/box-buttons-browser.js, which looks at what they cover.

## All verses (all-verses-view.js)
Every verse with its note beside it on one page, `openAllVerses` in app.js: at the 21st of 32 verses the owner said one at a time "is a pain". The way he chose last is how Verses opens (`vpFace`). It writes the same notes as `openNote`
(own or shared, halves joined, pictures and range kept), only where he changed something, each save on the note as it is then. Tab leads to the next box, after his words. v8.83.1: he scrolled from verse 12 to 10 to copy a name, and every way back led to 10. `mine` is the verse he is writing (`hold`: typing, Tab, or a tap in an empty box); `at` is only what he looks at, and no way back, kept place or button may use it. A new thing about `#note-text` belongs to `.av-text` too.
Guarded by checks/all-verses-browser.js.

## Repeated names and phrases beside the box (found-repeats.js, found-repeats-view.js)
He had to find them "from memory or by leaving the screen". In a third column beside a section's box in Sections (under the box, a tip left it two lines: v8.78.0): found in both sides of the pair (by itself), inside the section, elsewhere in the chapter with a search. "The app should find them. I decide what they
mean": never say two people are the same, never explain or label a match (echo, contrast …), never write it into his commentary, never ask for it. His own list for Nehemiah 1-3 and Ezra 10 is in checks/found-repeats.mjs, line for line: a new
rule must keep every line. A person is his name with "the son of …"; a verse divided between two sections keeps to its half, and one that cannot be divided is never a match with itself. From 1080 wide: scripture | his writing | what repeats, each with its shade (`--col-3`)
and its own scroll; nothing that comes under the box may take room from the list. The box keeps its cursor. The two buttons under the list never scroll away. v8.79.0: "none" in Nehemiah 4, where both have "fight" and "our God", and the opened lists looked like the pair's: the single words both have are their own list (`sharedWords`, everyday words out), "none" is said only when
there is no word either, what the pair has stands above the list (`.fr-top`) and never scrolls away, and each opened list has its heading. Its check runs with a tip showing, with the narrator, and with both. v8.80.0: a pair's screen has the same three columns: what he wrote for both sides first, then the verses of each (his choice) | his box | what the two share, and the search, nothing about one side alone. On a phone: both commentaries, his box, what they share, the verses.
Guarded by checks/found-repeats-browser.js (his screen with the narrator, a phone, offline).

## Search (`.find-panel`)
The window is for what was found: on his screen with the narrator bar the title, box and help line left the verses a line and a half. It fills the screen, and the top part stays small on a wide
screen (title, box and × in one row, the help line and 1 Enoch in the next). With a book open (`is-list`) those two step aside until he types or goes back to the books. Anything new goes with the results, not above them. Guarded by checks/search-browser.js.

## His questions underlined (question-lines.js)
He writes a note as questions answered by Scripture and asked for the questions to be underlined. `questionsOf` finds them; the line is only drawn: over a box (`BOXES`) by a layer in a shadow root with the same words unseen, in what is shown
(`.cp-t`) by `::highlight(q-line)`. Never put marks in his text. A statement underlined is the fault to avoid: a new rule goes through checks/question-lines.mjs, which reads every whole study. A new writing box for notes is added to `BOXES`.
Guarded by checks/question-lines-browser.js, which compares where each line lies with where the words are.

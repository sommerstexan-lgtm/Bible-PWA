#!/usr/bin/env bash
# Every check, in one go. Run from anywhere:  bash checks/run-all.sh
# Exit code 1 if any check fails. GitHub runs this on every push (.github/workflows/checks.yml).
cd "$(dirname "$0")/.." || exit 1
fail=0
run() { echo "== $*"; "$@" || fail=1; }
run node checks/guided-counts.js
run node checks/half-verses.js
run node checks/writing-check.mjs
run node checks/highlight-rules.js
run node checks/study-rules.js
run node checks/highlight-engine.mjs
run node checks/highlight-browser.js
run node checks/study-time-browser.js
run node checks/write-handoff-browser.js
run node checks/sidebar-chapter-browser.js
run node checks/keyverse-browser.js
run node checks/boot-browser.js
run node checks/verse-offer-browser.js
run node checks/back-anywhere-browser.js
run node checks/back-browser.js
run node checks/back-note-browser.js
run node checks/back-pill-browser.js
run node checks/back-update-browser.js
run node checks/warning-browser.js
run node checks/live-slips-browser.js
run node checks/to-look-at-browser.js
run node checks/ask-claude-browser.js
run node checks/read-chapter.mjs
run node checks/read-chapter-browser.js
run node checks/verse-meaning-browser.js
run node checks/verse-note-browser.js
run node checks/study-plan-browser.js
run node checks/sections-browser.js
run node checks/teaching-browser.js
run node checks/chapter-points-browser.js
run node checks/key-words-browser.js
run node checks/word-card-browser.js
run node checks/chapter-view-browser.js
run node checks/verse-halves-browser.js
run node checks/collect-browser.js
run node checks/search-browser.js
run node checks/find-verses.mjs
run node checks/find-verses-browser.js
run node checks/heard.mjs
run node checks/heard-browser.js
run node checks/copy-button-browser.js
run node checks/question-lines.mjs
run node checks/question-lines-browser.js
run node checks/kjv-verify-browser.js
run node checks/kjv-notes.mjs
run node checks/step-place-browser.js
run node checks/box-buttons-browser.js
run node checks/all-verses-browser.js
run node checks/found-repeats.mjs
run node checks/chapter-verses.mjs
run node checks/found-repeats-browser.js
run node checks/restore-browser.js
run node checks/wrap-browser.js
run node checks/check-writing-browser.js
run node checks/whole-note-browser.js
run node checks/check-mark-browser.js
run node checks/tile-counts-browser.js
run node checks/edit-browser.js
run node checks/corrections-browser.js
run node checks/first-visit-browser.js
run node checks/guide-browser.js
run node checks/narrator-browser.js
run node checks/daily-browser.js
run node checks/add-note-browser.js
if [ "$fail" = 1 ]; then echo "SOME CHECKS FAILED"; exit 1; fi
echo "all checks passed"

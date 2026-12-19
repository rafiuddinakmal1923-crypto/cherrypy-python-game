# Robo Pak Abu: multi-agent review report

19 Dec 2026, on top of `v1.0.0-rc1` (`1e0cd3d`). Final commit `50aa800`, pushed to `origin/master`.

## 1. Executive summary

Five review-and-fix cycles ran in total. Each review used 3 to 8 independent specialist agents, all on Sonnet at medium effort. The loop stopped under the rules: cycles 4 and 5 both found **no new P0 or P1**, and cycle 5 was the maximum.

**Starting point.** The release candidate worked, but it had real workshop-day risks:
- One way to lose a student's whole record.
- Two tabs could overwrite each other's progress.
- Beginners got generic "check the spelling" messages for their commonest mistakes.
- Clipped layouts at the lab screen size with hints open.
- A launcher that switched port on restart, which would hide students' saved progress.
- Thin facilitator documentation.

**Now:**
- **Saved work is protected:** saves merge instead of overwriting, and a record that can't be read is kept aside instead of being lost.
- **Messages name the real mistake:** more than 30 specific messages in EN and BM, each pointing at the line.
- **Checks are fairer:** they accept reasonable correct programs that were rejected before and catch wrong ones that used to pass.
- **Layout holds everywhere:** every screen works from 100% to 200% zoom with no sideways scrolling.
- **The launcher is dependable:** it reuses a copy that is already running and detects an old copy still running.
- **Facilitators have what they need:** a full facilitator guide and a one-PC test checklist.

## 2. Initial problems (cycle 1, 8 agents, about 112 findings)

**P0**
- Pasting very long code destroyed the student's whole saved record.

**P1** (these became backlog items D2 to D17)
- **Saving and progress**
  - Two tabs overwrote each other's progress.
  - The backup was easy to forget and the export could fail on broken code.
  - The error panel and the save line claimed success after a save had failed.
- **Feedback to students**
  - Common beginner errors (missing quotes, `print "x"`, curly quotes, unclosed brackets, misaligned `else`) got only the generic message.
  - Commands used without `()` failed silently.
  - The timeout message read as blame.
  - Level 2's feedback was confusing, and level 8 was a difficulty cliff.
- **Level screen**
  - Test chips were cut off when hints were open at 1366x657.
  - The task text was hard to see, and the bonus task disappeared.
  - The editor trapped the Tab key.
- **Login and launcher**
  - A typo in your name at login created a second student and hid the real one's progress.
  - `start.bat` moved to a new port when restarted, which hides saved progress.
- **Layout and documentation**
  - Zoomed layouts clipped.
  - There was no facilitator guide.

## 3. Changes, by cycle

| Cycle | Reviewers | New P0/P1 found | Commits |
|---|---|---|---|
| 1 | 8 specialists (product, UI, usability, QA, architecture, accessibility, performance, first-time student) | 1 P0, 16 P1 | `0f8df2f`, `cb311af` |
| 2 | 5 combined | 7 P1 | `dd8b43d`, `0a5f156` |
| 3 | 3 combined | 1 P1 (map broke at 150 to 200% zoom, a cycle 2 regression) | `db160ef` |
| 4 | 3 combined (BM play-through; sweep of 9 sizes x 2 languages) | 0 | `423bffc` |
| 5 | 3 combined (QA plus architecture, student, design) | 0 | `50aa800` |

**Saving (store)**
- Code is capped at 20,000 characters.
- An unreadable record is set aside, not overwritten.
- Each write merges per level, and other tabs reload the merged result.
- The app tracks when the last backup was made.
- The code a student passed with is kept, so the `.py` export always runs.
- An honest "not saved" state when saving fails.

**Beginner messages (EN and BM)**
- **Quoting and brackets:** missing quotes, `print "x"`, curly quotes and full-width brackets, NBSP, unmatched brackets.
- **Indentation:** misaligned `else`, `elif:` with no condition, `else` followed by a question, `else if`.
- **Operators and keywords:** `x` for multiply, `mod`, `=>`, `price == 3` used to store a value, capital `If`.
- **Names and loops:** spaces in names, a missing comma, `for i in 5`, commands used without brackets.
- **Loops that never end:** they name the variable, use the level's own step and spot a variable changing the wrong way.
- **Everything else:** keyword suggestions are no longer offered as "did you mean" fixes, and the timeout and action-limit texts are neutral.

**Checks (levels are data, with a reference model in Python)**
- New rules:
  - `stdout_not_empty`
  - `no_missed_sales` (aware of stock)
  - `range_iterations`
  - `serve_item`
  - `code_not_contains`
- `code_contains` now ignores comments.
- Level-specific fixes: level 1 wording; levels 2, 4, 7, 11, 13 and 16 got clearer reasons, or now accept correct alternatives.
- There are new wrong samples, and starters fit the editor.

**Level screen**
- Layout:
  - No page scroll at the lab sizes, and vertical-only scroll at 125 to 200% zoom.
  - The test chips and the Next level button sit outside the scrolling message, so nothing is covered.
  - Hints are compact; on short screens the newest hint shows whole, with a fade cue and keyboard access.
- Keyboard: Esc then Tab reaches Run, and Ctrl+Enter runs.
- After 5 failed runs the student gets a nudge.
- After a pass:
  - No auto-advance.
  - A Next level button (the report card after level 16).
  - The checkpoint backup at levels 7, 13 and 16.
- The untouched starter gets its own message.

**Login, map and shell**
- Up to 3 saved-student cards, then Show all, plus an "Is this you?" dialog for near-match names.
- A backup nudge, locked-level guidance, a router error panel, a stray-error toast, and a toast placed in the top bar.
- At 1000 px wide and below, the map shows one column.

**Presenter**
- Ctrl+Alt+P works as well as Ctrl+Shift+P.
- A read-only preview of locked levels that switches to normal saving once the level is unlocked.
- Long lines wrap, and the whole solution is shown.
- Its toast does not cover the student's details.

**Launcher and runner**
- `probe.ps1` checks the port in one call and reports one of: already running (reuse), old copy, free, busy, or PowerShell blocked.
- Cache headers are set, and it waits up to 30 s for the server.
- The runner retires and replaces a hung standby worker, and Python's start-up timeout is now 90 s.

**Docs**
- `docs/FACILITATOR.md` is rewritten.
- `docs/INSTALL.md` has a 10-step test on one PC.
- `docs/LEVELS.md` and `docs/SDD.md` are kept in step with the new rules.

## 4. Important files

| Area | Files |
|---|---|
| Store | `src/store/store.js`, `src/store/unlock.js` |
| Messages | `src/errors/patterns.js`, `src/errors/translate.js`, `src/runner/harness.py` |
| Checks and levels | `src/checker/rules.js`, `tools/verify_levels.py`, `levels/01-16*.json` |
| Level screen | `src/screens/level.js`, `src/screens/level-view.js`, `src/screens/level-logic.js`, `src/styles/level.css` |
| Login, map and shell | `src/screens/login.js`, `src/screens/map.js`, `src/main.js`, `src/app/*` (new: `backup.js`, `error-panel.js`, `students.js`, `titles.js`, `stray-errors.js`), `src/styles/base.css`, `src/styles/map.css`, `src/styles/login.css` |
| Presenter | `src/presenter/presenter.js`, `src/styles/presenter.css` |
| Launcher and runner | `offline/start.bat`, `offline/server/serve.ps1`, `offline/server/probe.ps1` (new), `src/runner/runner.js`, `src/runner/worker.js` |
| Report and export | `src/screens/report.js`, `src/report/pyexport.js` |
| Text | `src/i18n/en.json`, `src/i18n/ms.json` |
| Docs | `docs/FACILITATOR.md` (new), `docs/INSTALL.md`, `docs/LEVELS.md`, `docs/SDD.md` |

## 5. Test results and verification evidence

**Automated tests**
- `npm test`: **1,287 tests in 34 files pass**, up from 1,140 in 31 files at rc1.
- `npm run build`: no warnings. The `dist` folder is 14 MB; the level chunk is 431 kB and index is 134 kB.
- `python tools/verify_levels.py`: "All levels valid." This covers every solution, bonus solution, wrong sample and starter.
- `npm run test:e2e` (Playwright in Edge): passes after every cycle.

**Browser checks in Edge** against the production build, with Node Playwright:
- **Correct programs:**
  - All 16 solutions and bonus solutions pass in the app.
  - Cycle 5 ran 51 alternative correct programs, for 83 runs in all, with no mismatch against Pyodide in Node.
- **Checker drift:** the JS checker and the Python reference model were compared on 2,542 programs, including mutants. They never disagreed on pass/fail or on the first failing reason.
- **Layout:**
  - About 550 combinations of state, size and language (cycle 4) and about 330 (cycle 5), measured for overlap, clipping, text overflow and horizontal scroll.
  - Login, map, level and report never scroll sideways.
  - At 1366x768, 1366x657, 1280x720 and 1280x609 there is no page scroll.
- **Error messages:** every new one was exercised in the running app.
- **Offline bundle:** fresh start, a second start (reuses the running copy) and an old copy still running were all tested. Headers were checked (`no-cache` for the page, `immutable` for hashed assets, `/../` gives 404), Python became ready through `localhost:8082` with no console errors, and the test servers were stopped by PID.
- **Performance (cycle 1, unchanged since):**
  - Python is ready in about 1.9 s, and a run takes 24 to 41 ms.
  - Recovery from a timeout works and no workers leak.
  - Memory levels off at about 285 MB, roughly 55 MB per Pyodide worker.

## 6. Remaining known issues (all P2 or P3)

- **Time budget (needs a decision):** the cycle 5 student reviewer estimates **about 170 minutes** for an average beginner to finish all 16 levels. The levels' `estMinutes` add up to 135. Levels 8, 13 and 16 take 15 to 20 minutes each, so the slowest third of the class may not reach level 16 in the 4-hour workshop.
- **Messages:**
  - Level 7: when change isn't recomputed for customers 2 and 3, the message suggests `money - bill`, which the code already uses.
  - Level 10: `"Ripe"` with a capital, and level 2's `price = 3.0`, get messages that miss the cause.
  - Levels 14 and 15: `>=` or `<=` mistakes that are off by one get generic loop messages.
  - Level 13: no specific message when the count line sits outside the `if`.
- **Small screens:** with the third hint open on screens 700 px high or less, the Output message shrinks to one visible line (it scrolls).
- **Deferred P3 polish:**
  - Green test chips next to "Not quite yet".
  - Tab order goes Run then Reset, though Reset sits to the left of Run.
  - No heading above the saved-student cards.
  - The pass dialog scrolls at 200% zoom.
  - The BM map label "Perbandingan" is 5 px wider than its circle.
  - English comments inside BM starter code, which is project policy: Python stays English.

## 7. Assessment against the quality goals

1. **Functionality:** met. No known P0 or P1. Every solution and alternative tried passes, and every wrong sample fails with the intended reason.
2. **UX:** met. The core journeys (login, map, level, hints, pass, checkpoint, report and export) were verified in EN and BM with no blocking friction. The leftovers are wording.
3. **Design:** met for a placeholder-art build. No overlap or clipping at nine sizes in two languages, and new elements follow `docs/UI.md`. The final art is still a design-board item (DB-01 to DB-04).
4. **Usability:** met, with the time caveat in §6. The first-time student reviewers in cycles 4 (BM) and 5 (EN) finished all 16 levels without a facilitator. Level 13 is the hardest step.
5. **Accessibility:** no known blockers.
   - Keyboard paths and visible focus work on every new element, and live regions don't double up.
   - Contrast is at least 4.5:1 for text, and `lang` attributes are set.
   - Not done: a check with a real screen reader (see §9).
6. **Performance:** met. Python is ready in about 1.9 s and a run takes about 40 ms. The bundle grew only about 3 kB.
7. **Architecture:** met.
   - Rules and the reference model match exactly, levels are still data, and no runtime dependencies were added (the CodeMirror packages that were already used are now declared).
   - Small leftovers: two `space_in_name` pattern entries whose order matters, and logic copied on purpose between JS and Python.
8. **Reliability:** met. Each cycle's regressions (the cycle 2 map collapse, the cycle 3 overlap of the test chips) were caught by the next review and fixed. The smoke test, the unit tests and the level checker run on every commit.
9. **Product value:** met. Every feature added serves the workshop:
   - Saving and backup protect students' work.
   - The messages teach.
   - The presenter and the facilitator guide support facilitators.
   - The launcher protects the lab day.

   Nothing decorative was added.

## 8. Cycles completed

Five cycles of review and fixes, which is the maximum, with independent re-reviews each time. The stop rule ("two cycles in a row with no new P0 or P1") was met by cycles 4 and 5.

## 9. Needs you, or a human who isn't me

- **Pilot (AC-10):** a real beginner on a lab PC. Also decide whether to trim the path or give levels 14 to 16 to fast students only, given the 170-minute estimate.
- **Native-speaker read of the BM text:** the reviewers judged it clear, but the mix of "anda" and "tak" is unchanged.
- **Lab PC test on 11 Jan:** Windows 10/11 as a standard user, in Edge. Check:
  - The presenter shortcut, Ctrl+Alt+P.
  - Whether PowerShell is blocked by policy.
  - Whether a firewall prompt appears.
  - The print preview on another PC (AC-06).
- **GitHub Pages:** in GitHub Settings → Pages, set Source to "GitHub Actions" if you want the online copy.
- **Screen reader check:** a short check with NVDA or Narrator.
- **Uncommitted files:** the graphify setup from the other session (`.gitattributes`, `.gitignore`, `CLAUDE.md`, `.claude/settings.json`) is still uncommitted, as you asked. This report (`docs/REVIEW-REPORT.md`) is uncommitted too.

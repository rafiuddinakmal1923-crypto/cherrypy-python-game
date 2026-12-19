# TASKS.md: build plan to the 5 Jan 2027 freeze

Work top to bottom. One milestone per Claude Code session, using its prompt in `PROMPTS.md`. A milestone is done only when its acceptance checks pass and the "Definition of done" in `CLAUDE.md` is met. Tick boxes as you go.

Already done (Stage 3, 15 Dec): Vite project, Pyodide copied locally and loading in a Web Worker, environment tests, offline launcher skeleton, all 16 level files in `levels/`, `tools/verify_levels.py`.

| # | Milestone | Target date | Depends on |
|---|---|---|---|
| M1 | Runner core | Thu 17 Dec | — |
| M2 | Checker and level tests | Sat 19 Dec | M1 |
| M3 | Error translator | Sun 20 Dec | M1 |
| M4 | App shell, i18n, store, login | Mon 21 Dec | — |
| M5 | Level screen playable (level 1 end to end) | Tue 22 Dec | M2, M3, M4 |
| M6 | Game renderer (Dusun and Gerai) | Sun 27 Dec | M5 |
| M7 | World map, badges, checkpoints, PIN unlock | Tue 29 Dec | M5 |
| M8 | Report card and code export | Thu 31 Dec | M7 |
| M9 | Presenter mode | Fri 1 Jan | M7 |
| M10 | Offline bundle and GitHub Pages | Sat 2 Jan | M8 |
| M11 | Polish, fonts, accessibility, smoke test, pilot | Mon 4 Jan | all |
| M12 | Release candidate and freeze | **Tue 5 Jan** | M11 |

After freeze: rehearsal on a Windows PC with a standard account (8 Jan), real lab PCs (11 Jan), fixes only (12–13 Jan), event (15–17 Jan).

---

## M1 · Runner core (SDD §7, §5.2, §7.5; FR-11–17; NFR-04, NFR-07)
- [x] `src/runner/robo.py`: world model per SDD §7.5 and LEVELS.md "Extensions": `reset(setup, allowed_api)`, Dusun functions (`move`, `check`, `is_ripe`, `pick`, `wait`, `throw`, `water`, `tank_level`), Gerai functions (`next_customer`, `serve`, `give_change`), action log, 500-action limit (`ActionLimit`), `RowEnd`, `NotAtTree`. Behaviour must match `tools/verify_levels.py`.
- [x] Worker runs one request over all scenarios: fresh globals per scenario with only the level's `api` plus Python built-ins, captured stdout, `filename="main.py"`, simple-variable snapshot, error `{type, message, line, col, raw}`.
- [x] `input()` raises a friendly `InputNotSupported`; `import js` and `import pyodide` are blocked.
- [x] Runner client: run returns a Promise of per-scenario results; 5 s timeout → `worker.terminate()`, result `{type:"Timeout"}`, switch to a warm standby worker and start a new standby.
- [x] Unit tests (Pyodide in Node) for robo.py behaviour, the action limit, `RowEnd`, `input()` and the import block.

**Accept:** `npm test` passes; in the dev shell, `while True: pass` returns Timeout within ~5 s and the next run works immediately; `while True: move()` returns ActionLimit or RowEnd instantly.

## M2 · Checker and level tests (SDD §6; LEVELS.md; FR-18, FR-19, FR-24; NFR-20, NFR-21)
- [x] `src/levels/loader.js`: load `levels/index.json` and level files; validate required fields; a broken level reports an error without breaking others.
- [x] `src/checker/rules.js` and `checker.js`: every rule in SDD §6.3 plus `changes_equal`, `no_bad_sales`, `var_equals.ignoreCase`; feedback order as in LEVELS.md (errors first, then first failing check in order); three independent stars.
- [x] `tests/levels/levels.test.js`: for all 16 levels, using the real runner in Node: solution passes with ≥ 2 stars, bonus solution passes the bonus, each wrong sample fails with its `expectFail`, starter code does not pass.
- [x] Unit tests for each rule.

**Accept:** `npm test` passes including all 16 level suites; results agree with `python tools/verify_levels.py`.

## M3 · Error translator (SDD §8; FR-20, FR-21; AC-02)
- [x] `src/errors/patterns.js` and `translate.js`: the 13 patterns in SDD §8.2 plus `RowEnd`, `NotAtTree`, `ActionLimit` (LEVELS.md); "did you mean" with Levenshtein ≤ 2 over level API, built-ins and the student's own names, including case slips.
- [x] Messages in EN and BM through i18n keys `err.*`.
- [x] Unit tests: each pattern from real Pyodide error text, in both languages.

**Accept:** every row of SDD §8.2 has a passing test; `Print("x")` suggests `print`; unknown errors fall back to the generic message.

## M4 · App shell, i18n, store, login (SDD §4, §5.1, §9; FR-01–04, FR-26–28, FR-34–36)
- [x] Hash router and screen modules (`render`, `destroy`); `src/styles/tokens.css` from UI.md §2; base layout at 1366 × 768.
- [x] `src/i18n/i18n.js`: `t(key, params)`, EN default, BM toggle, fallback to EN, choice remembered; keys from UI.md §6.
- [x] `src/store/store.js`: profile + progress per SDD §5.1, autosave (debounced 500 ms, try/catch with the save-failed banner), backup export (`CherryPy_<Name>_<Class>.cherrypy.json`) and validated import, `migrate()`.
- [x] Welcome and login screen per UI.md §4.1 and Figma frame 1, including "Continue as", Load backup and the Python loading bar and failure state.

**Accept:** log in, reload, see "Continue as"; export a backup, clear site data, import it and get the same progress; EN/BM switch changes every string on the screen.

## M5 · Level screen playable (UI.md §4.3, §4.4; FR-09–13, FR-18–24)
- [x] CodeMirror 6 editor: Python mode, line numbers, auto-indent, Tab = 4 spaces, bracket closing, no ligatures, error-line highlight.
- [x] Story strip, task, hints panel with the unlock rules and the small Markdown subset.
- [x] Run → runner → translator or checker → Output card (friendly error, "Not quite yet" with scenario label, test chips) → Level passed modal with three star rows → autosave.
- [x] Reset with confirmation; code kept per level, including unfinished attempts.
- [x] Temporary game view: a text list of actions until M6.

**Accept:** level 1 can be played from login to "Level 1 passed!" with 2 stars, and the bonus run adds the third; a missing colon on level 8 shows the friendly message on the right line; reload keeps the code.

## M6 · Game renderer (UI.md §5; FR-14)
- [x] `src/game/renderer.js` with `dusun.js` and `gerai.js`: draw the initial world from the scenario setup and replay the action log at 1× / 2× (auto 4× for long runs), shake on bad actions, reduced-motion support.
- [x] Placeholder sprites behind one function per sprite (or files in `public/assets/art/`), so DB-01 to DB-04 art can be dropped in later.
- [x] Show scenario 1 after a pass, and the failing scenario after a "not yet".

**Accept:** levels 8, 12, 14, 16 replay correctly in both scenarios; the Gerai levels show the sign, menu board values, customers and change.

## M7 · World map, badges, checkpoints, PIN (UI.md §4.2; FR-05–08, FR-25, FR-27)
- [x] World map per Figma frame 2 with the three world cards and level nodes (Passed, Current, Locked).
- [x] Unlock rules; replay passed levels keeping the best stars.
- [x] Concept badges (SRS FR-25); new-badge line in the passed modal.
- [x] Checkpoint save dialog after levels 7 and 13.
- [x] Facilitator PIN dialog (PIN from `public/config.json`); unlock up to a level; mark `unlockedBy: facilitator`.

**Accept:** a fresh student sees only level 1 open; passing level 7 prompts a backup; PIN `2027` on level 14's padlock unlocks every level up to 14, and those levels show "unlocked by facilitator" on the report card.

## M8 · Report card and code export (SDD §10; FR-29–33; AC-06, AC-07)
- [x] Report screen per Figma frame 5; self-contained HTML download with inline CSS; print stylesheet (A4, 15 mm margins, page break before the code appendix).
- [x] `.py` export with stub game functions so it runs in standard Python 3; file names sanitised.

**Accept:** downloaded HTML opens offline on another PC and prints to a readable PDF; `python CherryPy_<name>.py` runs without errors.

## M9 · Presenter mode (UI.md §4.6; FR-37, FR-38)
- [x] `Ctrl+Shift+P` plus PIN; 150% scale; solution panel; unlock control; exit.

**Accept:** usable on a 1920 × 1080 projector; students' screens are unaffected.

## M10 · Offline bundle and GitHub Pages (SDD §12; FR-39, FR-40; AC-08, AC-09)
- [x] `npm run bundle:offline` produces `release/RoboPakAbu-offline/` (and a zip); `start.bat` starts `miniserve.exe` and opens the browser; port fallback 8080 → 8081 → 8082.
- [x] GitHub Actions workflow deploys `dist/` to GitHub Pages on push to `main` (also `master`). Deploy not yet run: needs a push and Settings > Pages > Source = GitHub Actions.

**Accept:** on a Windows PC with no internet, unzip → double-click `start.bat` → game works end to end; the GitHub Pages URL works end to end.

## M11 · Polish, fonts, accessibility, smoke test, pilot (NFR-08–16; AC-10–12)
- [x] Self-host Baloo 2, Nunito, JetBrains Mono (`.woff2`) in `public/assets/fonts/`.
- [x] Accessibility pass per UI.md §7; contrast check; keyboard-only run through level 1.
- [x] Playwright smoke test: login → pass level 1 → reload → progress kept → export report.
- [x] Check every screen at 1366 × 768 in EN and BM.
- [ ] Pilot with 3–5 non-programmers; fix confusing text (AC-10).
- [ ] Native-speaker read of BM text.

**Accept:** AC-01 to AC-12 in SRS §4 pass, except AC-08 (lab PCs, 11 Jan).

## M12 · Release candidate and freeze (5 Jan)
- [ ] Version `1.0.0-rc1`; tag the commit; build the offline zip; write a one-page committee install note.
- [ ] From here, bug fixes only.

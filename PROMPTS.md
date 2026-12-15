# PROMPTS.md: Claude Code prompts, one per milestone

## How to use

1. Open a terminal in `D:\coding\cherrypy-python-game` and start Claude Code (`claude`).
2. First time only, paste the **Kick-off** prompt.
3. Paste the prompt for the first unchecked milestone in `TASKS.md`. One milestone per session.
4. When Claude Code reports back, run the acceptance check yourself (it's in each prompt), look at the page in the browser, then let it commit.
5. Start a fresh session (`/clear`) for the next milestone.

If a milestone runs over its date, finish it before starting the next one, and tell the team which later milestone to trim (M9 presenter mode is the first candidate).

---

## Kick-off (first session only)

```text
Read CLAUDE.md, TASKS.md, docs/SRS.md, docs/SDD.md, docs/LEVELS.md and docs/UI.md.
Then run: npm install, npm test, npm run build, and python tools/verify_levels.py.
Don't change any code yet. Reply with:
1) a 5-line summary of the project in your own words,
2) the results of the four commands,
3) anything in the docs that looks contradictory or unclear to you.
```

## M1 · Runner core

```text
Do milestone M1 in TASKS.md (Runner core). Read CLAUDE.md first, then SDD §5.2, §7 and §7.5, and the "Extensions" table in docs/LEVELS.md.

Build:
- src/runner/robo.py: the world model and all game functions. Its behaviour must match the World class in tools/verify_levels.py exactly (start positions, RowEnd, NotAtTree, "empty" after pick/throw, next_customer returning 0 when the queue is empty, serve ok/bad, the 500-action limit).
- src/runner/worker.js: load robo.py into Pyodide once; per run, for each scenario create fresh globals with only the level's api names plus Python built-ins, capture stdout, run with filename "main.py", snapshot int/float/str/bool variables, and return errors as {type, message, line, col, raw}. Block input() with a friendly InputNotSupported error and block `import js` / `import pyodide`.
- src/runner/runner.js: run(code, level) returns a Promise of per-scenario results; 5 s timeout -> terminate the worker, return {type: "Timeout"}, switch to a warm standby worker and start a new standby.
- Unit tests in tests/unit/ that run robo.py through Pyodide in Node.

Keep the current dev shell in src/main.js working, and add two buttons to it: "Run infinite loop" (while True: pass) and "Run again" so the timeout and recovery can be seen by hand.

Acceptance: npm test passes; in npm run dev, the infinite loop returns Timeout in about 5 s and "Run again" works straight after; `while True: move()` on a 5-tree row returns RowEnd immediately.
Then follow the Definition of done in CLAUDE.md (tick TASKS.md, commit "M1: runner core").
```

## M2 · Checker and level tests

```text
Do milestone M2 in TASKS.md (Checker and level tests). Read CLAUDE.md, SDD §6, and docs/LEVELS.md (the "How levels work" and "Extensions" sections).

Build:
- src/levels/loader.js: load levels/index.json and each level file, validate required fields, and isolate a broken file (report it, keep the others).
- src/checker/rules.js and src/checker/checker.js: every rule in SDD §6.3 plus changes_equal, no_bad_sales and var_equals.ignoreCase. Feedback order: an error in any scenario first, then the first failing check in listed order, returning {passed, reason, scenarioId}. Stars are three independent achievements: passed, short (lines <= lineTarget, ignoring blank and comment lines), bonus.
- tests/levels/levels.test.js: for every level file, run through the real runner (Pyodide in Node) and assert: solution passes with passed+short, bonusSolution passes the bonus, each wrongSample fails with its expectFail (an error type or a reason key), and starterCode does not pass.
- Unit tests for every rule.

Use tools/verify_levels.py as the reference: run it and make sure both agree for all 16 levels. Do not edit level content; if a level seems wrong, tell me instead.

Acceptance: npm test passes including all 16 level suites; python tools/verify_levels.py prints "All levels valid."
Then follow the Definition of done in CLAUDE.md (commit "M2: checker and level tests").
```

## M3 · Error translator

```text
Do milestone M3 in TASKS.md (Error translator). Read CLAUDE.md, SDD §8 and the RowEnd/NotAtTree rows in docs/LEVELS.md "Extensions".

Build src/errors/patterns.js and src/errors/translate.js: translate(error, {lang, levelApi, studentNames}) returns {key, line, message, raw}. Cover the 13 patterns in SDD §8.2 plus RowEnd, NotAtTree and ActionLimit (use the timeout message for ActionLimit). "Did you mean" uses Levenshtein distance <= 2 over the level's API names, Python built-ins and the student's own variable names, and catches case slips (Print -> print, true -> True). Put every message in src/i18n/en.json and ms.json under err.* (copy the EN/BM text from SDD §8.2).

Tests: get the real error text from Pyodide in Node for each pattern (missing colon, missing indent, unexpected indent, unclosed bracket, unclosed quote, = in a condition, misspelt name, undefined name, text + number, division by zero) and assert the key, line and both languages.

Acceptance: npm test passes; every row of SDD §8.2 has a test.
Then follow the Definition of done in CLAUDE.md (commit "M3: error translator").
```

## M4 · App shell, i18n, store, login

```text
Do milestone M4 in TASKS.md (App shell, i18n, store, login). Read CLAUDE.md, SDD §4, §5.1 and §9, and docs/UI.md §1, §2, §4.1, §4.7 and §6. Look at Figma frame "1 · Welcome and login" (link in docs/UI.md) if you can; otherwise follow UI.md.

Build:
- src/router.js (hash routes) and screen modules with render/destroy; replace the dev shell in src/main.js with the router, but keep the Python preload running from app start.
- src/styles/tokens.css with every token in UI.md §2, and base styles (no external fonts yet; use the system fallback until M11).
- src/i18n/i18n.js with t(key, params), EN default, BM toggle in the top bar and on the login hero, fallback to EN, choice remembered. Add the UI.md §6 keys.
- src/store/store.js per SDD §5.1 and §9: autosave (debounced 500 ms, try/catch, save-failed banner), backup export and validated import, migrate().
- src/screens/login.js matching frame 1: hero with loading bar and failure state, Continue-as card, form, Load backup. After Start, go to #/map (a placeholder map screen is fine until M7).
- Unit tests for the store (save, load, export/import round trip, invalid file rejected) and i18n.

Acceptance: log in, reload, see "Continue as"; export a backup, clear site data, import it, same progress; switching to BM changes every string on the screen; the screen fits 1366 x 768.
Then follow the Definition of done in CLAUDE.md (commit "M4: app shell, i18n, store, login").
```

## M5 · Level screen playable

```text
Do milestone M5 in TASKS.md (Level screen playable). Read CLAUDE.md, docs/UI.md §4.3 and §4.4, and SRS FR-09 to FR-24. Match Figma frames "3 · Level screen (friendly error)" and "4 · Level passed".

Build src/screens/level.js and src/editor/editor.js:
- CodeMirror 6 editor: Python, line numbers, auto-indent, Tab = 4 spaces, bracket/quote closing, font-variant-ligatures: none, error-line highlight.
- Story strip, task with inline code, hints panel (unlock rules from FR-22; render only `code` and ``` blocks).
- Run flow: runner -> (error) translator -> friendly error card, or (no error) checker -> "Not quite yet" card with the level's reason text and scenario label, or the Level passed modal with three star rows. Test chips per scenario. Autosave after every run.
- Reset with confirmation; keep each level's code, including unfinished attempts.
- Until M6, show the action log as a simple text list in the game card.
- Wire #/level/:id from the placeholder map so levels 1-16 can be opened by URL.

Acceptance: from login, play level 1 to "Level 1 passed!" with 2 stars, then the bonus adds the third; on level 8, a missing colon after `if is_ripe()` shows "Robo got confused at line <n>" with that line highlighted; reload keeps the code; the screen fits 1366 x 768 in EN and BM.
Then follow the Definition of done in CLAUDE.md (commit "M5: level screen playable").
```

## M6 · Game renderer

```text
Do milestone M6 in TASKS.md (Game renderer). Read CLAUDE.md and docs/UI.md §5, plus the action table in SDD §5.3.

Build src/game/renderer.js, src/game/dusun.js and src/game/gerai.js on HTML Canvas: draw the initial world from a scenario setup, then replay the action log (300 ms per action at 1x, 150 ms at 2x, automatic 4x above 40 actions), shake and stop on a bad action, and respect prefers-reduced-motion. Fruit states must differ by shape and label as well as colour. Robo starts at the gate when start is -1.
All art is placeholder: put each sprite behind its own draw function (or an SVG in public/assets/art/) so it can be replaced later without touching game logic (SDD §17).
Replace the M5 text list with the renderer: show scenario 1 after a pass, and the failing scenario after "not yet".

Acceptance: levels 8, 12, 14 and 16 replay correctly in both scenarios; Gerai levels show the sign (level 1), menu board values (2-6) and customers with change (6-7).
Then follow the Definition of done in CLAUDE.md (commit "M6: game renderer").
```

## M7 · World map, badges, checkpoints, PIN

```text
Do milestone M7 in TASKS.md. Read CLAUDE.md, docs/UI.md §4.2 and §4.4, and SRS FR-05 to FR-08, FR-25 and FR-27. Match Figma frame "2 · World map".

Build src/screens/map.js with the three world cards (Gerai 1-7, Dusun 8-13, Hari Pasar 14-16, from levels/index.json), level nodes (Passed/Current/Locked), the welcome banner and footer; unlock rules; best stars kept on replay; src/store/badges.js (FR-25) with the new-badge line in the passed modal; the checkpoint save dialog after levels 7 and 13; the facilitator PIN dialog (PIN from public/config.json) that unlocks up to a chosen level and marks those levels unlockedBy: "facilitator".

Acceptance: a fresh student sees only level 1 open; passing level 7 prompts a backup save; PIN 2027 on level 14's padlock unlocks every level up to 14.
Then follow the Definition of done in CLAUDE.md (commit "M7: world map, badges, checkpoints, PIN").
```

## M8 · Report card and code export

```text
Do milestone M8 in TASKS.md. Read CLAUDE.md, SDD §10 and docs/UI.md §4.5. Match Figma frame "5 · Report card".

Build src/report/report.js, template.html and print.css: the report screen (preview + actions), a self-contained HTML download (inline CSS, all text escaped, no scripts), A4 print layout with a page break before the code appendix, and the .py export with stub functions for every game function used so the file runs in standard Python 3. Sanitise file names as in SDD §10.1.
Add a test that builds the .py for a full set of reference solutions and runs it with Pyodide (or Python if available) without errors.

Acceptance: the downloaded HTML opens offline on another PC and prints to a readable PDF; python CherryPy_<name>.py runs without errors.
Then follow the Definition of done in CLAUDE.md (commit "M8: report card and code export").
```

## M9 · Presenter mode

```text
Do milestone M9 in TASKS.md. Read CLAUDE.md and docs/UI.md §4.6.

Build src/presenter/presenter.js and unlock.js: Ctrl+Shift+P opens a PIN prompt; presenter mode scales the root to 150% and shows a right-hand panel with a level selector, Show solution (solution, then bonusSolution), Unlock up to level, and Exit. No global keydown handler should interfere with typing in the editor.

Acceptance: usable on a 1920 x 1080 projector; Ctrl+Shift+P without the PIN does nothing visible to students.
Then follow the Definition of done in CLAUDE.md (commit "M9: presenter mode").
```

## M10 · Offline bundle and GitHub Pages

```text
Do milestone M10 in TASKS.md. Read CLAUDE.md and SDD §12.

Finish scripts/bundle-offline.js so npm run bundle:offline builds release/RoboPakAbu-offline/ and a zip of it; make offline/start.bat try ports 8080, 8081, 8082 in turn and keep the server window minimised; update offline/README.txt. Add .github/workflows/pages.yml that builds and deploys dist/ to GitHub Pages on push to main.
Check that the built app makes no network requests other than its own files.

Acceptance: on a Windows PC with the network off, unzip, double-click start.bat, and play a level end to end; the GitHub Pages URL works end to end.
Then follow the Definition of done in CLAUDE.md (commit "M10: offline bundle and GitHub Pages").
```

## M11 · Polish, fonts, accessibility, smoke test

```text
Do milestone M11 in TASKS.md. Read CLAUDE.md, docs/UI.md §2 and §7, and SRS NFR-08 to NFR-16 and §4.

- Self-host Baloo 2, Nunito and JetBrains Mono as .woff2 in public/assets/fonts/ with @font-face (keep the CSP as it is).
- Accessibility pass per UI.md §7 (focus rings, dialog focus traps, Esc, aria-live, contrast).
- Add Playwright with one smoke test in tests/e2e/: login -> pass level 1 -> reload -> progress kept -> export report.
- Check every screen at 1366 x 768 in EN and BM and fix anything that overflows.
- List any AC in SRS §4 that still fails.

Acceptance: npm test and the Playwright test pass; every screen fits 1366 x 768 in both languages; keyboard-only play of level 1 works.
Then follow the Definition of done in CLAUDE.md (commit "M11: polish, fonts, accessibility, smoke test").
```

## M12 · Release candidate

```text
Do milestone M12 in TASKS.md. Set the version to 1.0.0-rc1, run every test and the build, build the offline zip, and write docs/INSTALL-COMMITTEE.md: a one-page note for the committee on copying the offline folder to lab PCs, starting it, and collecting report files at the end. Tag the commit v1.0.0-rc1. From now on only bug fixes.
```

---

## Fix-a-bug prompt (any time after freeze)

```text
Bug: <what happened, on which screen, which level, what the student typed>.
Read CLAUDE.md. Reproduce it with a failing test first, then fix it with the smallest change, run npm test and npm run build, and commit "fix: <summary>". Don't change anything else.
```

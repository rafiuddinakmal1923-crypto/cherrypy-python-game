# CLAUDE.md: Robo Pak Abu (CherryPy Intro to Python)

## What this is

A browser game that teaches Python basics to 80 Form 4–5 MARA students, most with zero coding experience, in one 4-hour CherryPy workshop at UTP (15–17 Jan 2027). Students write real Python, press **Run**, and watch Robo, Pak Abu's helper robot, act it out at a nasi lemak stall (Gerai, levels 1–7) and a durian orchard (Dusun, levels 8–15), ending with the Hari Pasar capstone (level 16). At the end each student downloads a report card and their `.py` code.

**Feature freeze: 5 Jan 2027.** Rehearsal 8 Jan, first test on real lab PCs 11 Jan, fixes only 12–13 Jan.

## Read before you change anything

| Doc | Use it for |
|---|---|
| `TASKS.md` | The build plan. Work on the first unchecked milestone only |
| `docs/SRS.md` | Requirements (FR-xx, NFR-xx, AC-xx). Every change should trace to one |
| `docs/SDD.md` | Architecture, data formats, runner, checker, errors, report, folders |
| `docs/LEVELS.md` | Readable version of all 16 levels, plus extensions to the SDD |
| `levels/*.json` | **Source of truth** for level content. The app loads these |
| `docs/UI.md` | Screens, tokens, components, interface copy (EN/BM) |
| Figma | Approved mockup: https://www.figma.com/design/UQDZydEe8ZweTiVC6rfM7M |

When docs disagree: `levels/*.json` wins for level content, `docs/UI.md` and Figma win for visuals, `docs/LEVELS.md` "Extensions" wins over SDD §6.3 and §7.5, then SDD, then SRS. If a requirement genuinely conflicts, stop and ask the human.

## Commands

```powershell
npm install                  # also copies Pyodide into public/pyodide (postinstall)
npm run dev                  # http://localhost:5173
npm test                     # Vitest: unit + level tests (Pyodide runs in Node)
npm run test:e2e             # Playwright smoke test in the installed Edge (builds first)
npm run build                # dist/ (~13 MB, Python included)
npm run preview              # serve dist/ at http://localhost:4173
npm run bundle:offline       # release/RoboPakAbu-offline/ for lab PCs
python tools/verify_levels.py  # reference check of every level JSON
```

## Stack

Vite 8 + plain JavaScript (ES modules) · Pyodide 314.0.8 (pinned, served from `public/pyodide/`) in a Web Worker · CodeMirror 6 · HTML Canvas 2D · Vitest 5 · Playwright for the smoke test (add in M11).

## Hard constraints (never break these)

1. **No server, no database, no network at runtime.** The app is static files. It must work with the network unplugged (NFR-18, AC-12).
2. **Never load anything from a CDN.** Not Pyodide, not fonts, not icons. Everything lives in the repo or `public/`. The CSP in `index.html` enforces this; do not loosen it.
3. **Student code runs only in the worker.** It never touches the DOM or storage. The page receives data back (actions, stdout, vars, error) and animates it (SDD §7).
4. **Nothing student code does may freeze the page.** 500-action limit in `robo.py`, 5 s timeout with `worker.terminate()` plus a warm standby worker (SDD §7.3).
5. **Lab PCs:** Windows 10/11, Chrome or Edge, about 8 GB RAM, standard (non-admin) accounts, screens 1366 × 768. Browser storage may be wiped at logout, so the backup file is the safe copy (SRS A-02).
6. **Language:** all interface text through i18n keys in `src/i18n/en.json` and `ms.json`; English is the default; no hard-coded UI strings. Python code, game function names and code samples are always English.
7. **Only name, school and class** are collected about a student, and they never leave the PC (C-05).
8. **Relative URLs only** (`base: './'`), so the same build works on GitHub Pages and in the offline bundle.

## Code conventions

- Plain JavaScript, ES modules, no TypeScript, no UI framework. Small modules with named exports; JSDoc on exported functions.
- 2-space indent (4 in Python), LF line endings, CRLF only for `.bat` (`.editorconfig`, `.gitattributes`).
- Screens: `src/screens/<name>.js` exports `render(root, ctx)` and `destroy()`. Router uses the hash (`#/login`, `#/map`, `#/level/8`, `#/report`).
- Levels are data. Adding or editing a level never needs an app code change (NFR-20). New check rules go in `src/checker/rules.js`, the reference model in `tools/verify_levels.py`, and `docs/LEVELS.md` "Extensions".
- Stars are three separate achievements kept once earned: Passed, Short code, Bonus (docs/LEVELS.md).
- Feedback never blames the student: "Robo got confused at line 3", never "You made an error" (NFR-10).
- The game art is placeholder (SDD §17, DB-01 to DB-04). Draw from files in `public/assets/art/` or simple shapes behind one function per sprite, so art can be swapped without touching game logic.

## Testing

- Every check rule, error pattern (EN and BM) and store function has a unit test.
- `tests/levels/`: for every level file, run the solution, each wrong sample, the bonus solution and the starter code through the real `robo.py` in Pyodide-in-Node, and assert the same results as `tools/verify_levels.py` (SDD §14).
- Before you say a milestone is done: `npm test` passes, `npm run build` passes, and you have loaded the page in the browser and exercised the feature.

## Definition of done for a milestone

1. Everything in that milestone's checklist in `TASKS.md` works and its acceptance checks pass.
2. `npm test` and `npm run build` pass with no new warnings.
3. Tick the milestone's boxes in `TASKS.md`.
4. Commit: `git add -A` then `git commit -m "M<n>: <short summary>"`. One commit per milestone (more is fine), never commit `node_modules/`, `dist/`, `release/` or `public/pyodide/`.
5. Report back in a few lines: what was built, what was tested, anything left open.

## Don't

- Don't add dependencies without saying why; prefer a few lines of code.
- Don't change the level JSON schema without updating `docs/SDD.md` §6, `docs/LEVELS.md` and `tools/verify_levels.py`.
- Don't use `input()`-based levels, external APIs, analytics, `eval` on the page, or `localStorage` for anything shared between students.
- Don't touch the CSP, the Pyodide version or the offline launcher unless the milestone says so.
- Don't start the next milestone in the same session unless asked.

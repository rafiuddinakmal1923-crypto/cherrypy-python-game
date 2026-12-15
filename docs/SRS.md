# Software Requirements Specification
## Robo Pak Abu: Intro to Python Learning Game (CherryPy, UTP MPU4)

| | |
|---|---|
| Version | 1.0 (draft for approval) |
| Date | 15 Dec 2026 |
| Prepared by | CherryPy technical team |
| Based on | Stage 1 concept and system plan (approved 15 Dec 2026) |

---

## 1. Introduction

### 1.1 Purpose
This document specifies the requirements for **Robo Pak Abu**, a browser-based game that teaches Python fundamentals to 80 Form 4–5 MARA students during a 4-hour CherryPy workshop at Universiti Teknologi PETRONAS (15–17 Jan 2027). It is the reference for developers, content authors, testers and the CherryPy committee, and the input for the Software Design Document (SDD).

### 1.2 Scope
Robo Pak Abu is a static web application. Students write real Python in a code editor, run it inside the browser, and watch Robo, Pak Abu's helper robot, act out the result in two themed worlds:

- **Gerai Pak Abu** (levels 1–7): `print`, variables, data types, arithmetic, comparison
- **Dusun** (levels 8–13): `if`/`elif`/`else`, `for`
- **Session 3** (levels 14–16): `while`, then the **Hari Pasar** capstone that combines both worlds

At the end, every student downloads a personalised **report card** (HTML, printable to PDF) and a **.py file** of their code.

In scope: the game, its 16 levels, the error-friendly runner, progress saving, report export, EN/BM interface toggle, presenter mode, and an offline bundle for lab PCs.

Out of scope (v1): user accounts, any server or database, live facilitator dashboard, leaderboards, sound, mobile or tablet support.

### 1.3 Definitions

| Term | Meaning |
|---|---|
| Pyodide | CPython compiled to WebAssembly; runs real Python in the browser |
| Worker | A browser Web Worker: a background thread with no access to the page |
| Game API | The Python functions Robo understands, e.g. `move()`, `pick()` |
| Action log | The list of game actions recorded while student code runs, replayed as animation |
| Scenario | One test setup for a level (e.g. a ripe tree vs an unripe tree); a level can have several |
| Checkpoint | Levels 7 and 13; they prompt the student to save a backup file |
| Backup file | A `.cherrypy.json` file holding a student's full progress |
| Presenter mode | Projector view for the main speaker |
| Facilitator PIN | A 4-digit code that lets a facilitator unlock levels or open presenter tools |
| MVP | Must ship by feature freeze (5 Jan 2027) |

### 1.4 References
- Stage 1: CherryPy Python Game concept and system plan (Claude Doc)
- SDD.md (companion document)
- LEVELS.md (full level content; produced in Stage 4)
- IEEE Std 830-1998 (structure of this document)

### 1.5 Overview
Section 2 describes the product context and users. Section 3 lists the specific functional and non-functional requirements. Section 4 lists acceptance criteria. Section 5 traces syllabus objectives to levels. Section 6 lists open issues.

---

## 2. Overall description

### 2.1 Product perspective
A new, self-contained product. It has no backend. The same build runs in two modes:

1. **Hosted:** served from GitHub Pages and opened by URL.
2. **Offline:** a folder copied onto each lab PC, started with `start.bat`, which runs a small portable web server and opens the app at `http://localhost:8080`. (Chrome blocks Pyodide when opened directly from `file://`.)

### 2.2 Product functions (summary)
- Log in with name, school and class; resume progress on the same PC or from a backup file
- Navigate a world map of 16 levels that unlock in order
- Read a story card, write Python in an editor, run it, and see an animated result
- Get friendly, bilingual explanations for errors and wrong answers, plus 3 tiered hints
- Earn up to 3 stars per level and a badge per concept
- Save progress automatically and to a backup file
- Download a report card and a .py file
- Switch interface language between English and BM
- Run presenter mode on the projector; facilitators unlock levels with a PIN

### 2.3 User classes

| User | Count | Description | Key needs |
|---|---|---|---|
| Student | 80 | Form 4–5, age 16–17, no programming experience, varied English level, possibly slow typists | Clear instructions, small steps, no scary errors, visible progress, something to take home |
| Main speaker | 1 | Committee member leading from the front | Large-text projector view, demo solutions, keeps the class in step |
| Facilitator | 8–10 | Committee members, 1 per 8–10 students | Unlock a stuck student, see the solution, collect report files |
| Content author | 2–4 | Team members writing levels | Add or edit a level without touching app code |
| Developer | 2–4 | Team members building the app | Simple stack, testable parts, clear docs |

### 2.4 Operating environment
- **Lab PCs (assumed):** Windows 10/11, current Chrome or Edge, about 8 GB RAM, screens of 1366 × 768 or larger, standard (non-admin) user accounts, one student per PC, 2–3 labs.
- **Network:** not required in offline mode. Hosted mode needs internet for the first load (about 15 MB).
- **Projector:** 1920 × 1080 or 1280 × 720, driven by the main speaker's laptop.

### 2.5 Design and implementation constraints
- **C-01** No server-side code and no database. Hosting must cost RM0.
- **C-02** Nothing may be installed on lab PCs. The offline bundle must run from a copied folder.
- **C-03** Python code is always in English. Only interface text is translated.
- **C-04** Stack: Vite + plain JavaScript, Pyodide, CodeMirror 6, HTML Canvas. No frameworks beyond these without team agreement.
- **C-05** Student personal data is limited to name, school and class, and never leaves the PC.
- **C-06** Timeline:

| Date | Milestone |
|---|---|
| 15 Dec 2026 | Requirements and design approved |
| 22 Dec 2026 | Runner, editor and level 1 playable end to end |
| 5 Jan 2027 | Feature freeze: all MVP features and 16 levels |
| 8 Jan 2027 | Internal rehearsal on a Windows PC using a standard, non-admin account and a fresh browser profile |
| 11 Jan 2027 | Test on real lab PCs (first available date) |
| 12–13 Jan 2027 | Fixes only; final offline bundle copied to lab PCs |
| 15–17 Jan 2027 | Event |

### 2.6 User documentation
- One-page student quick guide (printed or on screen at login)
- Facilitator guide: setup, PIN use, common problems, report collection checklist
- Developer README and CLAUDE.md
(Facilitator materials are produced in a later stage.)

### 2.7 Assumptions and dependencies
- **A-01** Lab PCs support WebAssembly and Web Workers (any Chrome/Edge from 2020 onward).
- **A-02** Lab PCs **may wipe browser data** on logout or restart (unconfirmed). The design therefore treats browser storage as temporary and the backup file as the safe copy.
- **A-03** A `.bat` file can be run on lab PCs and a local port (8080) can be opened. **To verify on 11 Jan.** Fallback: hosted URL.
- **A-04** Report files are collected by facilitators with **one thumb drive per lab** (assumed; collection method not yet confirmed).
- **A-05** CherryPy/UTP logos are used on the report card only with permission.
- **A-06** The character and title "Robo Pak Abu" are final.
- **D-01** Pyodide (open source, MPL-2.0), CodeMirror 6 (MIT), a CC0 sprite pack, and a portable static web server binary.

---

## 3. Specific requirements

Priority: **M** = MVP (must ship), **L** = later (only if MVP is stable by 5 Jan).

### 3.1 External interface requirements

**3.1.1 User interfaces**
- **UI-01** All screens fit 1366 × 768 without page scrolling; panels may scroll internally.
- **UI-02** Body text is at least 16 px; code editor text at least 16 px; presenter mode scales to 150%.
- **UI-03** The EN/BM toggle is visible on every screen in the top bar.
- **UI-04** Screens: Welcome, Login, World map, Level, Result, Checkpoint save, Report card, Presenter mode (layouts in SDD §11).

**3.1.2 Hardware interfaces**
- **HW-01** Keyboard and mouse only. No camera, microphone or audio required.

**3.1.3 Software interfaces**
- **SW-01** Runs in Chrome or Edge (current and previous major version).
- **SW-02** Uses the browser's `localStorage` and file download/upload APIs.

**3.1.4 Communication interfaces**
- **CI-01** The app makes **no network requests** at runtime other than loading its own files from the same origin.

### 3.2 Functional requirements

#### Login and session
| ID | Requirement | Pri |
|---|---|---|
| FR-01 | The student enters name, school and class (all required, max 40 characters each) to start. | M |
| FR-02 | If progress for the same name + school + class exists on this PC, the app offers "Continue as <name>" and restores it. | M |
| FR-03 | The login screen offers "Load backup file", which restores progress from a `.cherrypy.json` file. | M |
| FR-04 | Python loads in the background on the welcome and login screens, with a progress indicator. The student can type login details while it loads. | M |

#### World map and navigation
| ID | Requirement | Pri |
|---|---|---|
| FR-05 | The world map shows all 16 levels grouped by world, with stars earned and lock state. | M |
| FR-06 | A level unlocks when the previous level is passed. Level 1 is always unlocked. | M |
| FR-07 | Passed levels can be replayed; the best result is kept. | M |
| FR-08 | A facilitator can unlock any level for a student by entering the facilitator PIN. Unlocked-by-PIN levels are marked on the report card as "unlocked by facilitator". | M |

#### Level play
| ID | Requirement | Pri |
|---|---|---|
| FR-09 | Each level shows a story card, the task, the concept being taught, and the starter code. | M |
| FR-10 | The code editor provides Python syntax highlighting, line numbers, auto-indent after `:`, bracket and quote closing, and Tab inserting 4 spaces. | M |
| FR-11 | **Run** executes the student's code as real Python. **Reset** restores the starter code after confirmation. | M |
| FR-12 | While code runs, the Run button shows a running state and cannot be pressed again. | M |
| FR-13 | Output from `print` appears in an output console below the game view. | M |
| FR-14 | Game API calls are recorded and replayed as an animation in the game view, at normal or fast speed. | M |
| FR-15 | Code that runs longer than 5 seconds, or makes more than 500 game actions, is stopped, and a friendly "your loop never ends" message is shown. | M |
| FR-16 | The student's code for every level is kept, including unfinished attempts. | M |
| FR-17 | `input()` is not supported; calling it shows a friendly message explaining the game gives values instead. | M |

#### Checking, feedback and hints
| ID | Requirement | Pri |
|---|---|---|
| FR-18 | After each run, the level checker decides **Passed** or **Not yet**, using the level's checks over one or more scenarios. | M |
| FR-19 | On **Not yet**, the app shows which scenario failed in plain words (e.g. "Test 2: the unripe tree was picked"). | M |
| FR-20 | Python errors are translated into a friendly EN/BM message that names the problem and the line, and the line is highlighted in the editor. The original error is available behind "Show Python's message". | M |
| FR-21 | The translator covers at least: missing colon, missing or unexpected indent, unclosed bracket or quote, misspelt name (with a "did you mean" suggestion), `=` vs `==`, mixing text and numbers, division by zero, and the timeout. Unknown errors fall back to a generic friendly message plus Python's text. | M |
| FR-22 | Each level has 3 hints, from a nudge to almost the answer. Hint 1 is always available; hints 2 and 3 unlock after a failed run or 60 seconds. | M |
| FR-23 | The Result screen on pass shows stars earned, the concept badge (first time), and **Next level** / **Try bonus**. | M |

#### Stars and badges
| ID | Requirement | Pri |
|---|---|---|
| FR-24 | Stars per level: ★1 for passing; ★2 for passing with code at or under the level's line target; ★3 for passing the bonus challenge. | M |
| FR-25 | Concept badges (Print, Variables, Data Types, Arithmetic, Comparison, If/Else, For Loop, While Loop, Problem Solver) are awarded when all levels for that concept are passed. | M |

#### Saving
| ID | Requirement | Pri |
|---|---|---|
| FR-26 | Progress (code, results, stars, hints used, timestamps) is saved to browser storage after every run and every level change. | M |
| FR-27 | **Save backup** is available on the world map at any time. After levels 7 and 13 the app prompts the student to save a backup file. | M |
| FR-28 | Backup files include a schema version and are validated on load; an invalid file shows a friendly error and changes nothing. | M |

#### Report card and code export
| ID | Requirement | Pri |
|---|---|---|
| FR-29 | The report card shows: student name, school, class, date, levels completed, stars per level and total, badges earned, time spent, levels unlocked by facilitator, and the student's code for each level. | M |
| FR-30 | **Download report** saves a self-contained HTML file named `CherryPy_<Name>_<Class>.html` (unsafe characters removed). | M |
| FR-31 | **Print** opens the browser's print dialog with a print layout of A4 pages, so students or facilitators can save a PDF. | M |
| FR-32 | **Download code** saves a `.py` file containing every level's code with a comment header per level; the file runs in standard Python without errors (game calls kept as comments or stub functions). | M |
| FR-33 | The report card is available any time from the world map, showing progress so far. | M |

#### Language
| ID | Requirement | Pri |
|---|---|---|
| FR-34 | All interface text, story cards, instructions, hints and friendly error messages are available in English (default) and BM. | M |
| FR-35 | The toggle switches language instantly without losing code or progress, and the choice is remembered. | M |
| FR-36 | Python keywords, game API names and code in examples are always English. | M |

#### Presenter and facilitator tools
| ID | Requirement | Pri |
|---|---|---|
| FR-37 | Presenter mode (opened from a hidden shortcut plus the PIN) shows the level screen at 150% scale and a solution panel for the current level. | M |
| FR-38 | The facilitator PIN is set in a config file, not hard-coded in level files. | M |

#### Offline and deployment
| ID | Requirement | Pri |
|---|---|---|
| FR-39 | The build produces an offline bundle (folder and zip) containing the app, Pyodide, a portable web server and `start.bat`, runnable without installation or internet. | M |
| FR-40 | The build also deploys to GitHub Pages from the same source. | M |

#### Later (nice-to-have)
| ID | Requirement | Pri |
|---|---|---|
| FR-41 | Sound effects with a mute toggle (off by default). | L |
| FR-42 | Free-play sandbox unlocked after the capstone. | L |
| FR-43 | Certificate page with a QR code. | L |
| FR-44 | Live facilitator dashboard. | L |

### 3.3 Non-functional requirements

**Performance**
- **NFR-01** First load to a usable login screen in ≤ 30 s on a lab PC in offline mode; Python ready in ≤ 30 s after that.
- **NFR-02** A typical level run (code plus checks over all scenarios) returns a result in ≤ 2 s.
- **NFR-03** Animation runs smoothly (target 30 fps) on the assumed lab PCs.
- **NFR-04** After a timeout, the runner is ready again in ≤ 5 s.

**Reliability**
- **NFR-05** A closed tab or browser crash loses at most the last unsaved run.
- **NFR-06** A broken or missing level file shows an error for that level only; other levels keep working.
- **NFR-07** No student code can freeze or crash the page.

**Usability**
- **NFR-08** A first-time student can log in and pass level 1 within 5 minutes without help (verified with 3–5 non-programmer testers).
- **NFR-09** Instructions use short sentences and everyday words, at roughly SPM English level; each friendly error message is at most 2 sentences.
- **NFR-10** Errors never blame the student ("Robo got confused at line 3" rather than "You made an error").
- **NFR-11** No raw Python traceback is shown unless the student opens it.

**Accessibility**
- **NFR-12** Text contrast meets WCAG 2.1 AA (4.5:1).
- **NFR-13** Fruit states and pass/fail are shown by shape or icon as well as colour.
- **NFR-14** All controls work with the keyboard and show a visible focus outline.

**Compatibility and portability**
- **NFR-15** Works on Chrome and Edge (current and previous version) on Windows 10/11.
- **NFR-16** Offline bundle size ≤ 60 MB.

**Security and privacy**
- **NFR-17** Student code runs only inside the worker, with no access to the page or storage.
- **NFR-18** A Content Security Policy restricts network connections to the app's own origin.
- **NFR-19** No analytics, tracking or third-party scripts.

**Maintainability**
- **NFR-20** A new level can be added by adding one JSON file and its translations; no app code changes.
- **NFR-21** Every level's reference solution and known-wrong samples are tested automatically.

### 3.4 Content requirements
- **CR-01** 16 levels as defined in the Stage 1 level map and fully specified in LEVELS.md.
- **CR-02** Each level has: id, world, concept, story (EN/BM), task (EN/BM), starter code, line target, scenarios, checks, bonus challenge, 3 hints (EN/BM), reference solution, and at least 2 wrong samples.
- **CR-03** Fixed in-game prices: nasi lemak RM3.00, teh tarik RM1.50, durian RM15.
- **CR-04** Each level is reviewed by a second team member before freeze.
- **CR-05** Estimated play time fits the schedule: levels 1–7 ≈ 60 min, 8–13 ≈ 60 min, 14–16 ≈ 60 min.

---

## 4. Acceptance criteria

The release is accepted when all of these pass:

| ID | Criterion | How tested |
|---|---|---|
| AC-01 | All 16 reference solutions pass and all wrong samples fail. | Automated test |
| AC-02 | The 10 error types in FR-21 each produce the expected friendly message in EN and BM. | Automated test |
| AC-03 | `while True: pass` and `while True: move()` are both stopped with the friendly loop message, and the next run works. | Automated + manual |
| AC-04 | Progress survives a browser close and reopen on the same PC. | Manual |
| AC-05 | Progress restored from a backup file on a different PC matches the original. | Manual |
| AC-06 | Report HTML opens offline on another PC and prints to a readable A4 PDF. | Manual |
| AC-07 | The downloaded .py file runs in standard Python 3 without errors. | Automated |
| AC-08 | Offline bundle starts with `start.bat` on a lab PC with a standard account and no internet. | Manual, 11 Jan |
| AC-09 | Hosted version on GitHub Pages works end to end. | Manual |
| AC-10 | 3–5 non-programmer testers pass level 1 in ≤ 5 minutes unaided; at least 3 of them finish levels 1–7 in ≤ 60 minutes. | Pilot before 5 Jan |
| AC-11 | Every screen fits 1366 × 768 without page scrolling, in both languages. | Manual |
| AC-12 | The app makes no outbound network requests in offline mode. | Browser network tab |

---

## 5. Traceability: syllabus to levels

| Learning objective | Levels | Badge |
|---|---|---|
| Variables and basic data types | 2, 3 (used throughout) | Variables, Data Types |
| Arithmetic operators | 4, 5, 7, 13, 16 | Arithmetic |
| Comparison operators | 6, 8–10, 14, 15 | Comparison |
| Conditionals (`if`, `elif`, `else`) | 8, 9, 10, 12 | If/Else |
| `for` loops | 11, 12, 13 | For Loop |
| `while` loops | 14, 15 | While Loop |
| Problem solving and computational thinking | 7, 13, 16 | Problem Solver |
| Output with `print` | 1 (used throughout) | Print |

---

## 6. Open issues

| ID | Issue | Owner | Needed by |
|---|---|---|---|
| OI-01 | Do lab PCs keep browser data after logout/restart? (Design assumes no.) | Committee, ask lab admin | 22 Dec |
| OI-02 | Can lab PCs run `.bat` files and open port 8080? Ask the lab admin now rather than waiting for 11 Jan. | Committee | 22 Dec |
| OI-03 | Lab PC browser and Windows version. | Committee | 22 Dec |
| OI-04 | Confirm thumb drive per lab for collecting report files. | Committee | 5 Jan |
| OI-05 | Permission to use CherryPy and UTP logos on the report card. | Committee | 5 Jan |
| OI-06 | First access to real lab PCs is 11 Jan, only 4 days before the event. Request earlier access if possible. | Committee | ASAP |

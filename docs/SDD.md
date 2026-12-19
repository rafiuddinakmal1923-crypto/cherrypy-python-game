# Software Design Document
## Robo Pak Abu: Intro to Python Learning Game (CherryPy, UTP MPU4)

| | |
|---|---|
| Version | 1.0 (draft for approval) |
| Date | 15 Dec 2026 |
| Implements | SRS.md v1.0 |

---

## 1. Introduction

This document describes how Robo Pak Abu is built: its architecture, components, data formats, the Python runner and sandbox, the error translator, report export, folder structure and testing. Requirement IDs (FR-xx, NFR-xx) refer to SRS.md.

**Design principles**
1. **Static only.** Everything runs in the browser; there is no server (C-01).
2. **Content is data.** Levels are JSON files; adding a level needs no code change (NFR-20).
3. **Student code never touches the page.** It runs in a worker and returns data (NFR-07, NFR-17).
4. **Run first, animate second.** Code runs to completion, then the recorded actions are replayed. Results are repeatable and the animation can't be broken by student code.
5. **Assume storage is temporary.** Browser storage is a convenience; the backup file is the safe copy (A-02).

---

## 2. Architecture overview

```mermaid
flowchart LR
  subgraph Page["Main thread (page)"]
    UI["Screens and router"]
    ED["Code editor<br/>CodeMirror 6"]
    LL["Level loader"]
    CK["Checker"]
    ET["Error translator"]
    GR["Game renderer<br/>Canvas replay"]
    ST["Progress store"]
    RP["Report generator"]
    I18N["i18n"]
  end
  subgraph Worker["Web Worker (sandbox)"]
    PY["Pyodide<br/>CPython"]
    API["robo game API<br/>Python module"]
  end
  LS[("localStorage")]
  BK[/"Backup file<br/>.cherrypy.json"/]
  OUT[/"Report .html<br/>Code .py"/]

  UI --> ED
  UI --> LL
  ED -- "code + scenario" --> RUN["Runner client"]
  RUN -- "postMessage" --> PY
  PY --- API
  PY -- "result: log, stdout, vars, error" --> RUN
  RUN --> CK
  RUN --> ET
  CK --> GR
  CK --> ST
  ST <--> LS
  ST <--> BK
  ST --> RP
  RP --> OUT
  I18N --> UI
```

**Run sequence**
1. The student presses **Run**. The page sends the code and each scenario's setup to the worker.
2. For each scenario, the worker resets the game state, runs the code with Pyodide, and returns the action log, printed output, a snapshot of simple variables, and any error.
3. If there is an error, the error translator turns it into a friendly message and the editor highlights the line.
4. Otherwise the checker evaluates the level's checks on every scenario's result.
5. The renderer replays scenario 1's action log (and the failed scenario, if any).
6. The result screen shows stars or the "not yet" explanation, and the store autosaves.

---

## 3. Technology choices

| Concern | Choice | Notes |
|---|---|---|
| Build | Vite, plain JavaScript (ES modules) | `npm run dev`, `npm run build` |
| Python | Pyodide, latest stable at setup, pinned in `package.json` | Files copied to `public/pyodide/` at build time; never loaded from a CDN |
| Editor | CodeMirror 6 with `@codemirror/lang-python` | |
| Rendering | HTML Canvas 2D | CC0 sprite pack (e.g. Kenney) or emoji fallback |
| Tests | Vitest (unit), Pyodide in Node for level tests, Playwright (smoke) | |
| Offline server | A portable single-file static server for Windows (e.g. `miniserve.exe`) | Must serve `.wasm` as `application/wasm`; verify in Stage 3 |
| Hosting | GitHub Pages | |

---

## 4. Component breakdown

| Component | File(s) | Responsibility | SRS |
|---|---|---|---|
| App shell and router | `src/main.js`, `src/router.js` | Boots the app, starts Pyodide loading, switches screens by hash (`#/login`, `#/map`, `#/level/8`, `#/report`) | FR-04, FR-05 |
| Screens | `src/screens/*.js` | One module per screen; each exports `render(root, ctx)` and `destroy()` | UI-04 |
| i18n | `src/i18n/i18n.js`, `en.json`, `ms.json` | `t(key, params)`, language switch event, fallback to EN | FR-34–36 |
| Progress store | `src/store/store.js` | Profile and progress in memory; autosave to localStorage; backup export/import with validation | FR-01–03, FR-26–28 |
| Level loader | `src/levels/loader.js` | Loads `levels/index.json` and each level file; validates against the schema; isolates a broken level | FR-09, NFR-06 |
| Editor | `src/editor/editor.js` | CodeMirror setup, error-line highlight, get/set code | FR-10, FR-20 |
| Runner client | `src/runner/runner.js` | Owns the worker; sends runs; enforces the 5 s timeout; keeps a warm standby worker | FR-11, FR-15 |
| Runner worker | `src/runner/worker.js` | Loads Pyodide, installs the `robo` module, runs code per scenario, returns results | FR-13–15, FR-17 |
| Game API | `src/runner/robo.py` | Python functions per world; records actions; enforces the 500-action limit | FR-14 |
| Checker | `src/checker/checker.js`, `rules.js` | Evaluates declarative checks; returns pass/fail per scenario with a reason key; computes stars | FR-18, FR-19, FR-24 |
| Error translator | `src/errors/translate.js`, `patterns.js` | Parses Python errors, matches patterns, builds the friendly message | FR-20, FR-21 |
| Game renderer | `src/game/renderer.js`, `gerai.js`, `dusun.js` | Draws the world from its initial state; replays the action log step by step | FR-14 |
| Hints | `src/screens/level.js` (hint panel) | Tiered unlock rules | FR-22 |
| Badges | `src/store/badges.js` | Awards concept badges from passed levels | FR-25 |
| Report generator | `src/report/report.js`, `template.html`, `print.css` | Builds the self-contained HTML, the .py export, the print view | FR-29–33 |
| Audio | `src/audio/audio.js`, `sounds.js`, `music.js`, `src/ui/audio-toggles.js` | Sound effects and a looping soundtrack, synthesised with Web Audio (no audio files, no fetch). One lazily created `AudioContext`, created or resumed only from a click on a top-bar switch. `play(name)` is silent when the switch is off or Web Audio is missing. The music uses a look-ahead scheduler (25 ms timer, 0.12 s window) on the audio clock and pauses on `visibilitychange`. Both switches default off; the choice is in `sessionStorage['cherrypy.audio.v1']` only | UI.md §6a |
| Presenter mode | `src/presenter/presenter.js` | Shortcut `Ctrl+Shift+P`, PIN check, 150% scale, solution panel | FR-37 |
| Facilitator unlock | `src/presenter/unlock.js` | PIN dialog from the level padlock | FR-08 |
| Config | `public/config.json` | PIN, default language, timeouts | FR-38 |

---

## 5. Data model

### 5.1 Profile and progress (in memory, localStorage, backup)

```json
{
  "schema": "cherrypy.progress.v1",
  "student": {
    "id": "aisyah-binti-ali|mrsm-taiping|4-bestari",
    "name": "Aisyah binti Ali",
    "school": "MRSM Taiping",
    "class": "4 Bestari"
  },
  "lang": "en",
  "createdAt": "2027-01-15T08:05:12+08:00",
  "updatedAt": "2027-01-15T10:41:03+08:00",
  "levels": {
    "8": {
      "status": "passed",
      "unlockedBy": "progress",
      "code": "if is_ripe():\n    pick()\n",
      "stars": { "passed": true, "short": true, "bonus": false },
      "runs": 4,
      "hintsUsed": 1,
      "firstOpenedAt": "2027-01-15T09:40:00+08:00",
      "passedAt": "2027-01-15T09:46:21+08:00",
      "timeSpentSec": 381
    }
  },
  "badges": ["print", "variables", "datatypes"]
}
```

- `status`: `locked` | `open` | `passed`
- `unlockedBy`: `progress` | `facilitator`
- `stars`: the three separate stars of docs/LEVELS.md (Passed, Short code, Bonus), each kept once earned. Older files with `stars: <number>` and `bonusPassed` are converted by `migrate()`.
- `lastBackupAt` (optional, ISO string or null): when the student last saved a backup file. Records without it stay valid v1. `store.backupStatus()` gives `{ lastBackupAt, passedSinceBackup }` (levels passed after that time; all passed levels if never).
- `passedCode` (optional string, at most 20000 characters): the code that last passed the level. Set by `store.recordPass(id, code)` on every pass (first and later); never changed by later edits to `code`, so the code download can use code that is known to work. Records without it stay valid v1.
- `code` is at most 20000 characters per level. The store cuts longer code when saving and when loading or importing (the strict `validateProgress` still reports it).
- `student.id` = lower-case, trimmed, spaces to hyphens, joined with `|`. Used as the localStorage key suffix: `cherrypy.v1.<id>`. The last active id is kept in `cherrypy.v1.last`.

### 5.2 Run result (worker to page)

```json
{
  "scenario": "unripe",
  "ok": true,
  "stdout": "Tunggu dulu!\n",
  "actions": [
    { "t": "check", "x": 0, "result": "raw" },
    { "t": "say", "text": "Tunggu dulu!" }
  ],
  "vars": { "count": 0 },
  "finalState": { "robot": { "x": 0 }, "trees": [{ "state": "raw", "picked": false }], "basket": [] },
  "error": null,
  "durationMs": 37
}
```

`error`, when present: `{ "type": "SyntaxError", "message": "expected ':'", "line": 1, "col": 15, "raw": "<full traceback>" }`, or `{ "type": "Timeout" }` / `{ "type": "ActionLimit" }`.

`vars` holds only top-level student variables of type `int`, `float`, `str` or `bool` (names not starting with `_`, game API names excluded).

`varTypes` gives the Python type name of each of those variables (`{ "price": "float" }`), because JSON can't tell `3` from `3.0`. The `var_type` rule reads it.

### 5.3 Action types

| World | `t` | Fields | Drawn as |
|---|---|---|---|
| both | `print` | `text` | Line in the output console (and speech bubble at the gerai) |
| gerai | `serve` | `item`, `qty` | Robo places plates on the counter |
| gerai | `customer` | `money` | Next customer walks up holding money |
| gerai | `change` | `amount` | Robo hands over coins |
| dusun | `move` | `x` | Robo steps one tree to the right |
| dusun | `check` | `x`, `result` | Robo looks at the fruit; a state icon appears |
| dusun | `pick` | `x`, `ok` | Fruit goes into the basket (`ok:false` = fruit wasn't ripe: shake animation) |
| dusun | `wait` | `x` | Robo shows a clock icon |
| dusun | `throw` | `x` | Rotten fruit goes into the compost bin |
| dusun | `water` | `x` | Water splash on the tree |

---

## 6. Level file format

One file per level: `levels/NN-slug.json`. Text fields are objects with `en` and `ms`. `levels/index.json` lists the files in order and groups them by world.

### 6.1 Schema (fields)

| Field | Type | Notes |
|---|---|---|
| `id` | number | 1–16 |
| `world` | `"gerai"` \| `"dusun"` \| `"pasar"` | |
| `concept` | string | Badge key, e.g. `"if"` |
| `title`, `story`, `task` | i18n text | `task` may use Markdown inline code |
| `starterCode` | string | Shown on first open and after Reset |
| `lineTarget` | number | Non-empty, non-comment lines for ★2 |
| `api` | string[] | Game functions available in this level (others raise a friendly NameError) |
| `scenarios` | object[] | Each: `id`, `label` (i18n), `setup` (world initial state) |
| `checks` | object[] | Declarative rules (§6.3), applied to every scenario unless `scenario` is set |
| `bonus` | object | `task` (i18n), `checks` (extra rules), optional `lineTarget` |
| `hints` | i18n text[3] | From nudge to near-answer |
| `solution` | string | Reference answer (tests, presenter panel) |
| `wrongSamples` | object[] | `{ "code", "expectFail": "<reason key>" }`, at least 2 |
| `estMinutes` | number | |

### 6.2 Example: level 8

```json
{
  "id": 8,
  "world": "dusun",
  "concept": "if",
  "title": { "en": "Only the ripe one", "ms": "Yang masak sahaja" },
  "story": {
    "en": "Pak Abu says: \"Only pick a durian when it is ripe. Unripe durian is no good!\"",
    "ms": "Pak Abu berkata: \"Petik durian bila dah masak sahaja. Durian mentah tak sedap!\""
  },
  "task": {
    "en": "Use `if is_ripe():` so Robo only calls `pick()` when the fruit is ripe.",
    "ms": "Guna `if is_ripe():` supaya Robo hanya panggil `pick()` bila buah masak."
  },
  "starterCode": "# Pick the durian only if it is ripe\n",
  "lineTarget": 2,
  "api": ["is_ripe", "pick", "print"],
  "scenarios": [
    { "id": "ripe",   "label": { "en": "Ripe tree",   "ms": "Pokok masak" },  "setup": { "trees": ["ripe"] } },
    { "id": "unripe", "label": { "en": "Unripe tree", "ms": "Pokok mentah" }, "setup": { "trees": ["raw"] } }
  ],
  "checks": [
    { "rule": "picked_count", "equals": 1, "scenario": "ripe",   "reason": "ripe_not_picked" },
    { "rule": "picked_count", "equals": 0, "scenario": "unripe", "reason": "unripe_picked" },
    { "rule": "code_contains", "pattern": "\\bif\\b", "reason": "use_if" }
  ],
  "bonus": {
    "task": { "en": "Also print \"Not yet!\" when it isn't ripe.", "ms": "Cetak juga \"Belum lagi!\" bila belum masak." },
    "checks": [ { "rule": "stdout_contains", "text": "Not yet!", "scenario": "unripe", "reason": "bonus_print" } ]
  },
  "hints": [
    { "en": "An if line ends with a colon `:`.", "ms": "Baris if berakhir dengan titik bertindih `:`." },
    { "en": "The line under the if must start with 4 spaces.", "ms": "Baris di bawah if mesti mula dengan 4 ruang." },
    { "en": "Try:\n```\nif is_ripe():\n    pick()\n```", "ms": "Cuba:\n```\nif is_ripe():\n    pick()\n```" }
  ],
  "solution": "if is_ripe():\n    pick()\n",
  "wrongSamples": [
    { "code": "pick()\n", "expectFail": "unripe_picked" },
    { "code": "if is_ripe()\n    pick()\n", "expectFail": "SyntaxError" }
  ],
  "estMinutes": 8
}
```

### 6.3 Check rules

| Rule | Parameters | Passes when |
|---|---|---|
| `stdout_contains` | `text`, `ignoreCase?` | Printed output contains the text |
| `stdout_not_empty` | none | Printed output has something other than whitespace |
| `stdout_equals` | `text` | Printed output equals the text (trailing whitespace ignored) |
| `var_equals` | `name`, `value`, `tolerance?` | Variable exists and equals value (numbers within tolerance, default 0.001) |
| `var_type` | `name`, `type` | Variable exists with Python type `int` / `float` / `str` / `bool` |
| `action_count` | `action`, `equals` \| `min` \| `max` | Count of that action type matches |
| `picked_count` | `equals` | Number of successful picks |
| `no_bad_picks` | — | No `pick` with `ok:false` |
| `all_ripe_picked` | — | Every ripe tree in the row was picked |
| `robot_at` | `x` | Robo's final position |
| `state_equals` | `path`, `value` | A value in `finalState`, e.g. `basket.length` |
| `code_contains` | `pattern` (regex), `flags?` | Student code uses the required construct. `# comments` are removed first |
| `code_not_contains` | `pattern`, `flags?` | The opposite of `code_contains` (comments removed first) |
| `range_iterations` | `action`, `equals` | Passes if the run did `action` `equals` times; else fails only when the first literal `range(...)` in the code does not run `equals` times (see LEVELS.md "Extensions") |
| `serve_item` | `item` | Every `serve()` names `item` as text (case-insensitive) |
| `no_missed_sales` | `price` | Every customer with money >= price is served before the next `next_customer()` (or the run ends) while Robo still has stock (picks minus serves > 0) |
| `code_lines_max` | `max` | Non-empty, non-comment lines ≤ max |

Each failed check returns its `reason` key; the page shows `t("reason." + key)` with the scenario label. The **first** failed check in level order is shown, so feedback stays focused.

**Stars** (FR-24): ★1 = all `checks` pass in all scenarios. ★2 = ★1 and `code_lines ≤ lineTarget`. ★3 = ★1 and all `bonus.checks` pass. The best stars ever earned are kept.

---

## 7. Code runner and sandbox

### 7.1 Worker protocol

Page → worker:
```json
{ "type": "init", "pyodideUrl": "./pyodide/" }
{ "type": "run", "runId": 17, "levelId": 8, "code": "...", "api": ["is_ripe","pick","print"],
  "scenarios": [ { "id": "ripe", "setup": {...} }, { "id": "unripe", "setup": {...} } ] }
```
Worker → page:
```json
{ "type": "progress", "stage": "loading", "pct": 40 }
{ "type": "ready" }
{ "type": "result", "runId": 17, "results": [ /* one Run result per scenario, §5.2 */ ] }
```

### 7.2 Running one scenario (inside the worker)
1. `robo.reset(setup, allowed_api)`: builds the world state, clears the action log and counter.
2. Create a fresh globals dict containing only the allowed API functions and `print` (captured).
3. `pyodide.runPython(code, { globals, filename: "main.py" })`, so error line numbers match the editor.
4. Collect `stdout`, `robo.actions`, `robo.state`, and the simple variables from globals.
5. On exception: capture type, message, line and column from the traceback frame for `main.py`.

### 7.3 Stopping runaway code
- **Action limit:** each game call increments a counter; at 500 `robo` raises `ActionLimit`. This catches `while` loops that call `move()` or `water()` instantly.
- **Timeout:** the runner client starts a 5 s timer per run. If no result arrives, it calls `worker.terminate()`, reports `Timeout`, and switches to a **warm standby worker** that was loaded in advance, then starts a new standby in the background (NFR-04).
- Pyodide's interrupt buffer is not used because it needs cross-origin isolation headers, which GitHub Pages and simple static servers can't set.

### 7.4 Sandbox restrictions
- The worker has no DOM and no access to the page's storage (NFR-17).
- Before student code runs, `builtins.input` is replaced with a function that raises a friendly `InputNotSupported` error (FR-17).
- `import js` and `import pyodide` are blocked with an import hook; the student sees "That module isn't available in this game."
- CSP meta tag: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'` (NFR-18). Verify Pyodide loads under it in Stage 3.

### 7.5 Game API (`robo.py`)

**Gerai Pak Abu (levels 1–7)**

| Function | Returns | Action | Notes |
|---|---|---|---|
| `print(...)` | — | `print` | Standard print; also shown in Robo's speech bubble |
| `next_customer()` | `float`, money the customer has | `customer` | Values come from the scenario `setup.customers` |
| `serve(item, qty)` | — | `serve` | `item` is `"nasi lemak"` or `"teh tarik"` |
| `give_change(amount)` | — | `change` | Checker compares with the expected change |

Levels 1–6 are checked mostly on `print` output and variables; the game view shows the stall, a signboard and a menu board that display the student's values.

**Dusun (levels 8–16)**

| Function | Returns | Action | Notes |
|---|---|---|---|
| `move()` | — | `move` | One tree to the right; at the row's end: friendly error "Robo can't walk past the last tree" |
| `check()` | `"ripe"`, `"raw"` or `"rotten"` | `check` | State of the tree Robo stands at |
| `is_ripe()` | `bool` | `check` | Shortcut for `check() == "ripe"` (levels 8–9, 12) |
| `pick()` | — | `pick` | Records `ok:false` if not ripe (no exception, so the checker can explain) |
| `wait()` | — | `wait` | |
| `throw()` | — | `throw` | |
| `water()` | — | `water` | |

In levels 14–15 the student owns the counters (`tank`, `basket`), so the loop logic is theirs; the checker reads them from `vars`.

**Capstone (level 16, `pasar`)** uses the Dusun functions on a row of 10, then the Gerai functions to sell the harvest.

Each level's `api` list limits which functions exist, so level 1 has no `move()` to get lost in.

---

## 8. Error translation layer

### 8.1 Flow
1. Take `{type, message, line}` from the run result.
2. Try each pattern in `patterns.js` in order; the first match gives a message key and parameters.
3. Render `t("err." + key, params)` in the current language, prefixed with "Line N:".
4. Highlight line N in the editor; keep the raw text behind "Show Python's message".

Python 3.10+ (used by Pyodide) already gives precise messages such as `expected ':'` and `'(' was never closed`, which keeps the patterns simple.

### 8.2 Patterns (MVP)

| Key | Matches | English message | BM message |
|---|---|---|---|
| `missing_colon` | SyntaxError `expected ':'` | Line {n}: this line needs a colon `:` at the end. | Baris {n}: baris ini perlukan titik bertindih `:` di hujung. |
| `need_indent` | IndentationError `expected an indented block` | Line {n} should start with 4 spaces, because it belongs to the line above. | Baris {n} perlu mula dengan 4 ruang kerana ia milik baris di atas. |
| `unexpected_indent` | IndentationError `unexpected indent` | Line {n} has extra spaces at the start. Remove them. | Baris {n} ada ruang lebih di depan. Buang ruang itu. |
| `indent_mismatch` | IndentationError `unindent does not match`, TabError | Line {n}: the spaces at the start don't line up with the lines above. Use 4 spaces for each step in. | Baris {n}: ruang di depan tidak sejajar dengan baris di atas. Guna 4 ruang bagi setiap langkah ke dalam. |
| `unclosed_bracket` | SyntaxError `was never closed` | A bracket opened on line {n} is never closed. Add the matching `{close}`. | Kurungan yang dibuka di baris {n} tidak ditutup. Tambah `{close}`. |
| `unclosed_quote` | SyntaxError `unterminated string literal` | The text on line {n} is missing its closing quote `"`. | Teks di baris {n} tiada tanda petik penutup `"`. |
| `assign_in_condition` | SyntaxError `invalid syntax. Maybe you meant '=='` | Line {n}: to compare, use `==` (two equals signs). One `=` stores a value. | Baris {n}: untuk banding, guna `==` (dua sama dengan). Satu `=` untuk simpan nilai. |
| `name_typo` | NameError `name 'X' is not defined` + a close match | Robo doesn't know `{name}`. Did you mean `{suggest}`? | Robo tak kenal `{name}`. Maksud anda `{suggest}`? |
| `name_undefined` | NameError, no close match | `{name}` is used on line {n} before it has a value. Create it first, e.g. `{name} = 0`. | `{name}` digunakan di baris {n} sebelum ada nilai. Cipta dulu, contoh `{name} = 0`. |
| `text_plus_number` | TypeError `can only concatenate str` / `unsupported operand type(s)` with str | Line {n} mixes text and a number. Use a comma in print: `print("Total:", total)`. | Baris {n} campur teks dan nombor. Guna koma dalam print: `print("Jumlah:", total)`. |
| `zero_division` | ZeroDivisionError | Line {n} divides by zero, which isn't possible. | Baris {n} bahagi dengan sifar, tidak boleh. |
| `timeout` | Timeout / ActionLimit | Your loop never ends! Check that something changes each time round, e.g. `tank = tank - 2`. | Gelung anda tak berhenti! Pastikan ada yang berubah setiap pusingan, contoh `tank = tank - 2`. |
| `input_not_supported` | InputNotSupported | This game gives you the values, so `input()` isn't needed here. | Permainan ini beri nilai, jadi `input()` tidak diperlukan. |
| `row_end` | RowEnd (LEVELS.md) | Robo can't walk past the last tree. If you're using a loop, check that it stops. | Robo tak boleh berjalan melepasi pokok terakhir. Jika anda guna gelung, pastikan ia berhenti. |
| `not_at_tree` | NotAtTree (LEVELS.md) | Robo is at the gate. Use `move()` to walk to a tree first. | Robo berada di pintu pagar. Guna `move()` untuk berjalan ke pokok dulu. |
| `generic` | anything else | Robo got confused at line {n}. Check spelling, brackets and spaces. | Robo keliru di baris {n}. Semak ejaan, kurungan dan ruang. |
| `generic_noline` | anything else, no line number | Robo got confused. Check spelling, brackets and spaces. | Robo keliru. Semak ejaan, kurungan dan ruang. |

"Did you mean" uses a Levenshtein distance ≤ 2 against the level's API names, Python built-ins and the student's own variable names, and also catches case slips (`Print` → `print`, `True`/`true`). Names of 2–3 letters only get a suggestion at distance 1, and one-letter names only a case slip, so `i` never becomes `in`. Student names come first, then the level API, then built-ins; the first closest match wins.

`{close}` is the bracket that matches the one Python reports (`)`, `]` or `}`). The BM text for `indent_mismatch`, `row_end`, `not_at_tree` and `generic_noline` still needs the native-speaker read (M11).

---

## 9. Storage and backup

- **Autosave:** the store writes the whole progress object to `localStorage["cherrypy.v1.<id>"]` after every run, level change, hint use and language change (debounced 500 ms). Writes are wrapped in try/catch; a failure shows a small banner "Saving to this PC failed: please save a backup file." (`store.saveOk()` is false until the next successful write.)
- **Two tabs, one student:** before each write the store re-reads the stored record and merges per level: status passed > open > locked, stars OR, runs/hintsUsed/timeSpentSec max, earliest `firstOpenedAt`/`passedAt`, badges union, latest `lastBackupAt`. `code`, `passedCode` (and `lang`) keep this tab's value only if this tab changed it since it last loaded or saved, otherwise the stored value. When storage still holds exactly the string this tab last wrote, the read-check-merge step is skipped. The app calls `store.reloadFromStorage()` on a `storage` event for the student's key.
- **Unreadable records:** a stored value that cannot be read (bad JSON, wrong shape) is never overwritten silently: it is first copied to `cherrypy.v1.<id>.unreadable-<ISO time>`, once per distinct unreadable value per session (a failing write does not multiply copies). Code that lists students (`src/app/students.js`, using `progressIdFromKey()`) ignores those copies and `cherrypy.v1.last`.
- **Backup export:** `Save backup` serialises the progress object to `CherryPy_<Name>_<Class>.cherrypy.json` and downloads it (Blob + `<a download>`).
- **Backup import:** file picker on the login screen; validates `schema`, required fields and types (and that `student.id` matches the name, school and class); on success replaces local progress for that student. Over-long code is cut to 20000 characters. It asks for confirmation only when this PC holds valid progress for the same student that is newer (`updatedAt`) than the backup or has more levels passed; the confirm callback receives `{ name, localPassed, backupPassed, localNewer }`. The import replaces local progress (no merge).
- **Checkpoint prompts:** after passing levels 7 and 13, a modal asks the student to save a backup now (FR-27).
- **Schema version:** `cherrypy.progress.v1`; `migrate()` already converts the early level shape (`stars: <number>`, `bonusPassed`) to the three-star object and is the place for future versions.
- **Language:** the chosen language is stored in the student's progress (`lang`), not in a key shared by everyone on the PC. Before login, the screen uses the last student's language, else `config.defaultLang`.

---

## 10. Report export

### 10.1 Report HTML
- Built in the browser from `template.html` with values inserted (all text HTML-escaped).
- Fully self-contained: inline CSS, embedded logo images as data URLs (if permitted), no scripts needed to view.
- Sections: header (name, school, class, date), summary (levels passed / 16, total stars / 48, time spent), badges, level table (level, concept, stars, status, facilitator unlock flag), code appendix (each level's code in a `<pre>` block).
- `print.css`: A4 portrait, 15 mm margins, page break before the code appendix, no dark backgrounds.
- File name: `CherryPy_<Name>_<Class>.html`, with characters outside `A–Z a–z 0–9 _ -` removed and spaces turned to `_`.

### 10.2 Code export (.py)
Built by `src/report/pyexport.js` (`buildPy`), file name `CherryPy_<Name>_<Class>.py`:
- A comment header (student, date, how to run it), then **robo.py itself** (standard-library Python only), so `move()`, `pick()`, `next_customer()` and the rest behave as in the game. This replaces the planned one-line stubs (`def pick(): print(...)`), which could not reproduce results such as `is_ripe()` or `tank_level()`.
- Per level a header `# ===== Level 8: Only the ripe one (if) =====`, a call that resets Robo's world to that level's **first test** and gives it the level's game functions, then the student's code. Levels never opened are a one-line comment.
- Before the download the report screen runs each level's saved code with the real runner; code that still raises a Python error in any test (or times out) is written **as comments**, so the file as a whole always runs in any Python 3 (FR-32, AC-07). If Python never got ready, every level is written as comments.

The report HTML (§10.1) is `src/report/report.js` + `template.html` + `print.css`: one inline `<style>`, no scripts, no URLs (a `default-src 'none'` CSP meta blocks anything else), all text escaped; the same `print.css` styles the on-screen preview.

### 10.3 Collection (assumption A-04)
Downloads go to the PC's Downloads folder. At the end, each lab's facilitator copies `CherryPy_*.html` and `CherryPy_*.py` onto a thumb drive. A "Show my files" tip on the report screen tells students where the files went.

---

## 11. UI design

| Screen | Route | Key elements |
|---|---|---|
| Welcome | `#/` | Logo, Pak Abu and Robo art, Python loading bar, EN/BM toggle, **Start** |
| Login | `#/login` | Name, school, class fields; **Start**; "Continue as …" card; **Load backup file** |
| World map | `#/map` | Path of 16 level nodes in 3 groups; stars and padlocks; top bar with name, total stars, EN/BM, **Save backup**, **Report card** |
| Level | `#/level/:id` | Top strip: title, story, task (collapsible). Left 45%: editor with **Run**, **Reset**, **Hint**. Right 55%: canvas game view with speed toggle, output console under it |
| Result (modal) | — | Pass: stars, badge, **Next level**, **Try bonus**. Not yet: reason, scenario label, **Try again**, **Show Python's message** |
| Checkpoint save (modal) | — | Explanation and **Save backup now** |
| Report card | `#/report` | Preview; **Download report**, **Download code**, **Print** |
| Presenter mode | any, overlay | 150% scale; solution panel; current level selector |

Layout uses CSS Grid; minimum supported viewport 1366 × 768. Colours meet 4.5:1 contrast; fruit states use icon + colour (ripe ✓ yellow, raw ⏳ green, rotten ✕ brown).

---

## 12. Offline bundle and deployment

**Hosted:** `npm run build` → `dist/` → deployed to GitHub Pages by a GitHub Actions workflow on push to `main`. Vite `base` is set to the repo name.

**Offline:** `npm run bundle:offline` produces `release/RoboPakAbu-offline/` and a zip:

```
RoboPakAbu-offline/
├── start.bat            # starts the server and opens the browser
├── server/
│   └── miniserve.exe    # portable static server (or equivalent)
├── app/                 # copy of dist/ (includes pyodide/)
└── README.txt           # 5-line instructions for the committee
```

`start.bat` (to be verified in Stage 3):
```bat
@echo off
cd /d "%~dp0"
start "" /min server\miniserve.exe app --index index.html --port 8080
timeout /t 2 >nul
start "" http://localhost:8080
```

If port 8080 is blocked, the script tries 8081 and 8082.

---

## 13. Folder structure

```
cherrypy-python-game/
├── CLAUDE.md
├── README.md
├── package.json
├── vite.config.js
├── index.html
├── public/
│   ├── config.json            # PIN, default language, timeouts
│   ├── pyodide/               # copied from node_modules at build
│   └── assets/                # sprites, logos, fonts
├── levels/
│   ├── index.json
│   ├── 01-signboard.json
│   └── ... 16-hari-pasar.json
├── src/
│   ├── main.js
│   ├── router.js
│   ├── styles/
│   ├── i18n/  (i18n.js, en.json, ms.json)
│   ├── screens/ (welcome, login, map, level, report).js
│   ├── editor/editor.js
│   ├── levels/loader.js       # bundles levels/*.json with import.meta.glob
│   ├── runner/ (runner.js, worker.js, core.js, robo.py, harness.py)
│   ├── checker/ (checker.js, rules.js)
│   ├── errors/ (translate.js, patterns.js)
│   ├── game/ (renderer.js, gerai.js, dusun.js)
│   ├── store/ (store.js, badges.js)
│   ├── report/ (report.js, template.html, print.css)
│   ├── audio/ (audio.js, sounds.js, music.js)
│   └── presenter/ (presenter.js, unlock.js)
├── tests/
│   ├── unit/        # checker, translator, store
│   ├── levels/      # every level: solution passes, wrong samples fail
│   └── e2e/         # Playwright smoke test
├── scripts/
│   └── bundle-offline.js
├── offline/
│   ├── start.bat
│   ├── README.txt
│   └── server/      # portable server binary
└── docs/
    ├── SRS.md
    ├── SDD.md
    ├── LEVELS.md
    └── UI.md
```

---

## 14. Testing approach

| Layer | Tool | What | When |
|---|---|---|---|
| Unit | Vitest | Every check rule; star calculation; every error pattern in EN and BM; store save/load/migrate; backup validation; file-name sanitising | Every commit |
| Level tests | Vitest + Pyodide in Node | For each level and scenario: `solution` passes all checks; each `wrongSample` fails with its `expectFail` reason; `.py` export of the solutions runs in Python 3 | Every commit |
| Runner | Vitest + Pyodide | `while True: pass` → Timeout; `while True: move()` → ActionLimit; `input()` → friendly error; `import js` blocked | Every commit |
| Smoke | Playwright (Chromium) | Login → pass level 1 → reload → progress kept → export report | Before each milestone |
| Pilot | 3–5 non-programmers | AC-10: level 1 in ≤ 5 min; levels 1–7 in ≤ 60 min; note confusing text | Before 5 Jan |
| Rehearsal | Windows PC, standard account, fresh browser profile, no internet | Offline bundle start; full playthrough; backup restore on a second PC | 8 Jan |
| Lab test | Real lab PCs | AC-08, AC-11; logout/restart behaviour (OI-01); port and `.bat` (OI-02) | 11 Jan |

Content checks: each level is read by a second team member for clarity and translation (CR-04).

---

## 15. Traceability: requirements to components

| Requirements | Component(s) |
|---|---|
| FR-01–04 | Login screen, Progress store, Runner client (preload) |
| FR-05–08 | World map screen, Progress store, Facilitator unlock |
| FR-09–17 | Level screen, Editor, Runner client and worker, Game API, Renderer |
| FR-18–23 | Checker, Error translator, Level screen (hints, result modal) |
| FR-24–25 | Checker (stars), Badges |
| FR-26–28 | Progress store |
| FR-29–33 | Report generator |
| FR-34–36 | i18n, level files |
| FR-37–38 | Presenter mode, Config |
| FR-39–40 | Offline bundle script, GitHub Actions |
| NFR-01–04 | Pyodide preload, warm standby worker, Renderer |
| NFR-05–07 | Store autosave, Level loader isolation, Runner timeout |
| NFR-08–14 | Screens, i18n text, CSS |
| NFR-17–19 | Worker sandbox, CSP |
| NFR-20–21 | Level file format, level tests |

---

## 16. Design risks to verify early

| Risk | Check | By |
|---|---|---|
| Pyodide fails under the CSP or the portable server's MIME types | Load Pyodide from the offline bundle on Windows | 22 Dec |
| Warm standby worker doubles memory use (~2 × 60–100 MB) | Measure in Chrome task manager on an 8 GB PC | 22 Dec |
| Pyodide in Node behaves differently from the browser for tests | Run the same level test in both | 22 Dec |
| Lab PCs block `.bat` or local ports | Ask the lab admin (OI-02); fallback: hosted URL | 22 Dec |

---

## 17. Design backlog (future improvement)

Raised by Akmal on 15 Dec 2026 after the first mockup review ([Figma mockup](https://www.figma.com/design/UQDZydEe8ZweTiVC6rfM7M)). The mockup screens are approved; the game art in them is placeholder and must be improved.

| ID | Item | Notes |
|---|---|---|
| DB-01 | Fruit tree models | Replace the circle-and-trunk placeholders with proper durian, rambutan and mango trees; ripe, raw and rotten must be obvious at a glance (shape and colour, NFR-13) |
| DB-02 | Food models | Real nasi lemak, teh tarik and kuih for the gerai world, plus plates, counter and menu board |
| DB-03 | Other models | Robo with poses for move, pick, water, celebrate and confused; Pak Abu; customers; the stall; basket; watering can |
| DB-04 | One art style | Consistent illustration style across both worlds; keep sprites small for the offline bundle (NFR-16) |

These are planned after the MVP is stable. Until then the renderer uses the placeholder shapes, so art can be swapped later by replacing files in `public/assets/` without code changes.

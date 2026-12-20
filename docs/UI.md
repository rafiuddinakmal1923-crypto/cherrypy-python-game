# UI.md: Robo Pak Abu interface

Approved mockup (15 Dec 2026): **[Figma: Robo Pak Abu - UI mockup](https://www.figma.com/design/UQDZydEe8ZweTiVC6rfM7M)**, page "Mockups". Frames: `1 · Welcome and login`, `2 · World map`, `3 · Level screen (friendly error)`, `4 · Level passed`, `5 · Report card`, plus the `Components` board and the `Note · Design backlog`. This document turns those frames into build rules and fills in the states the mockup doesn't show.

The game art in the mockup (trees, fruit, Robo, Pak Abu, stall) is **placeholder** and will be redrawn later (SDD §17, DB-01 to DB-04). Build the art behind swappable sprite functions or files in `public/assets/art/`.

## 1. Frame and layout

- Target viewport **1366 × 768** (lab monitors). Every screen fits without page scrolling; panels may scroll inside. Check at 1280 × 720 and 1920 × 1080 too.
- Layout with CSS Grid and flex. Page padding 24 px; gaps 16 px between panels; 8 px rhythm inside.
- Presenter mode scales the root to 150% (`zoom` or a CSS variable on font sizes); the level screen must still be usable at 1920 × 1080 on the projector.

## 2. Design tokens

Colour variables in the Figma file (collection "Robo Pak Abu"). Put them in `src/styles/tokens.css` as CSS custom properties with the same names (`--color-pandan`, ...).

| Token | Hex | Use |
|---|---|---|
| `color/pandan` | `#1F7A4D` | Top bar, primary buttons, passed level nodes, links |
| `color/pandan-dark` | `#145A38` | Language toggle track, headings on light, pill text |
| `color/turmeric` | `#F2B33D` | Accent buttons (Run, Continue), current level, error-line marker, stars |
| `color/turmeric-soft` | `#FDF1D6` | Concept chips, badges, avatar fill |
| `color/turmeric-ink` | `#7A5410` | Text on turmeric-soft |
| `color/ground` | `#F4F7F1` | Page background |
| `color/surface` | `#FFFFFF` | Cards, panels, dialog |
| `color/mint` | `#E7F1E9` | Progress pills, stat tiles, speed toggle (on) |
| `color/line` | `#DCE5DD` | Card borders, dividers |
| `color/field-line` | `#86978B` | Input borders, dashed bonus row (M11: was `#C9D6CC`, 1.5:1; now 3.1:1 on white, WCAG 1.4.11) |
| `color/ink` | `#1D2B22` | Body text |
| `color/ink-soft` | `#3A4A40` | Secondary body text |
| `color/muted` | `#55645A` | Captions, labels (4.5:1 on ground) |
| `color/locked` / `locked-ink` | `#E4E9E5` / `#6A786F` | Locked level nodes |
| `color/code-bg` / `code-bar` | `#1B231E` / `#232D27` | Editor background / toolbar and footer |
| `color/code-text` / `code-dim` | `#E6EDE8` / `#85958C` | Code / line numbers, comments, "Robo knows" (M11: code-dim was `#6F8076`, 3.4:1 on code-bar; now 4.5:1) |
| `color/code-keyword` / `code-fn` / `code-num` | `#FFB86B` / `#7FD1AE` / `#C3A6FF` | Syntax colours |
| `color/alert-bg` / `alert-ink` / `alert-text` | `#FFF3EA` / `#9A3412` / `#3A2A20` | Friendly error card |
| `color/robo` | `#2F6FB2` | Robo |
| `color/star` | `#B07A0C` | Star characters on white |
| `color/scrim` | `#4E5C53` | Behind dialogs |

Type (Figma text styles). Self-host the fonts as `.woff2` in `public/assets/fonts/` (the CSP blocks Google Fonts):

| Style | Font | Size / line height |
|---|---|---|
| Display/64 | Baloo 2 ExtraBold | 64 / 100% |
| Heading/40, /28 | Baloo 2 ExtraBold | 40 / 105%, 28 / 110% |
| Heading/24, /22 | Baloo 2 Bold | 24 / 120%, 22 / 115% |
| Body/22, /18, /16, /14 | Nunito Regular | 140% |
| Body/16 Bold, Label/15 Bold | Nunito Bold | 140%, 130% |
| Label/13 ExtraBold, Button/16 | Nunito ExtraBold | 130%, 120% |
| Code/18, Code/14 | JetBrains Mono Regular | 170%, 140% |

**Turn code ligatures off** (`font-variant-ligatures: none` in the editor and every code block) so `==`, `>=` and `!=` show exactly as typed. This matches the workshop slides, which use a no-ligature font for the same reason.

Radii: 12 px buttons and inputs, 16 px cards, 20 px form card, 24 px dialog, 999 px pills. Minimum touch target 44 px.

## 3. Components (Figma `Components` board)

| Component | Variants / props | Notes |
|---|---|---|
| Button | Style = Primary, Secondary, Accent · Label | Real `<button>` or `<a>`; verb-first labels |
| Level node | State = Passed, Current, Locked · Number, Stars, Label | 60 px disc; Current has a 4 px ink ring; Locked shows a padlock and is a non-interactive element with `aria-label` |
| Top bar | Context, Stars | 56 px, pandan; brand, context, star total, Sound and Music switches, EN/BM toggle, Map link on the level screen |
| Sound / Music switches | On or off, each | Two icon buttons (speaker, music note) in a pandan-dark pill left of EN/BM; `aria-pressed`, name and tooltip "Sound effects: off/on", "Music: off/on" (BM "Kesan bunyi", "Muzik"). **Both off on every new session**; the choice is kept in `sessionStorage` only. The slash on the icon shows "off". Same pill style and focus ring as the EN/BM toggle; slightly smaller at 760 px and below. See §7a. |
| Text field | Label, Placeholder | Visible label above, 2 px border, max 40 characters |
| Report row | Level, Concept, Stars, Status | Used in the report card table |

## 4. Screens

### 4.1 Welcome and login (`#/`, `#/login`): Figma frame 1
- Left hero (pandan): brand line, EN/BM toggle, title, tagline, illustration, **Python loading bar** with percentage and "You can type your details while this loads".
- Right: "Continue as <name>" card when saved progress exists for the last student on this PC; divider "or start fresh"; form card with Name, School, Class and **Start coding**; link **Load a backup file**.
- Start coding is enabled when all three fields are filled; if Python is still loading, the student goes to the map and the level screen waits for "ready".
- **Load failure state:** if Python fails to load, replace the bar with "Python couldn't start. Ask a facilitator." and a **Try again** button (reloads the worker).

### 4.2 World map (`#/map`): Figma frame 2
- Top bar context: "<name> · <school> · <class>", stars "<n> / 48 stars".
- Welcome banner: Pak Abu avatar, "Welcome back, <first name>!", next level line, **Continue level <n>** (accent).
- Three world cards: Gerai Pak Abu (1–7), Dusun (8–13), Hari Pasar (14–16), each with topics and a progress pill; level nodes wrap. A locked world shows the note "Unlocks after <checkpoint>".
- Footer: levels done and badges summary, **Save backup**, **Report card**.
- Clicking a locked node opens the **facilitator PIN dialog** (4 digits, "Facilitator only"); a correct PIN unlocks levels up to and including that node and marks them `unlockedBy: facilitator`.
- Build note (M7): a locked node is a real `<button>` (so the PIN dialog is reachable by keyboard) with an `aria-label` such as "Level 14, while loop, locked"; this refines §3's "non-interactive" Locked node. A fourth node state, **Open** (unlocked by the facilitator, not passed, not the current level), is a white disc with a 2 px pandan ring and a pandan number. The node label is the level's concept name (`concept.*`), and a world's topics line lists those names once each.

### 4.3 Level screen (`#/level/:id`): Figma frame 3
- Top bar context "<World> · Level <n> of 16".
- Story strip: Pak Abu avatar, title, concept chip, story, task (inline code styled), **Hint · <n> left** (secondary). The strip collapses to one line with a chevron when the student wants more room.
- Left 45%: editor panel. Toolbar: file name `main.py`, **Reset** (asks to confirm), **Run** (accent; shows "Running…" and is disabled while running). Footer: "Robo knows: <level api>".
- Right 55%: game view card (title, basket or counter readout, speed toggle 1× / 2×, canvas, tree-state labels) and the Output card (printed output, the friendly message area, test chips).
- **Friendly error card** (Figma): confused-Robo icon, title "Robo got confused at line <n>", message from the error translator, link **Show Python's message** that expands the raw text. The editor highlights line n (turmeric 16% fill and a 3 px turmeric left edge) with a dotted marker.
- **Not yet** (checks failed, no error): same card style but title "Not quite yet", message from the level's reason text, and the scenario label ("Test 2 · Unripe tree").
- **Test chips:** one per scenario: "not run", "✓ passed", "✕ <label>". Shape and text, not colour alone.
- **Hints panel:** opens under the story strip. Hint 1 always; hints 2 and 3 unlock one at a time: hint 2 after one failed run or 60 seconds on the level, hint 3 after two failed runs or 120 seconds. Render inline code and fenced code blocks from the hint text (a tiny Markdown subset: `` `code` `` and ```` ``` ```` blocks only).

### 4.4 Level passed (modal): Figma frame 4
- Never opens by itself. After a passing run the student first sees Robo's replay and the Output card ("Level passed", what was printed, green test chips). Once the replay has finished, and at least 1.5 s after Run (at most 6 s if the replay never reports back), a primary **Continue** button appears in the Output card; it opens this dialog. After the dialog has been opened, the same card button reads **Next level** (**See your report card** after level 16). Closing the dialog returns focus to it.
- Scrim; dialog 620 px: celebrating Robo, "Level <n> passed!", one-line summary, three stars, a row per star (Passed, Short code with the line target, Bonus with its task; dashed border while not earned), badge line, **Try the bonus** and **Next level**, "Progress saved on this PC".
- New badge earned: replace the badge line with the badge chip and "New badge: <name>".
- After levels 7 and 13 (checkpoints), **Next level** first opens the **Checkpoint save** dialog: "Save a backup so your progress is safe" with **Save backup now** (downloads the file) and **Later**.

### 4.5 Report card (`#/report`): Figma frame 5
- Left: A4-style preview (header, student, three stat tiles, badges, level table with Report rows, "unlocked by facilitator" status where it applies, code appendix note).
- Right: "Take your work home", **Download report** (primary), **Download code (.py)**, **Print or save as PDF**, and the tip "Your files go to the Downloads folder on this PC. Your facilitator will copy them for you at the end."
- Available from the map at any time, showing progress so far.
- The preview scrolls inside its panel and ends at the appendix note; the code appendix itself is in the downloaded file and in print (it starts on a new A4 page).

### 4.6 Presenter mode (overlay on any screen)
- Opened with `Ctrl+Shift+P` and the facilitator PIN. Root scale 150%. A slim pandan-dark panel on the right with: level selector, **Show solution** (reads `solution`, then `bonusSolution`), **Unlock up to level…**, **Exit presenter mode**.
- Built (M9): the app and the panel are laid out in a virtual canvas and scaled together with a CSS transform: 150% where the screen allows, otherwise the largest scale that keeps the app area at least 1100 × 760 CSS px (about 141% at 1920 × 1080; 100% on a 1366 × 768 laptop). The panel is 260 CSS px wide on the right. **Show solution** and **Show bonus solution** are two toggles that fill one code box; changing level hides it. The level selector opens any level for the presenter without unlocking it; **Unlock up to level…** is the real facilitator unlock and is saved. State lives only in memory of this tab: a reload, or **Exit**, ends presenter mode (a locked level you are on then returns to the map). Pressing the shortcut while on moves focus into the panel and back.

### 4.7 Banners and small states
- Save failed: thin alert banner under the top bar "Saving to this PC failed: please save a backup file." with **Save backup**.
- Backup loaded: toast "Progress restored from your backup file."
- Language switch: instant, keeps code and scroll position; choice remembered.

## 5. Game view

- Canvas inside the game card; logical size 660 × 203 scaled to the card width; crisp on high-DPI.
- **Dusun:** a row of trees on grass, Robo starting at the gate (left of tree 1) when `start` is −1. Fruit states use **shape and colour**: ripe = yellow fruit with ✓ label, raw = green fruit with ◔ label, rotten = brown fruit with ✕ label; picked or thrown trees show no fruit. Labels under each tree.
- **Gerai:** stall with a signboard that shows the student's printed lines (level 1), a menu board showing their variables (levels 2–6), a queue of customers holding money (levels 6–7), coins for change.
- **Replay:** each action from the log animates in order: 300 ms per action at 1×, 150 ms at 2×. Bad actions (`pick` with `ok:false`, a bad sale) play a short shake and stop the replay there.
- Long runs (more than 40 actions) replay at 4× automatically so students aren't kept waiting.

## 6. Interface copy (EN / BM)

These are the i18n keys to create first; level text comes from the level files.

| Key | English | BM |
|---|---|---|
| `login.title` | Who's coding today? | Siapa yang mengekod hari ini? |
| `login.name` / `.school` / `.class` | Your name / School / Class | Nama anda / Sekolah / Kelas |
| `login.start` | Start coding | Mula mengekod |
| `login.continue` | Continue as {name} | Teruskan sebagai {name} |
| `login.or` | or start fresh | atau mula baharu |
| `login.loadBackup` | Load a backup file | Muat fail sandaran |
| `loading.python` | Getting Python ready… | Python sedang disediakan… |
| `loading.typeWhile` | You can type your details while this loads. | Anda boleh isi maklumat sementara ini dimuatkan. |
| `loading.failed` | Python couldn't start. Ask a facilitator. | Python tidak dapat dimulakan. Minta bantuan fasilitator. |
| `map.welcome` | Welcome back, {name}! | Selamat kembali, {name}! |
| `map.continue` | Continue level {n} | Teruskan level {n} |
| `map.saveBackup` | Save backup | Simpan sandaran |
| `map.reportCard` | Report card | Kad laporan |
| `map.unlocksAfter` | Unlocks after level {n}. | Dibuka selepas level {n}. |
| `level.run` / `.running` | Run / Running… | Jalankan / Sedang berjalan… |
| `level.reset` / `.resetConfirm` | Reset / Put back the starter code? | Set semula / Kembalikan kod permulaan? |
| `level.hint` | Hint · {n} left | Petunjuk · tinggal {n} |
| `level.output` | Output | Output |
| `level.robotKnows` | Robo knows: | Robo tahu: |
| `level.confused` | Robo got confused at line {n} | Robo keliru di baris {n} |
| `level.notYet` | Not quite yet | Belum lagi |
| `level.showPython` | Show Python's message | Tunjuk mesej Python |
| `test.notRun` / `.passed` | not run / passed | belum dijalankan / lulus |
| `pass.title` | Level {n} passed! | Level {n} lulus! |
| `pass.star.passed` / `.short` / `.bonus` | Passed / Short code / Bonus | Lulus / Kod ringkas / Bonus |
| `pass.tryBonus` / `.next` | Try the bonus / Next level | Cuba bonus / Level seterusnya |
| `pass.saved` | Progress saved on this PC | Kemajuan disimpan di PC ini |
| `checkpoint.title` | Save a backup so your progress is safe | Simpan sandaran supaya kemajuan anda selamat |
| `checkpoint.save` / `.later` | Save backup now / Later | Simpan sandaran sekarang / Nanti |
| `pin.title` | Facilitator only | Untuk fasilitator sahaja |
| `report.title` | Report card | Kad laporan |
| `report.download` / `.code` / `.print` | Download report / Download code (.py) / Print or save as PDF | Muat turun laporan / Muat turun kod (.py) / Cetak atau simpan PDF |
| `report.tip` | Your files go to the Downloads folder on this PC. Your facilitator will copy them for you at the end. | Fail anda masuk ke folder Downloads di PC ini. Fasilitator akan salin untuk anda di akhir sesi. |
| `banner.saveFailed` | Saving to this PC failed: please save a backup file. | Gagal simpan di PC ini: sila simpan fail sandaran. |

BM wording should be read once by a native speaker on the team before freeze (CR-04).

## 6a. Sound and music (top bar switches)

- Two independent switches, **Sound effects** and **Music**, both off by default on every new session (`sessionStorage` key `cherrypy.audio.v1`, so a fresh launch on a shared lab PC is silent). Nothing starts by itself: turning a switch on is a click. If a tab is reloaded with a switch left on, it shows on, and the music starts at the first click or key press.
- Effects (all soft, short, under 0.8 s, never a buzzer): `run` (blip on Run), `pass` (rising arpeggio), `notYet` (gentle two notes when a run does not pass or hits an error), `star` (sparkle, once per newly earned star), `hint` (chime when a hint opens), `unlock` (flourish when the facilitator unlocks levels).
- Music: one calm, original 16-bar loop, quiet, pauses while the tab is hidden. Presenter mode follows the same switches.
- Strings: `audio.group`, `audio.sfx.on/off`, `audio.music.on/off` in `en.json` and `ms.json`.

## 7. Accessibility

- Text contrast ≥ 4.5:1 (all token pairs above pass; `tests/unit/contrast.test.js` checks every pair the CSS and the game canvas use); state never shown by colour alone.
- Real buttons, links and labelled inputs; visible focus ring (2 px pandan outline, 2 px offset); every control reachable by keyboard; `Esc` closes dialogs and returns focus.
- The editor keeps Tab for indenting (4 spaces); `Esc` then Tab moves focus out of the editor.
- Dialogs trap focus; `aria-live="polite"` on the Output card so results are announced.
- Respect `prefers-reduced-motion`: replay without movement tweens (state changes only).

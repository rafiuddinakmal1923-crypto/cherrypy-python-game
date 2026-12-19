# Facilitator guide: Robo Pak Abu workshop

For the people who run the 4-hour CherryPy session (UTP, 15–17 Jan 2027). About 80 Form 4–5 students, most with no coding experience. Setup is in [INSTALL.md](INSTALL.md). Keep this guide open on one screen.

## Before the session

1. In the **master** folder, change the PIN once in `app/config.json` (`"facilitatorPin"`), then copy that folder to every PC and **Extract All** (never run from inside the zip). Students can read that file: use a new PIN for each session and don't write it on the board.
2. Start `start.bat` on **one PC first**: wait for "Python is ready", log in, run level 1, close the browser, start again. You should land on the same address and see the same student.
3. Starting `start.bat` again is safe: if the game runs it just reopens it. **If you copied a NEW bundle onto a PC, close the old small "Robo Pak Abu server" window first** (or restart the PC). Otherwise start.bat tells you an old copy is still running. Never close that window during the session.
4. Check that Downloads is writable and the projector PC works at 1920×1080.
5. Sound is off by default (the speaker and music-note buttons in the top bar). With 80 PCs in one room keep it off or use headphones; the projector PC can turn music on.

## Roles

- **Lead**: talks, demos on the projector, keeps time.
- **Floor helpers** (1 per ~15 students; one helper per row at collection time): use the hint-first rule below.
- **Projector operator**: a PC logged in as a student called **Facilitator**.

## Run sheet (4 hours)

Level estimates are for a confident student (135 min in total, levels 1–16). Novices need about double, so the plan keeps slack. Aim for **everyone through level 7 by the second break**. Levels 14–16 are for fast students.

| Time | What | Levels (est.) |
|---|---|---|
| 0:00–0:20 | Welcome, log in (name, school, class), screen tour: story, task, editor, Run, hints, stars | |
| 0:20–1:10 | Gerai: print, variables, types | 1–3 (16 min) |
| **1:10** | **Check 1:** who has not passed level 3? Pair them with a helper during the break | |
| 1:10–1:20 | Break | |
| 1:20–2:00 | Arithmetic, comparison, checkpoint. **Save backup** at level 7 | 4–7 (29 min) |
| 2:00–2:10 | Break | |
| 2:10–2:55 | Dusun: `if` and `else` (the biggest step: demo level 8 first) | 8–10 (20 min) |
| **2:55** | **Check 2:** who has not passed level 10? Helpers sit with them; use unlock only after the steps below | |
| 2:55–3:30 | `for` loops, checkpoint. **Save backup** at level 13 | 11–13 (25 min) |
| 3:30–3:40 | `while` loops for those who are ready (14–15 est. 20 min); the rest finish level 13 | 14–15 |
| 3:40–4:00 | Collection and wrap-up (see "End of the session"). Fast students: Hari Pasar (16, est. 25 min) only if finished | 16 |

Don't rush level 8. If the room is slow, drop 14–16.

## Presenter mode (projector)

1. Log in on the projector PC as **Facilitator** (never a real student's name).
2. Press `Ctrl+Shift+P` or `Ctrl+Alt+P` on any screen and enter the PIN. **In Edge, `Ctrl+Shift+P` can open an InPrivate window, so use `Ctrl+Alt+P`.** Test the shortcut on one lab PC before the day.
3. The game scales up. Choose a level, then **Show solution** (or **Show bonus solution**). It is a read-only preview.
4. **Unlock up to level…** unlocks levels for the logged-in student only.
5. **Exit presenter mode** when done (the button in the presenter panel; pressing the shortcut again does nothing while it is on). Don't leave a solution on screen.

## Unlocking a stuck student

Use a hint first (3 per level; hints 2 and 3 open after failed runs or time). If still stuck after hint 3, sit with them and explain the idea in words. Only then:

1. On their PC, press the padlock of the next level on the map.
2. Enter the PIN yourself (don't let them see it), press **Unlock**.
3. The map's **Continue** goes to the highest unlocked level they haven't passed; the stuck level stays open on the map for them to try again. The report card shows "unlocked by facilitator".
4. Unlocking up to a level opens every level before it too. The skipped ones stay unpassed (no stars) until the student goes back and solves them.

Don't unlock a whole class: a student who skips a level usually gets stuck again two levels later.

## Common problems and what to say

| What you will see | What to say |
|---|---|
| Missing `)` or quote: Robo "got confused at line N" | "Every opening bracket or quote needs a closing one. Look at the end of that line." |
| `print` or `move` without `()`: for game functions Robo says to add brackets; **bare `print` is the only one that does nothing, with no message** | "A function needs brackets to *do* its job: `print()`." |
| `Print`, `Pick` | "Python is case-sensitive. Everything we use is lowercase." |
| Smart quotes from copy/paste | "Type the quotes yourself; don't paste." |
| A function from a later level | "Each level only gives Robo the words in the 'Robo knows' list." |
| `if`/`else` without `:` or indent (level 8 on) | "End the line with a colon, then indent with Tab." |
| Robo "kept going and never stopped" (levels 14–15: "Your loop never ends!") | "Your loop never stops. What changes inside it so the condition becomes false?" |
| "Not quite" | "Read the task again, then the reason. Does your output match word for word?" |
| Typo in name, empty map | "Go back to the start screen and use the saved-students list. If asked **Is this you?** pick the student that is you." |
| "My progress is gone!" | See "Progress looks lost" below |

Say it the same way every time: **the robot got confused, not the student.** Ask "what did you want Robo to do?" before touching their keyboard.

## During the session

- Everyone presses **Save backup** at levels 7, 13 and 16 (file goes to Downloads).
- `Ctrl+Enter` runs; `Tab` indents; `Esc` then `Tab` leaves the editor.
- Each level remembers the student's last code, even code that didn't work. **Reset** brings back the starter code.
- A student staring at one screen for 5 minutes is stuck and won't call you: walk the room.

## End of the session (from 3:40)

Each student, on their own PC: Map → **Report card** → **Download report**, **Download code (.py)** (takes a second or two), then **Save backup** once more.

Helpers (one per row) collect the three files per student (names start with `CherryPy_`) from Downloads onto the USB stick or shared drive. **The backup keeps the same name every time, so Windows adds `(1)`, `(2)`: take the newest one.** Collect **before** students log out of Windows: the profile, Downloads included, may be wiped.

## If a PC freezes, or progress looks lost

- **Freeze:** wait 10 seconds, then reload (`F5`). Reloading goes to the start screen, where **Continue as <name>** brings the student back; progress is saved after every run.
- **"Can't reach this page":** the server window was closed. Double-click `start.bat`; it reopens the same address.
- **Progress looks lost:** the address must be the same as before (`localhost:8080`, not 8081/8082, not `127.0.0.1`). Use the same name, school and class.
- **Still empty (profile wiped):** start screen → **Load a backup file**, pick the newest `*.cherrypy.json`. **Close other game tabs first**, or the other tab may bring the old progress back.
- **"Save failed" banner, or a record the game cannot read:** the game keeps the unreadable copy. Don't clear browser data. Ask the student to save a backup if they can, and call the committee.
- Last resort: new student, continue from the last level on the map (unlock steps above).

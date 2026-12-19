# Facilitator guide: Robo Pak Abu workshop

For the people who run the 4-hour CherryPy session (UTP, 15–17 Jan 2027). About 80 Form 4–5 students, most with no coding experience. Setup details are in [INSTALL.md](INSTALL.md).

## Before the session

1. Copy the offline bundle to each lab PC and **Extract All** (don't run from inside the zip).
2. **Change the PIN** in `app/config.json` (`"facilitatorPin"`) on every PC. Students can open that file, so use a new PIN for each session and don't write it on the board.
3. Double-click `start.bat` on **one PC first**. Wait for "Python is ready", log in, run level 1, close the browser, then start again. You should land on the same address and see the same student.
4. Then start the others. Starting `start.bat` again is safe: if the game is already running it just opens it. Never close the small **Robo Pak Abu server** window during the session.
5. Check that Downloads is writable and the projector PC works at 1920×1080.

## Roles

- **Lead**: talks, demos on the projector, keeps time.
- **Floor helpers** (1 per ~15 students): walk the room, use the hint-first rule below.
- **Projector operator**: a PC logged in as a student called **Facilitator**, with presenter mode (below).

## Run sheet (4 hours)

The level times are the designer's estimates for a confident student (135 min in total). Novices need about double, so the plan below keeps spare time. Aim for **everyone through level 7 (Gerai) by the break**.

| Time | What | Levels |
|---|---|---|
| 0:00–0:20 | Welcome, log in (name, school, class), the screen tour: story, task, editor, Run, hints, stars | |
| 0:20–1:10 | Gerai: print and variables, then types | 1–3 (16 min est.) |
| 1:10–1:20 | Break | |
| 1:20–2:00 | Arithmetic, comparison, then the checkpoint. **Save backup** at level 7 | 4–7 (29 min est.) |
| 2:00–2:10 | Break | |
| 2:10–2:55 | Dusun: `if` and `else` (the biggest step: demo level 8 on the projector first) | 8–10 (20 min est.) |
| 2:55–3:30 | Loops with `for`, then the checkpoint. **Save backup** at level 13 | 11–13 (25 min est.) |
| 3:30–3:50 | `while` loops; fast students start Hari Pasar (level 16) | 14–16 |
| 3:50–4:00 | Wrap-up: report card, code file, backup (see "End of the session") | |

If the room is slow, drop levels 14–16 and let fast students continue alone. Don't rush level 8.

## Presenter mode (projector)

1. Log in on the projector PC as a student named **Facilitator** (never your own or a real student's name).
2. Press `Ctrl+Shift+P` on any screen and enter the PIN.
3. The game scales up for the projector. Choose a level, then **Show solution** (or **Show bonus solution**).
4. **Unlock up to level…** unlocks levels for the logged-in student only. On the Facilitator student this is harmless.
5. Press **Exit presenter mode** when you are done. Don't leave a solution on the screen: students will copy it.

## Unlocking a stuck student

Levels unlock in order. If a student is stuck on a level and the rest of the class has moved on, use a hint first (3 hints per level). If they are still stuck after the third hint, sit with them for a minute and explain the idea in words. Only then unlock:

1. On their PC, go to the map and press the padlock of the next level.
2. Enter the PIN yourself (don't let them see it) and press **Unlock**.
3. The report card shows "unlocked by facilitator", so it stays honest.

Don't unlock a whole class just to catch up; a student who skips a level usually gets stuck again two levels later.

## The 10 problems students hit, and what to say

| # | What you will see | What to say |
|---|---|---|
| 1 | `print("hello)` or a missing `)`: Robo "got confused at line N" | "Every opening bracket or quote needs a closing one. Look at the end of that line." |
| 2 | Wrote `print` or `move` without `()` and nothing happens | "A function needs brackets to *do* its job: `print()`. The name alone does nothing." |
| 3 | Capital letters: `Print`, `Pick` | "Python is case-sensitive. Everything we use is lowercase." |
| 4 | Used a quote that looks right but isn't (smart quotes from copy/paste) | "Type the quotes yourself; don't paste." |
| 5 | Typed a game function that does not exist in this level (for example `move()` in level 1) | "Each level only gives Robo the words in the 'Robo knows' list. Read that list." |
| 6 | `if` / `else` without the colon `:` or without the indent (level 8 onward) | "End the `if` line with a colon, then indent the next line with Tab (4 spaces)." |
| 7 | The infinite loop: Robo "took too long" (`while` never ends) | "Your loop never stops. What changes inside it so the condition becomes false?" |
| 8 | "I pressed Run and it says not quite" | "Read the task at the top again, then the 'not quite' reason. Does your output match the task word for word?" |
| 9 | Student made a typo in their name and sees an empty map | "Go back to the start screen and type the same name, school and class exactly as before." |
| 10 | "My progress is gone!" | See "If a PC freezes or progress looks lost" below. |

Say it the same way every time: **the robot got confused, not the student.** Ask "what did you want Robo to do?" before you touch their keyboard.

## During the session

- Tell everyone to press **Save backup** at levels 7, 13 and 16. The file goes to Downloads.
- Keyboard: `Ctrl+Enter` runs the code; `Tab` indents; `Esc` then `Tab` leaves the editor.
- Walk the room: a student staring at the same screen for 5 minutes is stuck and will not call you.

## End of the session (last 10 minutes)

Each student, on their own PC:

1. Map → **Report card** → **Download report** (HTML file).
2. **Download code (.py)** (this takes a second or two).
3. **Save backup** one last time.

Then collect the three files per student (names start with `CherryPy_`) from each PC's Downloads folder, using a USB stick or the shared drive the committee provides. Do this **before** students log out of Windows: lab PCs may wipe the profile at logout, Downloads included.

## If a PC freezes, or progress looks lost

- **Freeze:** wait 10 seconds, then reload the page (`F5`). Progress is saved after every run and the game is back at the map.
- **Page shows "can't reach this page":** the server window was closed. Double-click `start.bat` again. It reopens the same address, so the saved progress is still there.
- **Progress looks lost:** check the address bar. The game must be at the **same address** (`localhost:8080`, not 8081 or 8082, and not `127.0.0.1`) as before, because progress is saved per address. Log in with exactly the same name, school and class.
- **Still empty (profile wiped at logout):** start screen → **Load a backup file** and pick the student's latest `*.cherrypy.json` from Downloads.
- Last resort: start screen with a new student and continue from the last level on the map (use the unlock steps above).

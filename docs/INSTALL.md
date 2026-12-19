# Robo Pak Abu: install note for the committee

One page for the people who set up the lab PCs for the CherryPy workshop (UTP, 15–17 Jan 2027).

## What you get

`RoboPakAbu-offline.zip` (about 14 MB). Inside:

| Item | What it is |
|---|---|
| `start.bat` | Double-click to start the game |
| `README.txt` | The same steps, short, for the students' desk |
| `app/` | The game itself (HTML, JavaScript, Python in the browser) |
| `server/serve.ps1` | A tiny local web server that comes with Windows PowerShell |

No installation, no admin rights and no internet are needed. Nothing leaves the PC: the server only listens on `127.0.0.1`.

## Set up each PC (about 1 minute)

1. Copy `RoboPakAbu-offline.zip` to the PC and unzip it, for example to the Desktop. Use **Extract All** first: don't run it from inside the zip.
2. Double-click `start.bat`. A small minimised window called **Robo Pak Abu server** opens, then the game opens in the browser (Chrome or Edge) at `http://localhost:8080`. If 8080 is taken it uses 8081 or 8082. Running `start.bat` again while the game is already running just reopens it at the same address (progress is saved per address, so a different port would look like lost progress). If the server does not answer within about 30 seconds, the window says what to try. If an older copy of the game is still running (its server window is still open), start.bat says so and asks you to close that window first.
3. Wait for **Python is ready** on the start screen (10–30 s the first time).
4. Leave the **Robo Pak Abu server** window open until the session ends. Closing it stops the game.

If Windows asks about the firewall, choose **Cancel** or **Don't allow**: the game only talks to the same PC.

## Before the session

- **Facilitator PIN:** set in `app/config.json` (`"facilitatorPin"`). The default is the same in every copy, and any student who opens that file (or the game's address plus `/config.json`) can read it, so **change the PIN once in the master folder before copying it**, for each session, and don't announce it. It only protects unlocking and solutions from casual use, not from a determined student.
- **Presenter mode** (projector PC): press `Ctrl+Shift+P` or `Ctrl+Alt+P` on any screen and enter the PIN. Edge can reserve `Ctrl+Shift+P` for InPrivate, so use `Ctrl+Alt+P` there. It scales the game up, shows the solution of each level and can unlock levels for the logged-in student. Log in as a separate student called "Facilitator" on that PC.
- **Unlocking for a stuck student:** on the map, press a locked level's padlock and enter the PIN.

## During and after the session

The facilitator's full guide (run sheet, presenter mode, common student problems, collecting files) is in [FACILITATOR.md](FACILITATOR.md).

- Progress is saved in the browser on that PC. Lab PCs may wipe it at logout, so students press **Save backup** at each checkpoint (levels 7, 13, 16). The file `*.cherrypy.json` goes to the Downloads folder.
- To continue on another PC: start screen → **Load a backup file**.
- At the end each student opens **Report card** on the map and presses **Download report** and **Download code (.py)**. Collect the files from each PC's Downloads folder (names start with `CherryPy_`).

## If something goes wrong

| Problem | Fix |
|---|---|
| start.bat says an OLD copy is still running | Close the small "Robo Pak Abu server" window (or restart the PC), then run start.bat again. Do this whenever you copy a new bundle over an old one |
| "ports 8080, 8081 and 8082 are all busy" | Close other programs (local servers) or restart the PC, then start again |
| The browser shows "can't reach this page" | The server window was closed or hasn't started yet: double-click `start.bat` again |
| Python never gets ready | Reload the page (F5). Use Chrome or Edge, not an old browser |
| start.bat says PowerShell is blocked | Put `miniserve.exe` (Windows x86_64 build from github.com/svenstaro/miniserve/releases) in `server\` and run `start.bat` again. Some antivirus programs remove it (McAfee did on the build PC), so test it first |
| A student's progress is gone after logout | Load their latest backup file from Downloads |

Hosted copy (needs internet, same game): the GitHub Pages address of the repository, once it is deployed.

## Test on ONE lab PC first (about 20 minutes, 11 Jan)

1. Copy the zip with the same method you will use for all PCs (USB or network). If it came from a download, right-click the zip → Properties → tick **Unblock** → OK, **before** extracting (otherwise SmartScreen may warn).
2. Extract All to the Desktop, as a standard (non-admin) account.
3. Double-click `start.bat`. Note the time until the browser opens and "Python is ready".
4. Log in, run level 1 and 8. The game must work with the network unplugged.
5. Press `Ctrl+Alt+P` (and `Ctrl+Shift+P`) in **Edge** and in Chrome: the PIN box must open. Note which works.
6. Check the projector at 1920×1080 in presenter mode.
7. **Save backup**, then Report card → **Download report** and **Download code (.py)**. Check that all three files appear in Downloads.
8. Close the browser and the server window, run `start.bat` again, and log in with the same name: progress must still be there.
9. Log out of Windows and back in: is the browser data wiped? (This decides how much the backup files matter.)
10. Check a screen at 1366×768, and ask a helper to run through the facilitator guide once.

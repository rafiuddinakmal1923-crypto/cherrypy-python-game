@echo off
rem Robo Pak Abu offline launcher: starts a local web server, then opens the game.
rem Nothing leaves this PC: the server only listens on 127.0.0.1.
rem If the game is already running (8080, 8081 or 8082) it just opens it again, so every
rem student keeps the same address and their saved progress.
cd /d "%~dp0"

rem Step 1: is Robo Pak Abu already running? Then open it and stop.
set FOUND=
for %%P in (8080 8081 8082) do call :probe_found %%P
if defined FOUND (
  echo Robo Pak Abu is already running at http://localhost:%FOUND%
  if not defined NOBROWSER start "" http://localhost:%FOUND%
  exit /b 0
)

rem Step 2: pick the first free port: 8080, 8081 or 8082.
set PORT=
for %%P in (8080 8081 8082) do call :tryport %%P
if not defined PORT (
  echo.
  echo Robo Pak Abu could not start: ports 8080, 8081 and 8082 are all busy.
  echo Close other programs that use them, or restart the PC, then try again.
  echo.
  pause
  exit /b 1
)

rem Step 3: use miniserve.exe if a facilitator put it in server\, otherwise the built-in PowerShell server.
if exist "server\miniserve.exe" (
  start "Robo Pak Abu server" /min "server\miniserve.exe" app --index index.html --port %PORT% --interfaces 127.0.0.1
) else (
  start "Robo Pak Abu server" /min powershell -NoProfile -ExecutionPolicy Bypass -File "server\serve.ps1" -Port %PORT% -Root "%~dp0app"
)

rem Step 4: wait until the server answers (up to about 15 seconds) before opening the browser.
set TRIES=0
:wait
call :probe %PORT%
if not errorlevel 1 goto up
set /a TRIES+=1
if %TRIES% geq 15 goto failed
ping -n 2 127.0.0.1 >nul
goto wait

:up
rem Set NOBROWSER=1 to skip this step (used for testing).
if not defined NOBROWSER start "" http://localhost:%PORT%
echo Robo Pak Abu is running at http://localhost:%PORT%
echo Keep the "Robo Pak Abu server" window open until the session ends.
exit /b 0

:failed
echo.
echo Robo Pak Abu started, but the game did not answer after 15 seconds.
echo What to try:
echo   1. Close the "Robo Pak Abu server" window, then double-click start.bat again.
echo   2. Make sure you copied the WHOLE folder (the "app" and "server" folders too)
echo      and that you extracted the .zip first.
echo   3. Check that Windows PowerShell is allowed on this PC (the server needs it).
echo   4. If it still does not work, call the workshop committee.
echo.
pause
exit /b 1

:probe
rem Exit code 0 when Robo Pak Abu answers on 127.0.0.1:%1 (checks the page title), otherwise 1.
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 -Uri 'http://127.0.0.1:%1/'; if ($r.Content -match 'Robo Pak Abu') { exit 0 } else { exit 1 } } catch { exit 1 }"
exit /b %errorlevel%

:probe_found
if defined FOUND exit /b 0
call :probe %1
if not errorlevel 1 set FOUND=%1
exit /b 0

:tryport
if defined PORT exit /b 0
powershell -NoProfile -Command "try { $l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, %1); $l.Start(); $l.Stop(); exit 0 } catch { exit 1 }"
if not errorlevel 1 set PORT=%1
exit /b 0

@echo off
rem Robo Pak Abu offline launcher: starts a local web server, then opens the game.
rem Nothing leaves this PC: the server only listens on 127.0.0.1.
rem If the game is already running (8080, 8081 or 8082) it just opens it again, so every
rem student keeps the same address and their saved progress. If an OLD build is still running
rem it asks to close that server window first (a new address would look like lost progress).
rem One PowerShell call (server\probe.ps1) checks the three ports. If PowerShell is blocked
rem and server\miniserve.exe exists, curl.exe and netstat do the same job.
cd /d "%~dp0"
echo Starting Robo Pak Abu, please wait...

set KIND=
set PORT=
set FOUND=
set STALE=

rem Step 1: look at ports 8080-8082 with ONE PowerShell call.
for /f "tokens=1,2" %%A in ('powershell -NoProfile -ExecutionPolicy Bypass -File "server\probe.ps1" -Root "%~dp0app" 2^>nul') do (
  set "KIND=%%A"
  set "PORT=%%B"
)
set MODE=ps
if not defined KIND set MODE=nops
if /i "%KIND%"=="PSLIMITED" set MODE=nops
if "%MODE%"=="nops" goto :nops

if /i "%KIND%"=="FOUND" set "FOUND=%PORT%"
if /i "%KIND%"=="STALE" set "STALE=%PORT%"
if /i "%KIND%"=="BUSY" set PORT=
goto :decide

:nops
rem PowerShell is blocked or limited. Only the miniserve.exe route can work without it.
if not exist "server\miniserve.exe" goto :psblocked
where curl.exe >nul 2>nul
if errorlevel 1 goto :psblocked
set PORT=
for %%P in (8080 8081 8082) do call :cprobe %%P
if defined FOUND set PORT=
goto :decide

:decide
if defined FOUND (
  echo Robo Pak Abu is already running at http://localhost:%FOUND%
  if not defined NOBROWSER start "" http://localhost:%FOUND%
  exit /b 0
)
if defined STALE goto :stale
if not defined PORT goto :busy
goto :startserver

:stale
echo.
echo An OLD copy of Robo Pak Abu is still running on this PC (http://localhost:%STALE%).
echo Close its window first: the small "Robo Pak Abu server" window on the taskbar
echo (or restart the PC). Then double-click start.bat again.
echo Do not clear the browser data: the saved progress stays on this address.
echo.
pause
exit /b 1

:busy
echo.
echo Robo Pak Abu could not start: ports 8080, 8081 and 8082 are all busy.
echo Close other programs that use them, or restart the PC, then try again.
echo.
pause
exit /b 1

:psblocked
echo.
echo Robo Pak Abu could not start: Windows PowerShell is blocked on this PC.
echo The game server needs it. Ask the workshop committee for the version that
echo has server\miniserve.exe, or call them for help.
echo.
pause
exit /b 1

:startserver
rem Step 2: use miniserve.exe if a facilitator put it in server\, otherwise the built-in PowerShell server.
if exist "server\miniserve.exe" (
  start "Robo Pak Abu server" /min "server\miniserve.exe" app --index index.html --port %PORT% --interfaces 127.0.0.1
) else (
  start "Robo Pak Abu server" /min powershell -NoProfile -ExecutionPolicy Bypass -File "server\serve.ps1" -Port %PORT% -Root "%~dp0app"
)

rem Step 3: wait until the server answers (up to 30 seconds) before opening the browser.
set UP=
if "%MODE%"=="ps" (
  for /f %%A in ('powershell -NoProfile -ExecutionPolicy Bypass -File "server\probe.ps1" -Port %PORT% -Wait 30 2^>nul') do set "UP=%%A"
) else (
  set TRIES=0
  call :cwait
)
if /i "%UP%"=="UP" goto :up
goto :failed

:cwait
curl.exe -s -m 1 -o "%TEMP%\rpa_probe.html" http://127.0.0.1:%PORT%/ >nul 2>nul
if not errorlevel 1 (
  findstr /c:"Robo Pak Abu" "%TEMP%\rpa_probe.html" >nul 2>nul
  if not errorlevel 1 (
    set UP=UP
    exit /b 0
  )
)
set /a TRIES+=1
if %TRIES% geq 30 exit /b 0
ping -n 2 127.0.0.1 >nul
goto :cwait

:up
rem Set NOBROWSER=1 to skip this step (used for testing).
if not defined NOBROWSER start "" http://localhost:%PORT%
echo Robo Pak Abu is running at http://localhost:%PORT%
echo Keep the "Robo Pak Abu server" window open until the session ends.
exit /b 0

:failed
echo.
echo Robo Pak Abu started, but the game did not answer after 30 seconds.
echo What to try:
echo   1. Close the "Robo Pak Abu server" window, then double-click start.bat again.
echo   2. Make sure you copied the WHOLE folder (the "app" and "server" folders too)
echo      and that you extracted the .zip first.
echo   3. Check that Windows PowerShell is allowed on this PC (the server needs it),
echo      or ask the committee for the version with miniserve.exe.
echo   4. If it still does not work, call the workshop committee.
echo.
pause
exit /b 1

:cprobe
rem Without PowerShell: sets FOUND or STALE when Robo Pak Abu answers on port %1, else PORT to the first free port.
if defined FOUND exit /b 0
if defined STALE exit /b 0
curl.exe -s -m 1 -o "%TEMP%\rpa_probe.html" http://127.0.0.1:%1/ >nul 2>nul
if errorlevel 1 goto :cprobe_free
findstr /c:"Robo Pak Abu" "%TEMP%\rpa_probe.html" >nul 2>nul
if errorlevel 1 exit /b 0
fc /b "%TEMP%\rpa_probe.html" "app\index.html" >nul 2>nul
if errorlevel 1 (set "STALE=%1") else (set "FOUND=%1")
exit /b 0
:cprobe_free
if defined PORT exit /b 0
netstat -an | findstr /c:"127.0.0.1:%1 " /c:"0.0.0.0:%1 " | findstr LISTENING >nul 2>nul
if errorlevel 1 set PORT=%1
exit /b 0

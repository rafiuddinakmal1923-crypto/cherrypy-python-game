@echo off
rem Robo Pak Abu offline launcher. Starts a local web server and opens the game.
cd /d "%~dp0"
set PORT=8080
start "Robo Pak Abu server" /min server\miniserve.exe app --index index.html --port %PORT% --interfaces 127.0.0.1
timeout /t 2 >nul
start "" http://localhost:%PORT%

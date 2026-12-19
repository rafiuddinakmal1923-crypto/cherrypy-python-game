Robo Pak Abu - offline version for lab PCs

1. Copy this whole folder onto the lab PC (for example to the Desktop).
   If you received a .zip file, right-click it and choose "Extract All" first.
2. Double-click start.bat.
3. The game opens in the browser at http://localhost:8080
   (if that port is busy it uses 8081 or 8082; the address is shown in the window).
   Double-clicking start.bat again while the game runs just reopens it at the same
   address, so saved progress stays. If the game does not open within 30 seconds,
   the window explains what to try.
   If it says an OLD copy is still running, close the small "Robo Pak Abu server"
   window (taskbar) and double-click start.bat again.
4. Keep the small "Robo Pak Abu server" window open until the session ends.
5. If Windows asks about the firewall, choose Cancel or "Don't allow".
   The game only runs on this PC, so it does not need network access.

No internet and no installation needed. It works in Chrome and Edge.
server\miniserve.exe is optional: if it is not there, start.bat uses the
built-in PowerShell server (server\serve.ps1) instead.

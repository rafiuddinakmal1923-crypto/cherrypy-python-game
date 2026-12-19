# Local web server for the offline bundle

Chrome blocks Pyodide when the game is opened straight from a file, so the
offline bundle needs a small web server on the lab PC (SDD §12). `start.bat`
picks a free port (8080, 8081 or 8082) and uses one of two servers. Nothing
needs to be installed and no admin rights are needed.

## Option 1: `miniserve.exe` (optional)

If a facilitator puts `miniserve.exe` (Windows x86_64 build) in this folder,
`start.bat` uses it. Download it from https://github.com/svenstaro/miniserve/releases
(file name ends in `x86_64-pc-windows-msvc.exe`) and rename it to `miniserve.exe`.
It is a single file with no installation, and it is not committed to git.
Use the ready-made `.exe`; don't clone miniserve's source here (a `miniserve/`
folder is ignored by git).

Note: on the build PC (19 Dec 2026) McAfee removed the official miniserve v0.35.0
`.exe` (SHA-256 matched the GitHub release) as soon as it was run. Lab antivirus may
do the same, which is why the PowerShell server below is the default.

## Option 2: built-in PowerShell server (default)

If `miniserve.exe` is missing, `start.bat` runs `serve.ps1` with Windows PowerShell 5.1
(already part of Windows 10/11):

```
powershell -NoProfile -ExecutionPolicy Bypass -File server\serve.ps1 -Port 8080 -Root app
```

It is a small static file server on a plain TCP socket bound to `127.0.0.1`
only (no `HttpListener`, so no URL reservation or admin rights). It serves GET
and HEAD, sends the right `Content-Type` (including `application/wasm`),
refuses paths that escape the `app` folder (403), and stops with Ctrl+C or by
closing its window.

`start.bat` first checks ports 8080-8082 for a Robo Pak Abu that is already running and
just opens it (same port, so the browser's saved progress is found). After starting a
server it waits up to 15 s for it to answer before opening the browser.

Cache headers: hashed files in `assets/` are cached for a year (`immutable`), `pyodide/`
and other assets for a day, `index.html`, `config.json` and everything else are always
re-checked (`no-cache`). Send timeout is 10 s.

The bundle script copies `serve.ps1` (and `miniserve.exe` when present) into
`release/RoboPakAbu-offline/server/`.

# Portable web server

Put `miniserve.exe` (Windows x86_64 build) in this folder.
Download it from https://github.com/svenstaro/miniserve/releases
(file name ends in `x86_64-pc-windows-msvc.exe`), rename it to `miniserve.exe`.

It is a single file with no installation. It is not committed to git.
Use the ready-made `.exe` from the releases page; don't clone miniserve's
source code here (a `miniserve/` folder is ignored by git).
Chrome blocks Pyodide when the game is opened straight from a file, which is
why the offline bundle needs this small server (SDD §12).

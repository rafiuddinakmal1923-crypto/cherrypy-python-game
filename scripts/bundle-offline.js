// Builds release/RoboPakAbu-offline (and a .zip): the folder the committee copies onto lab PCs (SDD §12).
import { cpSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const out = 'release/RoboPakAbu-offline';
const zip = 'release/RoboPakAbu-offline.zip';
rmSync(out, { recursive: true, force: true });
rmSync(zip, { force: true });
mkdirSync(`${out}/server`, { recursive: true });
cpSync('dist', `${out}/app`, { recursive: true });
cpSync('offline/start.bat', `${out}/start.bat`);
cpSync('offline/README.txt', `${out}/README.txt`);
cpSync('offline/server/serve.ps1', `${out}/server/serve.ps1`);
cpSync('offline/server/probe.ps1', `${out}/server/probe.ps1`);
if (existsSync('offline/server/miniserve.exe')) {
  cpSync('offline/server/miniserve.exe', `${out}/server/miniserve.exe`);
} else {
  console.warn(
    '[bundle-offline] offline/server/miniserve.exe is missing: start.bat will use the built-in ' +
      'PowerShell server (server/serve.ps1) instead. miniserve.exe is optional, see offline/server/README.md'
  );
}
console.log(`[bundle-offline] ready: ${out}`);

/** Runs a command; returns true when it exits 0. */
function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'ignore', shell: false });
  return !r.error && r.status === 0;
}

// Zip with tools that ship with the OS: tar.exe (bsdtar, Windows 10+) or PowerShell, else zip.
let zipped = false;
if (process.platform === 'win32') {
  zipped = run('tar.exe', ['-a', '-c', '-f', zip, '-C', 'release', 'RoboPakAbu-offline']);
  if (!zipped) {
    rmSync(zip, { force: true });
    zipped = run('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${resolve(out)}' -DestinationPath '${resolve(zip)}' -Force`
    ]);
  }
} else {
  zipped = run('sh', ['-c', 'command -v zip >/dev/null && cd release && zip -qr RoboPakAbu-offline.zip RoboPakAbu-offline']);
}
if (zipped && existsSync(zip)) {
  const mb = (statSync(zip).size / 1024 / 1024).toFixed(1);
  console.log(`[bundle-offline] zip: ${resolve(zip)} (${mb} MB)`);
} else {
  console.warn('[bundle-offline] could not create the zip (no tar/PowerShell/zip found): zip the folder by hand.');
}

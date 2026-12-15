// Builds release/RoboPakAbu-offline: the folder the committee copies onto lab PCs (SDD §12).
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';

const out = 'release/RoboPakAbu-offline';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/server`, { recursive: true });
cpSync('dist', `${out}/app`, { recursive: true });
cpSync('offline/start.bat', `${out}/start.bat`);
cpSync('offline/README.txt', `${out}/README.txt`);
if (existsSync('offline/server/miniserve.exe')) {
  cpSync('offline/server/miniserve.exe', `${out}/server/miniserve.exe`);
} else {
  console.warn('[bundle-offline] offline/server/miniserve.exe is missing: see offline/server/README.md');
}
console.log(`[bundle-offline] ready: ${out}`);

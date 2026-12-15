// Copies the Pyodide runtime from node_modules into public/pyodide so it is
// served from the app itself (offline, no CDN). Runs after `npm install`.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';

const src = 'node_modules/pyodide';
const dst = 'public/pyodide';
if (!existsSync(src)) {
  console.warn('[copy-pyodide] pyodide is not installed yet; skipping.');
  process.exit(0);
}
mkdirSync(dst, { recursive: true });
const keep = (f) => /\.(mjs|js|wasm|zip|json)$/.test(f) && !/^(package|tsconfig)/.test(f) && !f.endsWith('.d.ts');
let n = 0;
for (const f of readdirSync(src)) {
  if (keep(f)) { cpSync(`${src}/${f}`, `${dst}/${f}`); n++; }
}
console.log(`[copy-pyodide] copied ${n} files to ${dst}`);

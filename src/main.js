// Stage 3 dev shell: proves Python (Pyodide) loads from local files inside a
// Web Worker and runs student-style code. The real screens replace this in Stage 4.
import './styles/base.css';
import { createRunner } from './runner/runner.js';

const app = document.querySelector('#app');
app.innerHTML = `
  <main class="shell">
    <h1>Robo Pak Abu</h1>
    <p class="sub">Dev shell · environment check</p>
    <p id="status">Starting…</p>
    <pre id="out" aria-live="polite"></pre>
  </main>`;

const status = document.getElementById('status');
const out = document.getElementById('out');
const t0 = performance.now();
const runner = createRunner({ onStatus: (text) => (status.textContent = text) });

runner.ready.then(async ({ version }) => {
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  status.textContent = `Python ${version} ready in ${secs} s`;
  const result = await runner.run('price = 3.00\nqty = 2\nprint("Nasi lemak x", qty, "= RM", price * qty)');
  out.textContent = result.ok ? result.stdout : `Error: ${result.error}`;
  document.body.dataset.check = result.ok ? 'pass' : 'fail';
}).catch((err) => {
  status.textContent = `Python failed to load: ${err.message}`;
  document.body.dataset.check = 'fail';
});

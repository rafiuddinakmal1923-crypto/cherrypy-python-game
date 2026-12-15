// Stage 3 dev shell: proves Python (Pyodide) loads from local files inside a
// Web Worker and runs student-style code. The real screens replace this in Stage 4.
import './styles/base.css';
import { createRunner } from './runner/runner.js';

const plainLevel = { id: 0, api: ['print'], scenarios: [{ id: 'default', setup: {} }] };
const rowLevel = {
  id: 0,
  api: ['print', 'move', 'water'],
  scenarios: [{ id: 'row5', setup: { trees: ['raw', 'raw', 'raw', 'raw', 'raw'], start: 0 } }],
};
const SAMPLE = 'price = 3.00\nqty = 2\nprint("Nasi lemak x", qty, "= RM", price * qty)';

const app = document.querySelector('#app');
app.innerHTML = `
  <main class="shell">
    <h1>Robo Pak Abu</h1>
    <p class="sub">Dev shell · environment check</p>
    <p id="status">Starting…</p>
    <div class="actions">
      <button id="btn-loop" disabled>Run infinite loop</button>
      <button id="btn-again" disabled>Run again</button>
      <button id="btn-move" disabled>Run while True: move()</button>
    </div>
    <pre id="out" aria-live="polite"></pre>
  </main>`;

const status = document.getElementById('status');
const out = document.getElementById('out');
const buttons = [...document.querySelectorAll('.actions button')];
const t0 = performance.now();
let ready = false;
let busy = false;

const refreshButtons = () => buttons.forEach((b) => (b.disabled = !ready || busy));

const runner = createRunner({
  onStatus: (text) => (status.textContent = text),
  onProgress: ({ pct }) => {
    if (!ready) status.textContent = `Loading Python… ${pct}%`;
  },
});

/** Turns one scenario result into readable lines for the dev shell. */
function describe(r) {
  if (r.error) {
    if (r.error.type === 'Timeout') return `[${r.scenario}] Timeout after ${r.durationMs} ms`;
    const where = r.error.line != null ? ` (line ${r.error.line})` : '';
    return `[${r.scenario}] Error: ${r.error.type}${where}\n  ${r.error.message}`;
  }
  const actions = r.actions ? r.actions.length : 0;
  const stdout = r.stdout || '(no output)';
  return `[${r.scenario}] ok, ${actions} actions\n  ${stdout.replace(/\n/g, '\n  ')}`;
}

/** Runs code on a level, shows timing and per-scenario results, returns the results. */
async function runAndShow(label, code, level) {
  busy = true;
  refreshButtons();
  out.textContent = `${label}: running…`;
  const t = performance.now();
  try {
    const results = await runner.run(code, level);
    const ms = Math.round(performance.now() - t);
    out.textContent = [`${label}: ${ms} ms`, ...results.map(describe)].join('\n');
    return results;
  } catch (err) {
    out.textContent = `${label}: failed: ${err.message}`;
    return [];
  } finally {
    busy = false;
    refreshButtons();
  }
}

document.getElementById('btn-loop').addEventListener('click', () =>
  runAndShow('Infinite loop', 'while True:\n    pass', plainLevel));
document.getElementById('btn-again').addEventListener('click', () =>
  runAndShow('Run again', SAMPLE, plainLevel));
document.getElementById('btn-move').addEventListener('click', () =>
  runAndShow('while True: move()', 'while True:\n    move()', rowLevel));

runner.ready.then(async ({ version }) => {
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  status.textContent = `Python ${version} ready in ${secs} s`;
  ready = true;
  refreshButtons();
  const results = await runAndShow('Sample program', SAMPLE, plainLevel);
  document.body.dataset.check = results.length && results.every((r) => r.ok) ? 'pass' : 'fail';
}).catch((err) => {
  status.textContent = `Python failed to load: ${err.message}`;
  document.body.dataset.check = 'fail';
});

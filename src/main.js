// Dev shell: proves Python (Pyodide) loads from local files inside a Web Worker,
// runs student-style code, and that every bundled level grades correctly.
// The real screens replace this in M4/M5.
import './styles/base.css';
import { createRunner } from './runner/runner.js';
import { loadLevels } from './levels/loader.js';
import { evaluate, grade } from './checker/checker.js';
import { translate, namesFromCode } from './errors/translate.js';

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
      <button id="btn-levels" disabled>Check all levels</button>
    </div>
    <textarea id="code" rows="5" cols="60" spellcheck="false" aria-label="Python code">Print("hi")</textarea>
    <div class="actions"><button id="btn-try" disabled>Run this code</button></div>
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
function describe(r, code = '', api = []) {
  if (r.error) {
    if (r.error.type === 'Timeout') return `[${r.scenario}] Timeout after ${r.durationMs} ms`;
    const where = r.error.line != null ? ` (line ${r.error.line})` : '';
    const opts = { levelApi: api, studentNames: namesFromCode(code) };
    const en = translate(r.error, { ...opts, lang: 'en' });
    const ms = translate(r.error, { ...opts, lang: 'ms' });
    return `[${r.scenario}] Error: ${r.error.type}${where}\n  ${r.error.message}\n  EN (${en.key}): ${en.message}\n  BM: ${ms.message}`;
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
    out.textContent = [`${label}: ${ms} ms`, ...results.map((r) => describe(r, code, level.api))].join('\n');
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

/** Runs every level's solution and wrong samples in the worker and grades them. */
async function checkAllLevels() {
  busy = true;
  refreshButtons();
  out.textContent = 'Checking levels…';
  const t = performance.now();
  const lines = [];
  let failures = 0;
  try {
    const { levels, errors } = await loadLevels();
    errors.forEach((e) => lines.push(`LOAD ERROR ${e}`));
    failures += errors.length;
    for (const level of levels) {
      const sol = grade(level, level.solution, await runner.run(level.solution, level));
      const bon = grade(level, level.bonusSolution, await runner.run(level.bonusSolution, level));
      const wrong = [];
      for (const w of level.wrongSamples) {
        const f = evaluate(level, await runner.run(w.code, level), w.code, level.checks);
        wrong.push(!f.passed && f.reason === w.expectFail);
      }
      const ok = sol.passed && sol.short && bon.bonus && wrong.every(Boolean);
      if (!ok) failures += 1;
      const stars = (g) => [g.passed, g.short, g.bonus].map((x) => (x ? '★' : '☆')).join('');
      lines.push(`${ok ? 'ok  ' : 'FAIL'} L${level.id} ${level.title.en}: solution ${stars(sol)}, bonus ${stars(bon)}, wrong samples ${wrong.filter(Boolean).length}/${wrong.length}`);
    }
    const ms = Math.round(performance.now() - t);
    out.textContent = [`${levels.length} levels checked in ${ms} ms, ${failures} problem(s)`, ...lines].join('\n');
    document.body.dataset.levels = failures ? 'fail' : 'pass';
  } catch (err) {
    out.textContent = `Level check failed: ${err.message}`;
    document.body.dataset.levels = 'fail';
  } finally {
    busy = false;
    refreshButtons();
  }
}

document.getElementById('btn-levels').addEventListener('click', checkAllLevels);
const tryLevel = { id: 0, api: ['print', 'move', 'pick', 'water'], scenarios: [{ id: 'row2', setup: { trees: ['ripe', 'raw'], start: 0 } }] };
document.getElementById('btn-try').addEventListener('click', () =>
  runAndShow('Your code', document.getElementById('code').value, tryLevel));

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

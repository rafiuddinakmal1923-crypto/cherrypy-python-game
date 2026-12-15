// Dev-only screen (route '#/dev', registered only when import.meta.env.DEV):
// proves Python loads in the worker, runs student-style code, and that every
// bundled level grades correctly. Hard-coded English is fine here: this
// module is not part of the production bundle.
import '../styles/dev.css';
import { loadLevels } from '../levels/loader.js';
import { evaluate, grade } from '../checker/checker.js';
import { translate, namesFromCode } from '../errors/translate.js';

const plainLevel = { id: 0, api: ['print'], scenarios: [{ id: 'default', setup: {} }] };
const rowLevel = {
  id: 0,
  api: ['print', 'move', 'water'],
  scenarios: [{ id: 'row5', setup: { trees: ['raw', 'raw', 'raw', 'raw', 'raw'], start: 0 } }],
};
const tryLevel = { id: 0, api: ['print', 'move', 'pick', 'water'], scenarios: [{ id: 'row2', setup: { trees: ['ripe', 'raw'], start: 0 } }] };
const SAMPLE = 'price = 3.00\nqty = 2\nprint("Nasi lemak x", qty, "= RM", price * qty)';

let cleanups = [];

/** Turns one scenario result into readable lines for the dev screen. */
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

/**
 * @param {HTMLElement} root
 * @param {object} ctx app context (uses ctx.python)
 */
export function render(root, ctx) {
  const { python } = ctx;
  const runner = python.runner;
  const screen = document.createElement('main');
  screen.className = 'screen dev-shell';
  screen.innerHTML = `
    <div class="dev-shell__card">
      <h1>Robo Pak Abu</h1>
      <p class="dev-shell__sub">Dev screen · environment check · <a href="#/">back to login</a></p>
      <p class="dev-status">Starting…</p>
      <div class="dev-actions">
        <button type="button" id="btn-loop" disabled>Run infinite loop</button>
        <button type="button" id="btn-again" disabled>Run again</button>
        <button type="button" id="btn-move" disabled>Run while True: move()</button>
        <button type="button" id="btn-levels" disabled>Check all levels</button>
      </div>
      <textarea id="dev-code" rows="5" cols="60" spellcheck="false" aria-label="Python code">Print("hi")</textarea>
      <div class="dev-actions"><button type="button" id="btn-try" disabled>Run this code</button></div>
      <pre class="dev-out" aria-live="polite"></pre>
    </div>`;
  root.append(screen);

  const status = screen.querySelector('.dev-status');
  const out = screen.querySelector('.dev-out');
  const buttons = [...screen.querySelectorAll('.dev-actions button')];
  const t0 = performance.now();
  let ready = false;
  let busy = false;
  let alive = true;
  let sampleRan = false;

  const refreshButtons = () => buttons.forEach((b) => (b.disabled = !ready || busy));

  async function runAndShow(label, code, level) {
    busy = true;
    refreshButtons();
    out.textContent = `${label}: running…`;
    const t = performance.now();
    try {
      const results = await runner.run(code, level);
      if (!alive) return results;
      const ms = Math.round(performance.now() - t);
      out.textContent = [`${label}: ${ms} ms`, ...results.map((r) => describe(r, code, level.api))].join('\n');
      return results;
    } catch (err) {
      if (alive) out.textContent = `${label}: failed: ${err.message}`;
      return [];
    } finally {
      busy = false;
      if (alive) refreshButtons();
    }
  }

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
        if (!alive) return;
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
      if (alive) refreshButtons();
    }
  }

  screen.querySelector('#btn-loop').addEventListener('click', () =>
    runAndShow('Infinite loop', 'while True:\n    pass', plainLevel));
  screen.querySelector('#btn-again').addEventListener('click', () =>
    runAndShow('Run again', SAMPLE, plainLevel));
  screen.querySelector('#btn-move').addEventListener('click', () =>
    runAndShow('while True: move()', 'while True:\n    move()', rowLevel));
  screen.querySelector('#btn-levels').addEventListener('click', checkAllLevels);
  screen.querySelector('#btn-try').addEventListener('click', () =>
    runAndShow('Your code', screen.querySelector('#dev-code').value, tryLevel));

  async function onState(s) {
    if (s.phase === 'loading') {
      ready = false;
      status.textContent = `Loading Python… ${s.pct}%`;
    } else if (s.phase === 'failed') {
      ready = false;
      status.textContent = `Python failed to load: ${s.error}`;
      document.body.dataset.check = 'fail';
    } else {
      ready = true;
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      status.textContent = `Python ${s.version} ready (${secs} s after this screen opened)`;
      if (!sampleRan) {
        sampleRan = true;
        const results = await runAndShow('Sample program', SAMPLE, plainLevel);
        document.body.dataset.check = results.length && results.every((r) => r.ok) ? 'pass' : 'fail';
      }
    }
    refreshButtons();
  }

  onState(python.state);
  cleanups.push(python.subscribe(onState));
  cleanups.push(() => {
    alive = false;
  });
}

/** Remove subscriptions. */
export function destroy() {
  cleanups.forEach((fn) => fn());
  cleanups = [];
}

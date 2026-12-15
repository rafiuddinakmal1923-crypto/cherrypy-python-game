// Shared execution core (SDD §5.2, §7.2, §7.4). No DOM: runs in the Python
// worker and in Node (Vitest). The Python side lives in harness.py.
import roboSource from './robo.py?raw';
import harnessSource from './harness.py?raw';

const prepared = new WeakMap();

const INSTALL = `
import sys, types
def _install(name, source, filename):
    mod = types.ModuleType(name)
    mod.__file__ = filename
    sys.modules[name] = mod
    exec(compile(source, filename, "exec"), mod.__dict__)
    return mod
`;

/**
 * Installs robo.py as the module `robo` and the run harness as `_robo_harness`.
 * Call once per Pyodide instance, before runScenarios.
 * @param {object} pyodide A loaded Pyodide instance.
 * @param {{ roboSource?: string }} [options] Inject a different robo.py source (tests).
 */
export function prepare(pyodide, { roboSource: source = roboSource } = {}) {
  // Nothing may wait for keyboard input: stdin reads raise at once.
  pyodide.setStdin({ error: true });
  const ns = pyodide.toPy({});
  try {
    pyodide.runPython(INSTALL, { globals: ns });
    const install = ns.get('_install');
    try {
      install('robo', source, 'robo.py').destroy();
      const harness = install('_robo_harness', harnessSource, 'harness.py');
      const old = prepared.get(pyodide);
      prepared.set(pyodide, harness.run_all.copy());
      harness.destroy();
      old?.destroy();
    } finally {
      install.destroy();
    }
  } finally {
    ns.destroy();
  }
}

/**
 * Runs student code once per scenario with fresh globals.
 * @param {object} pyodide A Pyodide instance that went through prepare().
 * @param {{ code: string, api: string[], scenarios: {id: string, setup: object}[] }} request
 * @returns {object[]} One Run result per scenario (SDD §5.2):
 *   { scenario, ok, stdout, actions, vars, finalState, error, durationMs }.
 */
export function runScenarios(pyodide, { code, api, scenarios }) {
  const runAll = prepared.get(pyodide);
  if (!runAll) throw new Error('runScenarios called before prepare');
  const payload = JSON.stringify({
    code: String(code ?? ''),
    api: api ?? [],
    scenarios: (scenarios ?? []).map((s) => ({ id: s.id, setup: s.setup ?? {} })),
  });
  return JSON.parse(runAll(payload));
}

/**
 * Builds one failed Run result per scenario, used when the run never reached Python.
 * @param {{id: string}[]} scenarios
 * @param {object} error e.g. { type: 'InternalError', message }
 * @param {number} [durationMs]
 * @returns {object[]}
 */
export function failedResults(scenarios, error, durationMs = 0) {
  return (scenarios ?? []).map((s) => ({
    scenario: s.id,
    ok: false,
    stdout: '',
    actions: [],
    vars: {},
    varTypes: {},
    finalState: null,
    error: { ...error },
    durationMs,
  }));
}

// Python worker (SDD §7). Student code runs here, never on the page.
// Protocol (SDD §7.1):
//   page -> worker  { type: 'init', pyodideUrl }
//                   { type: 'run', runId, levelId, code, api, scenarios: [{ id, setup }] }
//                   { type: 'compile', runId, codes: [string] }   (syntax check only, nothing runs)
//   worker -> page  { type: 'progress', stage, pct }  { type: 'status', text }
//                   { type: 'ready', version }  { type: 'init-error', error }
//                   { type: 'result', runId, results, fatal? }   (compile: results = [boolean])
import { prepare, runScenarios, failedResults } from './core.js';

let pyodide = null;
let starting = null;

const post = (msg) => self.postMessage(msg);

async function init(pyodideUrl) {
  post({ type: 'progress', stage: 'loading', pct: 10 });
  post({ type: 'status', text: 'Getting Python ready…' });
  const { loadPyodide } = await import(/* @vite-ignore */ `${pyodideUrl}pyodide.mjs`);
  const py = await loadPyodide({ indexURL: pyodideUrl });
  post({ type: 'progress', stage: 'runtime', pct: 60 });
  prepare(py);
  pyodide = py;
  post({ type: 'progress', stage: 'ready', pct: 100 });
  post({ type: 'ready', version: py.version });
}

function run(msg) {
  try {
    const results = runScenarios(pyodide, msg);
    post({ type: 'result', runId: msg.runId, results });
  } catch (err) {
    // The harness catches everything the student's code does, so getting here
    // means Python itself is in trouble: report it and let the page replace us.
    const error = { type: 'InternalError', message: String(err?.message || err) };
    post({ type: 'result', runId: msg.runId, results: failedResults(msg.scenarios, error), fatal: true });
  }
}

// Compile-only check: the code is passed as a Python global (JSON text), never pasted into source.
const COMPILE_CHECK = `
import json
def _compiles(src):
    try:
        compile(src, "main.py", "exec")
        return True
    except BaseException:
        return False
json.dumps([_compiles(c) for c in json.loads(_codes_json)])
`;

function compileCodes(msg) {
  const codes = Array.isArray(msg.codes) ? msg.codes.map((c) => String(c ?? '')) : [];
  try {
    const ns = pyodide.toPy({});
    try {
      ns.set('_codes_json', JSON.stringify(codes));
      const results = JSON.parse(pyodide.runPython(COMPILE_CHECK, { globals: ns }));
      post({ type: 'result', runId: msg.runId, results });
    } finally {
      ns.destroy();
    }
  } catch (err) {
    post({ type: 'result', runId: msg.runId, results: codes.map(() => false), fatal: true });
  }
}

self.onmessage = async (event) => {
  const msg = event.data;

  if (msg.type === 'init') {
    if (!starting) {
      starting = init(msg.pyodideUrl).catch((err) => {
        post({ type: 'init-error', error: String(err?.message || err) });
        throw err;
      });
      starting.catch(() => {}); // reported above; a later run reports it again
    }
    return;
  }

  if (msg.type === 'run' || msg.type === 'compile') {
    if (!pyodide) {
      try {
        if (!starting) throw new Error('Python was not started');
        await starting;
      } catch (err) {
        const error = { type: 'InternalError', message: String(err?.message || err) };
        const results = msg.type === 'compile'
          ? (msg.codes ?? []).map(() => false)
          : failedResults(msg.scenarios, error);
        post({ type: 'result', runId: msg.runId, results, fatal: true });
        return;
      }
    }
    if (msg.type === 'compile') compileCodes(msg);
    else run(msg);
  }
};

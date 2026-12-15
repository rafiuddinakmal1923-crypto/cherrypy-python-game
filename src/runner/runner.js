// Runner client: owns the Python worker (SDD §7).
// TODO (Stage 4): 5 s timeout with worker.terminate(), warm standby worker,
// per-scenario runs, action log and variable snapshot (SDD §5.2, §7.3).
export function createRunner({ onStatus } = {}) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const pending = new Map();
  let nextId = 1;
  let resolveReady, rejectReady;
  const ready = new Promise((res, rej) => { resolveReady = res; rejectReady = rej; });

  worker.onmessage = (event) => {
    const msg = event.data;
    if (msg.type === 'status') onStatus?.(msg.text);
    else if (msg.type === 'ready') resolveReady(msg);
    else if (msg.type === 'init-error') rejectReady(new Error(msg.error));
    else if (msg.type === 'result') {
      pending.get(msg.runId)?.(msg);
      pending.delete(msg.runId);
    }
  };
  worker.onerror = (e) => rejectReady(new Error(e.message || 'Worker failed to start'));

  worker.postMessage({ type: 'init', pyodideUrl: new URL('pyodide/', document.baseURI).href });

  return {
    ready,
    run(code) {
      const runId = nextId++;
      return new Promise((resolve) => {
        pending.set(runId, resolve);
        worker.postMessage({ type: 'run', runId, code });
      });
    }
  };
}

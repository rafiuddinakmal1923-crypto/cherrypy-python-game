// Python loading status for the whole app (UI.md §4.1): the runner is created
// at app start so Pyodide preloads while the student types their details.
// No DOM here, so it can be unit-tested with a fake runner factory.

/**
 * @typedef {{ phase: 'loading'|'ready'|'failed', pct: number, version: string|null, error: string|null }} PythonState
 */

/**
 * Create the Python status and start the runner.
 * @param {(handlers: { onProgress: (p: { stage?: string, pct: number }) => void, onStatus: (text: string) => void }) => { ready: Promise<{ version: string }>, restart: () => Promise<{ version: string }> }} runnerFactory
 *   Makes the runner, e.g. `(h) => createRunner({ ...h, timeoutMs })`.
 * @returns {{ readonly state: PythonState, subscribe: (fn: (s: PythonState) => void) => () => void, retry: () => void, readonly runner: object }}
 */
export function createPythonStatus(runnerFactory) {
  /** @type {PythonState} */
  let state = { phase: 'loading', pct: 0, version: null, error: null };
  const listeners = new Set();
  let generation = 0;

  function set(patch) {
    state = { ...state, ...patch };
    for (const fn of [...listeners]) {
      try {
        fn(state);
      } catch (err) {
        console.error(err);
      }
    }
  }

  function onProgress(p) {
    if (state.phase !== 'loading') return;
    const n = Number(p?.pct);
    if (!Number.isFinite(n)) return;
    const pct = Math.max(0, Math.min(99, Math.round(n))); // 100 is shown only once ready
    if (pct !== state.pct) set({ pct });
  }

  function watch(readyPromise) {
    const my = ++generation;
    Promise.resolve(readyPromise).then(
      (info) => {
        if (my === generation) set({ phase: 'ready', pct: 100, version: info?.version ?? null, error: null });
      },
      (err) => {
        if (my === generation) set({ phase: 'failed', error: err?.message ?? String(err) });
      },
    );
  }

  const runner = runnerFactory({ onProgress, onStatus: () => {} });
  watch(runner.ready);

  return {
    get state() {
      return state;
    },
    get runner() {
      return runner;
    },

    /**
     * @param {(s: PythonState) => void} fn called on every change
     * @returns {() => void} unsubscribe
     */
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    /** Start Python again after a failure ("Try again"). */
    retry() {
      set({ phase: 'loading', pct: 0, error: null, version: null });
      let p;
      try {
        p = runner.restart();
      } catch (err) {
        p = Promise.reject(err);
      }
      watch(p);
    },
  };
}

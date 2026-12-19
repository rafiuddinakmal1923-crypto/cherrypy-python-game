// Runner client (SDD §7.1, §7.3): owns the Python workers on the page side.
// One ACTIVE worker answers runs; a warm STANDBY worker waits so that after a
// timeout (worker.terminate()) the next run can start at once (NFR-04).

/** Default worker. Keep this literal form so Vite bundles worker.js. */
const defaultWorkerFactory = () =>
  new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

/** One failed Run result per scenario (same shape as SDD §5.2). */
function failedResults(scenarios, error, durationMs = 0) {
  return scenarios.map((s) => ({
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

/**
 * Creates the runner client.
 * @param {object} [options]
 * @param {(text: string) => void} [options.onStatus] Status text from the active worker.
 * @param {(p: {stage: string, pct: number}) => void} [options.onProgress] Loading progress of the active worker.
 * @param {number} [options.timeoutMs=5000] Time limit for one run (all scenarios together).
 * @param {number} [options.initTimeoutMs=90000] How long a worker may take to load Python before it is
 *   stopped and `ready` rejects (a later run then starts a fresh worker).
 * @param {() => Worker} [options.workerFactory] Makes a worker (tests pass a fake).
 * @param {string} [options.pyodideUrl] Folder with pyodide.mjs; defaults to ./pyodide/ next to the page.
 * @returns {{ ready: Promise<{version: string}>, compileCheck: (codes: string[]) => Promise<boolean[]>, run: (code: string, level: {id?: number, api: string[], scenarios: {id: string, setup?: object}[]}) => Promise<object[]>, restart: () => Promise<{version: string}>, dispose: () => void }}
 *   `ready` resolves when the first active worker can run code and rejects if
 *   Python could not start (call restart() to try again). `run` resolves with
 *   one Run result per scenario; runs are answered one at a time, in order.
 */
export function createRunner({
  onStatus,
  onProgress,
  timeoutMs = 5000,
  initTimeoutMs = 90000,
  workerFactory = defaultWorkerFactory,
  pyodideUrl,
} = {}) {
  const url = pyodideUrl ?? new URL('pyodide/', document.baseURI).href;
  let active = null;
  let standby = null;
  let readyPromise = null;
  let disposed = false;
  let nextRunId = 1;
  let queue = Promise.resolve();
  let standbyTimeouts = 0; // hung standbys so far: after two we stop respawning (the PC is too slow)

  /** Starts one worker and sends it init. */
  function spawn() {
    const slot = { worker: workerFactory(), pending: null, dead: false };
    slot.ready = new Promise((resolve, reject) => {
      slot.rejectReady = reject;
      slot.worker.onmessage = (event) => {
        const msg = event.data || {};
        if (msg.type === 'status') {
          if (slot === active) onStatus?.(msg.text);
        } else if (msg.type === 'progress') {
          if (slot === active) onProgress?.({ stage: msg.stage, pct: msg.pct });
        } else if (msg.type === 'ready') {
          resolve({ version: msg.version });
        } else if (msg.type === 'init-error') {
          reject(new Error(msg.error || 'Python could not start'));
        } else if (msg.type === 'result') {
          const p = slot.pending;
          if (p && p.runId === msg.runId) p.answer(msg);
        }
      };
      slot.worker.onerror = (event) => {
        event?.preventDefault?.();
        const err = new Error(event?.message || 'The Python worker stopped');
        reject(err);
        retire(slot, err);
      };
    });
    // A worker that never finishes loading must not leave the Run button waiting for ever.
    const initTimer = setTimeout(() => {
      const err = new Error('Python took too long to start');
      err.initTimeout = true;
      // A hung standby is replaced (twice at most) so the next timeout still has a warm worker.
      // A hung ACTIVE worker is only stopped here: the next Run or "Try again" starts a fresh one,
      // so a PC that can never load Python does not respawn workers for ever.
      if (slot === standby && ++standbyTimeouts <= 2) retire(slot, err);
      else kill(slot, err);
    }, initTimeoutMs);
    slot.ready.then(() => clearTimeout(initTimer), () => clearTimeout(initTimer));
    slot.ready.catch(() => {}); // a standby's failure is handled when it is promoted
    slot.worker.postMessage({ type: 'init', pyodideUrl: url });
    return slot;
  }

  /** Stops a worker for good; a run it still owed is answered with InternalError. */
  function kill(slot, err) {
    if (!slot || slot.dead) return;
    slot.dead = true;
    slot.worker.terminate();
    slot.rejectReady(err); // no effect if it was already ready
    slot.pending?.fail(err);
  }

  /** Starts the standby once the active worker is ready, so the first start is not slowed down. */
  function ensureStandby() {
    const a = active;
    a.ready.then(
      () => {
        if (!disposed && a === active && !standby) standby = spawn();
      },
      () => {},
    );
  }

  /** Kills a worker; if it was the active one, the standby takes over and a new standby starts. */
  function retire(slot, err = new Error('The Python worker stopped')) {
    kill(slot, err);
    if (disposed) return;
    if (slot === active) {
      active = standby && !standby.dead ? standby : spawn();
      standby = null;
      ensureStandby();
    } else if (slot === standby) {
      standby = null;
      ensureStandby();
    }
  }

  function start() {
    active = spawn();
    standby = null;
    readyPromise = active.ready;
    ensureStandby();
  }

  /** Waits for a ready active worker; tries one fresh worker if the current one never started. */
  async function readySlot() {
    for (let attempt = 0; attempt < 3; attempt++) {
      const slot = active;
      try {
        await slot.ready;
        if (slot === active && !slot.dead) return slot;
      } catch (err) {
        if (disposed) throw new Error('The runner was closed');
        if (slot === active) retire(slot, err);
        if (attempt === 2 || err?.initTimeout) throw err;
      }
    }
    throw new Error('Python could not start');
  }

  /**
   * Sends one request to the ready worker and waits for its answer.
   * @param {(runId: number) => object} makeMessage Builds the message for the worker.
   * @param {(error: object, durationMs?: number) => any} failWith Result to give when the worker cannot answer.
   */
  async function request(makeMessage, failWith) {
    if (disposed) throw new Error('The runner was closed');
    let slot;
    try {
      slot = await readySlot();
    } catch (err) {
      if (disposed) throw err;
      return failWith({ type: 'InternalError', message: err.message });
    }
    const runId = nextRunId++;
    return new Promise((resolve) => {
      let timer = null;
      const done = (results) => {
        clearTimeout(timer);
        if (slot.pending === p) slot.pending = null;
        resolve(results);
      };
      const p = {
        runId,
        answer: (msg) => {
          done(msg.results);
          if (msg.fatal) retire(slot); // Python is broken in that worker: swap it out
        },
        fail: (err) => done(failWith({ type: 'InternalError', message: err.message })),
      };
      timer = setTimeout(() => {
        done(failWith({ type: 'Timeout' }, timeoutMs));
        retire(slot, new Error('Timeout'));
      }, timeoutMs);
      slot.pending = p;
      try {
        slot.worker.postMessage(makeMessage(runId));
      } catch (err) {
        p.fail(err);
      }
    });
  }

  function execute(code, level) {
    const scenarios = (level?.scenarios ?? []).map((s) => ({ id: s.id, setup: s.setup ?? {} }));
    return request(
      (runId) => ({
        type: 'run',
        runId,
        levelId: level?.id,
        code: String(code ?? ''),
        api: [...(level?.api ?? [])],
        scenarios,
      }),
      (error, durationMs) => failedResults(scenarios, error, durationMs),
    );
  }

  function executeCompile(codes) {
    const list = codes.map((c) => String(c ?? ''));
    return request(
      (runId) => ({ type: 'compile', runId, codes: list }),
      () => list.map(() => false),
    );
  }

  start();

  return {
    get ready() {
      return readyPromise;
    },

    /**
     * Runs code over every scenario of a level.
     * @param {string} code Student code.
     * @param {{id?: number, api: string[], scenarios: {id: string, setup?: object}[]}} level A level JSON object works as is.
     * @returns {Promise<object[]>} One Run result per scenario (SDD §5.2).
     */
    run(code, level) {
      const job = queue.then(() => execute(code, level));
      queue = job.catch(() => {});
      return job;
    },

    /**
     * Checks whether each piece of code is valid Python WITHOUT running it (Python's compile()).
     * Used by the code download, so no student code is executed and nothing can loop.
     * @param {string[]} codes Student code, one string per level.
     * @returns {Promise<boolean[]>} true where the code compiles; all false if Python cannot answer.
     */
    compileCheck(codes) {
      const job = queue.then(() => executeCompile(codes));
      queue = job.catch(() => {});
      return job;
    },

    /**
     * Stops both workers and starts fresh ones (the "Try again" after a failed start).
     * @returns {Promise<{version: string}>} The new ready promise.
     */
    restart() {
      if (disposed) return Promise.reject(new Error('The runner was closed'));
      const err = new Error('Python was restarted');
      kill(active, err);
      kill(standby, err);
      standbyTimeouts = 0;
      start();
      return readyPromise;
    },

    /** Stops both workers. Later runs are rejected. */
    dispose() {
      disposed = true;
      const err = new Error('The runner was closed');
      kill(active, err);
      kill(standby, err);
      active = null;
      standby = null;
    },
  };
}

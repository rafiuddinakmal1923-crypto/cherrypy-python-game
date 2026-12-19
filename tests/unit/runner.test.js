// Runner client (src/runner/runner.js): timeout, warm standby and run order,
// tested with fake workers and fake timers (no real Pyodide).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRunner } from '../../src/runner/runner.js';

class FakeWorker {
  constructor() {
    this.posted = [];
    this.terminated = false;
    this.onmessage = null;
    this.onerror = null;
  }

  postMessage(msg) {
    this.posted.push(msg);
  }

  terminate() {
    this.terminated = true;
  }

  /** Sends a message to the page, like the real worker would. */
  emit(msg) {
    if (!this.terminated) this.onmessage?.({ data: msg });
  }

  runs() {
    return this.posted.filter((m) => m.type === 'run');
  }

  /** Answers the latest run with one ok result per scenario. */
  answer(extra = {}) {
    const run = this.runs().at(-1);
    this.emit({
      type: 'result',
      runId: run.runId,
      results: run.scenarios.map((s) => ({
        scenario: s.id, ok: true, stdout: run.code, actions: [], vars: {}, finalState: {}, error: null, durationMs: 1,
      })),
      ...extra,
    });
  }
}

const level = {
  id: 8,
  api: ['print', 'is_ripe', 'pick'],
  scenarios: [
    { id: 'ripe', label: { en: 'Ripe' }, setup: { trees: ['ripe'] } },
    { id: 'unripe', label: { en: 'Raw' }, setup: { trees: ['raw'] } },
  ],
};

let workers;
const tick = () => vi.advanceTimersByTimeAsync(0);
const make = (opts = {}) =>
  createRunner({
    workerFactory: () => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    },
    pyodideUrl: 'http://localhost/pyodide/',
    ...opts,
  });

/** Creates a runner and brings the active and the standby worker up. */
async function readyRunner(opts) {
  const runner = make(opts);
  workers[0].emit({ type: 'ready', version: '0.29.0' });
  await runner.ready;
  await tick();
  workers[1].emit({ type: 'ready', version: '0.29.0' });
  await tick();
  return runner;
}

beforeEach(() => {
  workers = [];
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createRunner', () => {
  it('sends init with the Pyodide URL and resolves ready with the version', async () => {
    const runner = make();
    expect(workers).toHaveLength(1);
    expect(workers[0].posted[0]).toEqual({ type: 'init', pyodideUrl: 'http://localhost/pyodide/' });
    workers[0].emit({ type: 'ready', version: '0.29.0' });
    await expect(runner.ready).resolves.toEqual({ version: '0.29.0' });
  });

  it('starts a warm standby once the active worker is ready', async () => {
    make();
    await tick();
    expect(workers).toHaveLength(1); // the standby does not slow the first start
    workers[0].emit({ type: 'ready', version: 'v' });
    await tick();
    expect(workers).toHaveLength(2);
    expect(workers[1].posted[0].type).toBe('init');
  });

  it('rejects ready when Python could not start', async () => {
    const runner = make();
    workers[0].emit({ type: 'init-error', error: 'pyodide.mjs not found' });
    await expect(runner.ready).rejects.toThrow('pyodide.mjs not found');
  });

  it('rejects ready when the worker script itself fails', async () => {
    const runner = make();
    workers[0].onerror({ message: 'Script error', preventDefault() {} });
    await expect(runner.ready).rejects.toThrow('Script error');
    expect(workers[0].terminated).toBe(true);
  });

  it('restart() starts fresh workers after a failed start', async () => {
    const runner = make();
    workers[0].emit({ type: 'init-error', error: 'no memory' });
    await expect(runner.ready).rejects.toThrow();
    const again = runner.restart();
    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(2);
    workers[1].emit({ type: 'ready', version: 'v2' });
    await expect(again).resolves.toEqual({ version: 'v2' });
    await expect(runner.ready).resolves.toEqual({ version: 'v2' });
  });

  it('sends the run request and resolves with the per-scenario results', async () => {
    const runner = await readyRunner();
    const p = runner.run('pick()', level);
    await tick();
    const [msg] = workers[0].runs();
    expect(msg).toEqual({
      type: 'run', runId: msg.runId, levelId: 8, code: 'pick()', api: ['print', 'is_ripe', 'pick'],
      scenarios: [{ id: 'ripe', setup: { trees: ['ripe'] } }, { id: 'unripe', setup: { trees: ['raw'] } }],
    });
    workers[0].answer();
    const results = await p;
    expect(results.map((r) => r.scenario)).toEqual(['ripe', 'unripe']);
    expect(workers[1].runs()).toHaveLength(0);
  });

  it('only the active worker reports status and progress', async () => {
    const onStatus = vi.fn();
    const onProgress = vi.fn();
    make({ onStatus, onProgress });
    workers[0].emit({ type: 'status', text: 'Getting Python ready…' });
    workers[0].emit({ type: 'progress', stage: 'loading', pct: 10 });
    workers[0].emit({ type: 'ready', version: 'v' });
    await tick();
    workers[1].emit({ type: 'status', text: 'standby' });
    workers[1].emit({ type: 'progress', stage: 'loading', pct: 10 });
    expect(onStatus.mock.calls).toEqual([['Getting Python ready…']]);
    expect(onProgress.mock.calls).toEqual([[{ stage: 'loading', pct: 10 }]]);
  });

  it('times out a run that never answers, then the standby answers the next run', async () => {
    const runner = await readyRunner();
    const first = runner.run('while True:\n    pass', level);
    await tick();
    expect(workers[0].runs()).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(4999);
    expect(workers[0].terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const results = await first;
    expect(results).toEqual(level.scenarios.map((s) => ({
      scenario: s.id, ok: false, stdout: '', actions: [], vars: {}, varTypes: {}, finalState: null,
      error: { type: 'Timeout' }, durationMs: 5000,
    })));
    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(3); // the promoted standby was ready, so a new standby starts at once
    expect(workers[2].posted[0].type).toBe('init');

    const second = runner.run('print(1)', level);
    await tick();
    expect(workers[1].runs()).toHaveLength(1);
    workers[1].answer();
    const r2 = await second;
    expect(r2.every((r) => r.ok)).toBe(true);
    expect(workers[2].runs()).toHaveLength(0);
  });

  it('a late answer from a timed-out worker is ignored', async () => {
    const runner = await readyRunner();
    const first = runner.run('slow()', level);
    await tick();
    const msg = workers[0].runs()[0];
    await vi.advanceTimersByTimeAsync(5000);
    expect((await first)[0].error.type).toBe('Timeout');
    workers[0].terminated = false; // pretend it still got a message out
    workers[0].emit({ type: 'result', runId: msg.runId, results: [] });
    const second = runner.run('ok()', level);
    await tick();
    workers[1].answer();
    expect((await second)[0].ok).toBe(true);
  });

  it('the next run waits for the promoted standby if it is not ready yet', async () => {
    const runner = make({ timeoutMs: 1000 });
    workers[0].emit({ type: 'ready', version: 'v' });
    await tick();
    const first = runner.run('loop()', level);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await first)[0].error.type).toBe('Timeout');

    const second = runner.run('print(2)', level);
    await vi.advanceTimersByTimeAsync(3000); // still loading: no timeout yet
    expect(workers[1].runs()).toHaveLength(0);
    workers[1].emit({ type: 'ready', version: 'v' });
    await tick();
    expect(workers[1].runs()).toHaveLength(1);
    workers[1].answer();
    expect((await second)[0].ok).toBe(true);
  });

  it('serializes runs: the second waits for the first answer', async () => {
    const runner = await readyRunner();
    const a = runner.run('a', level);
    const b = runner.run('b', level);
    await tick();
    expect(workers[0].runs().map((m) => m.code)).toEqual(['a']);
    workers[0].answer();
    expect((await a)[0].stdout).toBe('a');
    await tick();
    expect(workers[0].runs().map((m) => m.code)).toEqual(['a', 'b']);
    workers[0].answer();
    expect((await b)[0].stdout).toBe('b');
  });

  it('a run queued behind a timeout goes to the promoted standby', async () => {
    const runner = await readyRunner();
    const a = runner.run('while True: pass', level);
    const b = runner.run('b', level);
    await tick();
    await vi.advanceTimersByTimeAsync(5000);
    expect((await a)[0].error.type).toBe('Timeout');
    await tick();
    expect(workers[1].runs().map((m) => m.code)).toEqual(['b']);
    workers[1].answer();
    expect((await b)[0].stdout).toBe('b');
  });

  it('a fatal result swaps in the standby', async () => {
    const runner = await readyRunner();
    const a = runner.run('a', level);
    await tick();
    workers[0].answer({ fatal: true });
    await a;
    expect(workers[0].terminated).toBe(true);
    const b = runner.run('b', level);
    await tick();
    expect(workers[1].runs()).toHaveLength(1);
    workers[1].answer();
    await b;
  });

  it('a worker crash during a run answers with InternalError', async () => {
    const runner = await readyRunner();
    const a = runner.run('a', level);
    await tick();
    workers[0].onerror({ message: 'out of memory', preventDefault() {} });
    const rs = await a;
    expect(rs.map((r) => r.error)).toEqual([
      { type: 'InternalError', message: 'out of memory' },
      { type: 'InternalError', message: 'out of memory' },
    ]);
    const b = runner.run('b', level);
    await tick();
    workers[1].answer();
    expect((await b)[0].ok).toBe(true);
  });

  it('a run after a failed start answers with InternalError instead of hanging', async () => {
    const runner = make();
    runner.ready.catch(() => {});
    workers[0].emit({ type: 'init-error', error: 'broken' });
    const p = runner.run('x', level);
    await tick();
    // It tries fresh workers; let them fail too.
    for (let i = 1; i < 4 && workers[i]; i++) {
      workers[i].emit({ type: 'init-error', error: 'broken' });
      await tick();
    }
    const rs = await p;
    expect(rs[0].error).toEqual({ type: 'InternalError', message: 'broken' });
  });

  it('dispose() stops both workers and rejects later runs', async () => {
    const runner = await readyRunner();
    runner.dispose();
    expect(workers[0].terminated).toBe(true);
    expect(workers[1].terminated).toBe(true);
    await expect(runner.run('x', level)).rejects.toThrow();
  });

  it('compileCheck sends one compile request and resolves with the booleans', async () => {
    const runner = await readyRunner();
    const p = runner.compileCheck(['print(1)', 'print(']);
    await tick();
    const msg = workers[0].posted.find((m) => m.type === 'compile');
    expect(msg.codes).toEqual(['print(1)', 'print(']);
    workers[0].emit({ type: 'result', runId: msg.runId, results: [true, false] });
    await expect(p).resolves.toEqual([true, false]);
    expect(workers[0].runs()).toHaveLength(0); // nothing was executed
  });

  it('compileCheck answers all false when Python cannot start', async () => {
    const runner = make({ initTimeoutMs: 1000 });
    runner.ready.catch(() => {});
    const p = runner.compileCheck(['a', 'b']);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(p).resolves.toEqual([false, false]);
  });

  describe('init timeout', () => {
    it('stops a worker that never becomes ready and rejects ready', async () => {
      const runner = make({ initTimeoutMs: 60000 });
      const rejected = expect(runner.ready).rejects.toThrow('took too long');
      await vi.advanceTimersByTimeAsync(59999);
      expect(workers[0].terminated).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await rejected;
      expect(workers[0].terminated).toBe(true);
    });

    it('a run while Python never loads ends with InternalError, not "Running..." for ever', async () => {
      const runner = make({ initTimeoutMs: 1000 });
      runner.ready.catch(() => {});
      const p = runner.run('print(1)', level);
      await vi.advanceTimersByTimeAsync(1000);
      const rs = await p;
      expect(rs).toHaveLength(2);
      expect(rs[0].ok).toBe(false);
      expect(rs[0].error.type).toBe('InternalError');
      expect(rs[0].error.message).toMatch(/too long/);
    });

    it('the next run after a timed-out start gets a fresh worker', async () => {
      const runner = make({ initTimeoutMs: 1000 });
      runner.ready.catch(() => {});
      const first = runner.run('x', level);
      await vi.advanceTimersByTimeAsync(1000);
      await first;
      const second = runner.run('y', level);
      await tick();
      const fresh = workers.filter((w) => !w.terminated).at(-1);
      fresh.emit({ type: 'ready', version: 'v' });
      await tick();
      fresh.answer();
      expect((await second)[0].ok).toBe(true);
    });

    it('defaults to 90 seconds', async () => {
      const runner = make();
      runner.ready.catch(() => {});
      await vi.advanceTimersByTimeAsync(89999);
      expect(workers[0].terminated).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(workers[0].terminated).toBe(true);
    });

    it('a hung standby is retired and replaced, at most twice', async () => {
      const runner = make({ initTimeoutMs: 1000 });
      workers[0].emit({ type: 'ready', version: 'v' });
      await runner.ready;
      await tick();
      expect(workers).toHaveLength(2); // standby spawned
      await vi.advanceTimersByTimeAsync(1000);
      expect(workers[1].terminated).toBe(true);
      expect(workers).toHaveLength(3); // replacement standby
      await vi.advanceTimersByTimeAsync(1000);
      expect(workers).toHaveLength(4);
      await vi.advanceTimersByTimeAsync(1000);
      expect(workers).toHaveLength(4); // gave up respawning
      expect(workers[0].terminated).toBe(false); // the active worker is untouched
    });

    it('a worker that becomes ready in time is left alone', async () => {
      const runner = make({ initTimeoutMs: 1000 });
      workers[0].emit({ type: 'ready', version: 'v' });
      await runner.ready;
      await vi.advanceTimersByTimeAsync(5000);
      expect(workers[0].terminated).toBe(false);
    });
  });
});

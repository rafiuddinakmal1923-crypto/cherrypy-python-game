// Python loading status (src/app/python-status.js) with a fake runner factory.
import { describe, it, expect } from 'vitest';
import { createPythonStatus } from '../../src/app/python-status.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  promise.catch(() => {});
  return { promise, resolve, reject };
}

function fakeFactory() {
  const f = { handlers: null, readies: [], restarts: 0, runner: null };
  f.make = (handlers) => {
    f.handlers = handlers;
    const d = deferred();
    f.readies.push(d);
    f.runner = {
      ready: d.promise,
      restart() {
        f.restarts += 1;
        const n = deferred();
        f.readies.push(n);
        return n.promise;
      },
    };
    return f.runner;
  };
  return f;
}

const tick = async () => {
  for (let i = 0; i < 3; i++) await Promise.resolve();
};

describe('createPythonStatus', () => {
  it('starts loading at 0% and exposes the runner', () => {
    const f = fakeFactory();
    const py = createPythonStatus(f.make);
    expect(py.state).toEqual({ phase: 'loading', pct: 0, version: null, error: null });
    expect(py.runner).toBe(f.runner);
    expect(typeof f.handlers.onProgress).toBe('function');
  });

  it('maps progress percentages and notifies subscribers', () => {
    const f = fakeFactory();
    const py = createPythonStatus(f.make);
    const seen = [];
    py.subscribe((s) => seen.push(s.pct));
    f.handlers.onProgress({ stage: 'load', pct: 12.4 });
    f.handlers.onProgress({ stage: 'load', pct: 64 });
    f.handlers.onProgress({ stage: 'load', pct: 64 }); // no change, no notify
    f.handlers.onProgress({ stage: 'load', pct: 'x' }); // ignored
    f.handlers.onProgress({ stage: 'load', pct: 140 }); // capped below 100 until ready
    expect(seen).toEqual([12, 64, 99]);
    expect(py.state.pct).toBe(99);
  });

  it('becomes ready at 100% with the version', async () => {
    const f = fakeFactory();
    const py = createPythonStatus(f.make);
    f.readies[0].resolve({ version: '0.29.0' });
    await tick();
    expect(py.state).toEqual({ phase: 'ready', pct: 100, version: '0.29.0', error: null });
    f.handlers.onProgress({ pct: 10 }); // late progress is ignored
    expect(py.state.pct).toBe(100);
  });

  it('reports a failed start', async () => {
    const f = fakeFactory();
    const py = createPythonStatus(f.make);
    f.readies[0].reject(new Error('no wasm'));
    await tick();
    expect(py.state.phase).toBe('failed');
    expect(py.state.error).toBe('no wasm');
  });

  it('retry() goes back to loading, restarts the runner and can then succeed', async () => {
    const f = fakeFactory();
    const py = createPythonStatus(f.make);
    const phases = [];
    py.subscribe((s) => phases.push(s.phase));
    f.readies[0].reject(new Error('boom'));
    await tick();
    py.retry();
    expect(f.restarts).toBe(1);
    expect(py.state).toEqual({ phase: 'loading', pct: 0, version: null, error: null });
    f.handlers.onProgress({ pct: 50 });
    expect(py.state.pct).toBe(50);
    f.readies[1].resolve({ version: 'v' });
    await tick();
    expect(py.state.phase).toBe('ready');
    expect(phases).toEqual(['failed', 'loading', 'loading', 'ready']);
  });

  it('ignores a stale result from before a retry', async () => {
    const f = fakeFactory();
    const py = createPythonStatus(f.make);
    py.retry(); // while still loading
    f.readies[0].reject(new Error('Python was restarted'));
    await tick();
    expect(py.state.phase).toBe('loading');
    f.readies[1].resolve({ version: 'v2' });
    await tick();
    expect(py.state).toMatchObject({ phase: 'ready', version: 'v2' });
  });

  it('a retry that fails again shows failed', async () => {
    const f = fakeFactory();
    const py = createPythonStatus(f.make);
    f.readies[0].reject(new Error('a'));
    await tick();
    py.retry();
    f.readies[1].reject(new Error('b'));
    await tick();
    expect(py.state).toMatchObject({ phase: 'failed', error: 'b' });
  });

  it('unsubscribe stops notifications', () => {
    const f = fakeFactory();
    const py = createPythonStatus(f.make);
    const seen = [];
    const off = py.subscribe((s) => seen.push(s.pct));
    off();
    f.handlers.onProgress({ pct: 30 });
    expect(seen).toEqual([]);
  });
});

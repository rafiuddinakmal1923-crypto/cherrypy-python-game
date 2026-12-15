// Unit tests for src/game/model.js, plus replays of real runs (Pyodide in Node).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';
import { prepare, runScenarios } from '../../src/runner/core.js';
import {
  initialWorld,
  applyAction,
  replay,
  stepMs,
  sceneKind,
  signLines,
  formatPyValue,
  menuItems,
  sceneSummary,
} from '../../src/game/model.js';

const dir = new URL('../../levels/', import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
const index = readJson('index.json');
const levels = Object.fromEntries(
  index.worlds
    .flatMap((w) => w.levels)
    .map(readJson)
    .map((l) => [l.id, l]),
);

const setup = { trees: ['ripe', 'raw', 'rotten'], start: -1, customers: [10, 20], tank: 6 };

describe('initialWorld', () => {
  it('builds the starting world', () => {
    expect(initialWorld(setup)).toEqual({
      trees: [
        { state: 'ripe', picked: false, thrown: false, watered: 0, seen: null },
        { state: 'raw', picked: false, thrown: false, watered: 0, seen: null },
        { state: 'rotten', picked: false, thrown: false, watered: 0, seen: null },
      ],
      x: -1,
      basket: 0,
      compost: 0,
      tank: 6,
      queue: [10, 20],
      customer: null,
      served: [],
      changeGiven: [],
      customersSeen: 0,
      look: null,
    });
  });

  it('defaults: x 0, no tank, empty queue, empty setup', () => {
    const w = initialWorld({ trees: ['ripe'] });
    expect(w.x).toBe(0);
    expect(w.tank).toBeNull();
    expect(w.queue).toEqual([]);
    expect(initialWorld({}).trees).toEqual([]);
    expect(initialWorld(undefined).x).toBe(0);
  });

  it('does not share the customers array with the setup', () => {
    const s = { customers: [5] };
    const w = initialWorld(s);
    w.queue.push(9);
    expect(s.customers).toEqual([5]);
  });
});

describe('applyAction', () => {
  const base = () => initialWorld(setup);

  /** Applies and checks the input world was not changed. */
  function apply(world, action) {
    const before = structuredClone(world);
    const out = applyAction(world, action);
    expect(world).toEqual(before);
    expect(out.world).not.toBe(world);
    return out;
  }

  it('move sets x and remembers where it came from', () => {
    const { world, event } = apply(base(), { t: 'move', x: 0 });
    expect(world.x).toBe(0);
    expect(event).toEqual({ t: 'move', x: 0, ok: null, bad: false, from: -1 });
  });

  it('check records what Robo saw and where it looked', () => {
    const w0 = applyAction(base(), { t: 'move', x: 1 }).world;
    const { world, event } = apply(w0, { t: 'check', x: 1, result: 'raw' });
    expect(world.trees[1].seen).toBe('raw');
    expect(world.look).toBe(1);
    expect(world.trees[0].seen).toBeNull();
    expect(event).toMatchObject({ t: 'check', x: 1, bad: false, from: 1 });
  });

  it('pick ok fills the basket', () => {
    const { world, event } = apply(base(), { t: 'pick', x: 0, ok: true });
    expect(world.trees[0].picked).toBe(true);
    expect(world.basket).toBe(1);
    expect(event).toEqual({ t: 'pick', x: 0, ok: true, bad: false, from: -1 });
  });

  it('pick not ok is a bad event and changes nothing', () => {
    const w = base();
    const { world, event } = apply(w, { t: 'pick', x: 1, ok: false });
    expect(world).toEqual(w);
    expect(event).toMatchObject({ t: 'pick', x: 1, ok: false, bad: true });
  });

  it('throw ok adds to the compost', () => {
    const { world, event } = apply(base(), { t: 'throw', x: 2, ok: true });
    expect(world.trees[2].thrown).toBe(true);
    expect(world.compost).toBe(1);
    expect(event.bad).toBe(false);
  });

  it('throw not ok is a bad event', () => {
    const w = base();
    const { world, event } = apply(w, { t: 'throw', x: 0, ok: false });
    expect(world).toEqual(w);
    expect(event).toMatchObject({ ok: false, bad: true });
  });

  it('water counts per tree', () => {
    const a = apply(base(), { t: 'water', x: 1 });
    const b = apply(a.world, { t: 'water', x: 1 });
    expect(b.world.trees[1].watered).toBe(2);
    expect(b.world.trees[0].watered).toBe(0);
    expect(b.event).toMatchObject({ t: 'water', x: 1, bad: false });
  });

  it('wait changes nothing', () => {
    const w = base();
    const { world, event } = apply(w, { t: 'wait', x: 0 });
    expect(world).toEqual(w);
    expect(event).toMatchObject({ t: 'wait', x: 0, ok: null, bad: false });
  });

  it('customer moves the queue and shows the money', () => {
    const { world, event } = apply(base(), { t: 'customer', money: 10 });
    expect(world.customer).toBe(10);
    expect(world.queue).toEqual([20]);
    expect(world.customersSeen).toBe(1);
    expect(event).toMatchObject({ t: 'customer', x: null, bad: false });
  });

  it('customer with an empty queue still counts, with 0 money', () => {
    const w = initialWorld({ customers: [] });
    const { world } = apply(w, { t: 'customer', money: 0 });
    expect(world.customer).toBe(0);
    expect(world.queue).toEqual([]);
    expect(world.customersSeen).toBe(1);
  });

  it('serve ok is recorded', () => {
    const { world, event } = apply(base(), { t: 'serve', item: 'Teh Tarik', qty: 2, ok: true });
    expect(world.served).toEqual([{ item: 'Teh Tarik', qty: 2, ok: true }]);
    expect(event).toMatchObject({ t: 'serve', ok: true, bad: false, x: null });
  });

  it('serve not ok is a bad event and is still recorded', () => {
    const { world, event } = apply(base(), { t: 'serve', item: 'durian', qty: 1, ok: false });
    expect(world.served).toEqual([{ item: 'durian', qty: 1, ok: false }]);
    expect(event).toMatchObject({ ok: false, bad: true });
  });

  it('change is recorded', () => {
    const a = apply(base(), { t: 'change', amount: 2.5 });
    const b = apply(a.world, { t: 'change', amount: 12.5 });
    expect(b.world.changeGiven).toEqual([2.5, 12.5]);
    expect(b.event).toMatchObject({ t: 'change', bad: false });
  });

  it('unknown action types do nothing', () => {
    const w = base();
    const { world, event } = apply(w, { t: 'dance', x: 0 });
    expect(world).toEqual(w);
    expect(event.bad).toBe(false);
    expect(event.t).toBe('dance');
  });

  it('does not mutate trees or lists of the input world across a whole sequence', () => {
    let w = base();
    const first = w;
    const snapshot = structuredClone(first);
    for (const a of [
      { t: 'move', x: 0 },
      { t: 'check', x: 0, result: 'ripe' },
      { t: 'pick', x: 0, ok: true },
      { t: 'customer', money: 10 },
      { t: 'serve', item: 'durian', qty: 1, ok: true },
      { t: 'change', amount: 1 },
    ]) {
      w = applyAction(w, a).world;
    }
    expect(first).toEqual(snapshot);
  });
});

describe('replay', () => {
  it('returns one more frame than events', () => {
    const r = replay(setup, [
      { t: 'move', x: 0 },
      { t: 'check', x: 0, result: 'ripe' },
      { t: 'pick', x: 0, ok: true },
    ]);
    expect(r.frames).toHaveLength(4);
    expect(r.events).toHaveLength(3);
    expect(r.stopAt).toBeNull();
    expect(r.frames[3].basket).toBe(1);
  });

  it('stops after the first bad action, keeping the frame after it', () => {
    const r = replay(setup, [
      { t: 'move', x: 0 },
      { t: 'move', x: 1 },
      { t: 'pick', x: 1, ok: false },
      { t: 'move', x: 2 },
    ]);
    expect(r.stopAt).toBe(2);
    expect(r.events).toHaveLength(3);
    expect(r.frames).toHaveLength(4);
    expect(r.frames[3]).toEqual(r.frames[2]);
    expect(r.frames[3].x).toBe(1);
  });

  it('handles an empty log', () => {
    const r = replay(setup, []);
    expect(r.frames).toHaveLength(1);
    expect(r.events).toEqual([]);
    expect(r.stopAt).toBeNull();
  });
});

describe('stepMs', () => {
  it.each([
    [{ speed: 1, count: 0 }, 300],
    [{ speed: 1, count: 40 }, 300],
    [{ speed: 2, count: 10 }, 150],
    [{ speed: 1, count: 41 }, 75],
    [{ speed: 2, count: 41 }, 75],
    [{ speed: 1, count: 500 }, 75],
    [{}, 300],
    [{ speed: 1, count: 5, reducedMotion: true }, 300],
    [{ speed: 2, count: 5, reducedMotion: true }, 150],
    [{ speed: 2, count: 99, reducedMotion: true }, 75],
  ])('%j -> %i ms', (opts, ms) => {
    expect(stepMs(opts)).toBe(ms);
  });

  it('works with no argument', () => {
    expect(stepMs()).toBe(300);
  });
});

describe('sceneKind', () => {
  it('maps the world name', () => {
    expect(sceneKind({ world: 'gerai' })).toBe('gerai');
    expect(sceneKind({ world: 'dusun' })).toBe('dusun');
    expect(sceneKind({ world: 'pasar' })).toBe('pasar');
  });

  it('matches the real levels', () => {
    expect(sceneKind(levels[1])).toBe('gerai');
    expect(sceneKind(levels[8])).toBe('dusun');
    expect(sceneKind(levels[16])).toBe('pasar');
  });
});

describe('signLines', () => {
  it('splits lines and drops the trailing newline', () => {
    expect(signLines('Hello\nWorld\n')).toEqual(['Hello', 'World']);
  });

  it('drops all trailing empty lines but keeps inner blanks', () => {
    expect(signLines('a\n\nb\n\n\n')).toEqual(['a', '', 'b']);
  });

  it('keeps the last 3 lines', () => {
    expect(signLines('1\n2\n3\n4\n5\n')).toEqual(['3', '4', '5']);
  });

  it('honours max', () => {
    expect(signLines('1\n2\n3\n4\n', 2)).toEqual(['3', '4']);
  });

  it('cuts long lines to 28 characters with an ellipsis', () => {
    const [line] = signLines('x'.repeat(40));
    expect(line).toHaveLength(28);
    expect(line.endsWith('…')).toBe(true);
    expect(signLines('y'.repeat(28))).toEqual(['y'.repeat(28)]);
  });

  it('trims trailing whitespace', () => {
    expect(signLines('hi   \nthere\t\n')).toEqual(['hi', 'there']);
  });

  it('returns nothing for empty output', () => {
    expect(signLines('')).toEqual([]);
    expect(signLines('\n\n')).toEqual([]);
    expect(signLines(undefined)).toEqual([]);
  });
});

describe('formatPyValue', () => {
  it.each([
    ['Teh Tarik', 'str', '"Teh Tarik"'],
    ['', 'str', '""'],
    [true, 'bool', 'True'],
    [false, 'bool', 'False'],
    [7, 'int', '7'],
    [-3, 'int', '-3'],
    [1.5, 'float', '1.5'],
    [3, 'float', '3.0'],
    [-2, 'float', '-2.0'],
    [0.1 + 0.2, 'float', '0.30000000000000004'],
    [null, 'NoneType', 'None'],
    [[1, 2], 'list', '1,2'],
  ])('%j (%s) -> %s', (value, type, text) => {
    expect(formatPyValue(value, type)).toBe(text);
  });
});

describe('menuItems', () => {
  const vars = {
    price: 3,
    name: 'Nasi Lemak',
    cheap: true,
    items: [1, 2],
    nothing: null,
    tea: 1.5,
    qty: 2,
    extra: 9,
  };
  const types = {
    price: 'float',
    name: 'str',
    cheap: 'bool',
    items: 'list',
    nothing: 'NoneType',
    tea: 'float',
    qty: 'int',
    extra: 'int',
  };

  it('keeps the assignment order and only simple types', () => {
    expect(menuItems({ a: 1, b: [1], c: 'x', d: null }, { a: 'int', b: 'list', c: 'str', d: 'NoneType' })).toEqual([
      { name: 'a', text: '1' },
      { name: 'c', text: '"x"' },
    ]);
  });

  it('formats values like Python', () => {
    expect(menuItems(vars, types).slice(0, 3)).toEqual([
      { name: 'price', text: '3.0' },
      { name: 'name', text: '"Nasi Lemak"' },
      { name: 'cheap', text: 'True' },
    ]);
  });

  it('shows at most 6 by default, or max', () => {
    expect(menuItems(vars, types)).toHaveLength(6);
    expect(menuItems(vars, types, 2)).toHaveLength(2);
  });

  it('cuts long text to 18 characters with an ellipsis', () => {
    const [item] = menuItems({ s: 'a very long menu text here' }, { s: 'str' });
    expect(item.text).toHaveLength(18);
    expect(item.text.endsWith('…')).toBe(true);
  });

  it('skips variables with an unknown type', () => {
    expect(menuItems({ a: 1 }, {})).toEqual([]);
    expect(menuItems(undefined, undefined)).toEqual([]);
  });
});

describe('sceneSummary', () => {
  it('summarises the world without language', () => {
    let w = initialWorld(setup);
    for (const a of [
      { t: 'move', x: 0 },
      { t: 'pick', x: 0, ok: true },
      { t: 'customer', money: 10 },
      { t: 'serve', item: 'x', qty: 1, ok: true },
      { t: 'serve', item: 'x', qty: 1, ok: false },
      { t: 'change', amount: 1 },
    ]) {
      w = applyAction(w, a).world;
    }
    expect(sceneSummary(w, 'pasar')).toMatchObject({
      x: 0,
      trees: [
        { state: 'ripe', picked: true, thrown: false },
        { state: 'raw', picked: false, thrown: false },
        { state: 'rotten', picked: false, thrown: false },
      ],
      basket: 1,
      compost: 0,
      customers: 1,
      served: 1,
      change: 1,
    });
  });
});

describe('real runs through robo.py', () => {
  let py;
  beforeAll(async () => {
    py = await loadPyodide();
    prepare(py);
  });

  const run = (level, code) =>
    runScenarios(py, { code, api: level.api, scenarios: level.scenarios });
  const setupOf = (level, result) => level.scenarios.find((s) => s.id === result.scenario).setup;

  for (const id of [8, 12, 14, 16]) {
    it(`level ${id}: the last frame of every scenario agrees with finalState`, () => {
      const level = levels[id];
      const results = run(level, level.solution);
      expect(results.length).toBeGreaterThan(0);
      for (const result of results) {
        expect(result.ok, `${id}/${result.scenario}`).toBe(true);
        const { frames, stopAt } = replay(setupOf(level, result), result.actions);
        const last = frames[frames.length - 1];
        const fs = result.finalState;
        expect(stopAt).toBeNull();
        expect(frames).toHaveLength(result.actions.length + 1);
        expect(last.x).toBe(fs.robot.x);
        expect(last.trees.map((t) => t.picked)).toEqual(fs.trees.map((t) => t.picked));
        expect(last.trees.map((t) => t.thrown)).toEqual(fs.trees.map((t) => t.thrown));
        expect(last.basket).toBe(fs.basket.length);
      }
    });
  }

  it('level 8: pick() on the unripe tree stops at action 0', () => {
    const level = levels[8];
    const result = run(level, 'pick()\n').find((r) => r.scenario === 'unripe');
    const { frames, stopAt } = replay(setupOf(level, result), result.actions);
    expect(stopAt).toBe(0);
    expect(frames[frames.length - 1].basket).toBe(0);
  });

  it('level 12: wrong samples that pick an unripe durian stop at the first bad pick', () => {
    const level = levels[12];
    const samples = level.wrongSamples.filter((s) => s.expectFail === 'bad_pick');
    expect(samples.length).toBeGreaterThan(0);
    for (const sample of samples) {
      for (const result of run(level, sample.code)) {
        const firstBad = result.actions.findIndex((a) => a.t === 'pick' && !a.ok);
        const { frames, events, stopAt } = replay(setupOf(level, result), result.actions);
        if (firstBad < 0) {
          expect(stopAt).toBeNull();
          continue;
        }
        expect(stopAt).toBe(firstBad);
        expect(events).toHaveLength(stopAt + 1);
        expect(frames).toHaveLength(stopAt + 2);
        expect(frames[stopAt + 1]).toEqual(frames[stopAt]);
      }
    }
  });

  it('level 16: customers and serves match the log', () => {
    const level = levels[16];
    for (const result of run(level, level.solution)) {
      const { frames, stopAt } = replay(setupOf(level, result), result.actions);
      const last = frames[frames.length - 1];
      expect(stopAt).toBeNull();
      expect(last.customersSeen).toBe(result.actions.filter((a) => a.t === 'customer').length);
      expect(last.served.length).toBe(result.actions.filter((a) => a.t === 'serve').length);
      expect(last.customersSeen).toBeGreaterThan(0);
    }
  });

  it('level 7: changeGiven equals the change amounts', () => {
    const level = levels[7];
    for (const result of run(level, level.solution)) {
      const { frames, stopAt } = replay(setupOf(level, result), result.actions);
      const last = frames[frames.length - 1];
      expect(stopAt).toBeNull();
      expect(last.changeGiven).toEqual(
        result.actions.filter((a) => a.t === 'change').map((a) => a.amount),
      );
      expect(last.changeGiven.length).toBeGreaterThan(0);
    }
  });

  it('level 14: printed text is in stdout, not in the actions', () => {
    const level = levels[14];
    const [result] = run(level, level.solution);
    expect(result.actions.some((a) => a.t === 'print')).toBe(false);
    expect(signLines(result.stdout)).toEqual(['Tank empty!']);
  });
});

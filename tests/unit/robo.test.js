// Unit tests for src/runner/robo.py, run through the real Pyodide in Node.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';

let py;

beforeAll(async () => {
  py = await loadPyodide();
  py.globals.set('ROBO_SRC', readFileSync('src/runner/robo.py', 'utf8'));
  py.runPython(`
import sys, types
_m = types.ModuleType("robo")
exec(compile(ROBO_SRC, "robo.py", "exec"), _m.__dict__)
sys.modules["robo"] = _m
`);
});

/**
 * Run student code against a setup. Returns {actions, error, state, names, out}.
 * `error` is the GameError key or the exception type name (null if none).
 */
function run(code, setup, api) {
  py.globals.set('CODE', code);
  py.globals.set('SETUP', JSON.stringify(setup));
  py.globals.set('API', JSON.stringify(api ?? ['move', 'check', 'is_ripe', 'pick', 'wait', 'throw', 'water', 'tank_level', 'next_customer', 'serve', 'give_change', 'print']));
  const res = py.runPython(`
import json, io, contextlib, robo
g = {"__builtins__": __builtins__, **robo.reset(json.loads(SETUP), json.loads(API))}
_names = sorted(k for k in g if k != "__builtins__")
_out = io.StringIO()
_err = None
try:
    with contextlib.redirect_stdout(_out):
        exec(compile(CODE, "main.py", "exec"), g)
except robo.GameError as e:
    _err = e.key
except Exception as e:
    _err = type(e).__name__
json.dumps({"actions": robo.get_actions(), "error": _err, "state": robo.get_state(), "names": _names, "out": _out.getvalue()})
`);
  return JSON.parse(res);
}

const row = (...trees) => ({ trees, start: 0 });

describe('robo.py', () => {
  it('exposes the contract constants', () => {
    const r = JSON.parse(py.runPython(`
import json, robo
json.dumps({"max": robo.MAX_ACTIONS, "prices": robo.PRICES, "fns": list(robo.GAME_FUNCTIONS),
  "keys": [robo.GameError.key, robo.RowEnd.key, robo.NotAtTree.key, robo.ActionLimit.key],
  "sub": [issubclass(c, robo.GameError) for c in (robo.RowEnd, robo.NotAtTree, robo.ActionLimit)]})
`));
    expect(r.max).toBe(500);
    expect(r.prices).toEqual({ 'nasi lemak': 3, 'teh tarik': 1.5, durian: 15 });
    expect(r.fns).toHaveLength(11);
    expect(r.keys).toEqual(['GameError', 'RowEnd', 'NotAtTree', 'ActionLimit']);
    expect(r.sub).toEqual([true, true, true]);
  });

  it('starts at tree 0 by default and at the gate with start -1', () => {
    expect(run('', { trees: ['ripe', 'raw'] }).state.robot.x).toBe(0);
    expect(run('', { trees: ['ripe', 'raw'], start: -1 }).state.robot.x).toBe(-1);
  });

  it('logs move with the x after moving', () => {
    const r = run('move()\nmove()', row('raw', 'raw', 'raw'));
    expect(r.actions).toEqual([{ t: 'move', x: 1 }, { t: 'move', x: 2 }]);
    expect(r.state.robot.x).toBe(2);
  });

  it('logs check with the result and returns it', () => {
    const r = run('a = check()\nprint(a)', row('raw'));
    expect(r.actions).toEqual([{ t: 'check', x: 0, result: 'raw' }]);
    expect(r.out.trim()).toBe('raw');
  });

  it('is_ripe logs exactly one check action', () => {
    const r = run('print(is_ripe())', row('ripe'));
    expect(r.actions).toEqual([{ t: 'check', x: 0, result: 'ripe' }]);
    expect(r.out.trim()).toBe('True');
  });

  it('pick logs ok true for a ripe tree and false otherwise', () => {
    const r = run('pick()\nmove()\npick()\nmove()\npick()', row('ripe', 'raw', 'rotten'));
    expect(r.actions.filter((a) => a.t === 'pick')).toEqual([
      { t: 'pick', x: 0, ok: true },
      { t: 'pick', x: 1, ok: false },
      { t: 'pick', x: 2, ok: false },
    ]);
    expect(r.state.basket).toEqual([0]);
    expect(r.state.trees[0].picked).toBe(true);
  });

  it('picking the same tree twice only succeeds once', () => {
    const r = run('pick()\npick()', row('ripe'));
    expect(r.actions.map((a) => a.ok)).toEqual([true, false]);
    expect(r.state.basket).toEqual([0]);
  });

  it('throw logs ok true only for a rotten tree, once', () => {
    const r = run('throw()\nthrow()\nmove()\nthrow()', row('rotten', 'ripe'));
    expect(r.actions.filter((a) => a.t === 'throw').map((a) => a.ok)).toEqual([true, false, false]);
    expect(r.state.trees[0].thrown).toBe(true);
  });

  it('wait and water log with x', () => {
    const r = run('wait()\nwater()', row('raw'));
    expect(r.actions).toEqual([{ t: 'wait', x: 0 }, { t: 'water', x: 0 }]);
  });

  it('check returns "empty" and is_ripe is False after pick', () => {
    const r = run('pick()\nprint(check())\nprint(is_ripe())', row('ripe'));
    expect(r.out.split('\n').slice(0, 2)).toEqual(['empty', 'False']);
    expect(r.actions[1]).toEqual({ t: 'check', x: 0, result: 'empty' });
  });

  it('check returns "empty" after throw', () => {
    const r = run('throw()\nprint(check())', row('rotten'));
    expect(r.out.trim()).toBe('empty');
  });

  it('move raises RowEnd after 4 moves from start 0 on a 5-tree row', () => {
    const r = run('while True:\n    move()', row('raw', 'raw', 'raw', 'raw', 'raw'));
    expect(r.error).toBe('RowEnd');
    expect(r.actions).toHaveLength(4);
    expect(r.state.robot.x).toBe(4);
  });

  it('move raises RowEnd after 5 moves from the gate', () => {
    const r = run('while True:\n    move()', { trees: ['raw', 'raw', 'raw', 'raw', 'raw'], start: -1 });
    expect(r.error).toBe('RowEnd');
    expect(r.actions).toHaveLength(5);
  });

  it('RowEnd has the friendly message', () => {
    py.globals.set('SETUP', JSON.stringify(row('raw')));
    const msg = py.runPython(`
import json, robo
g = robo.reset(json.loads(SETUP), ["move"])
try:
    g["move"]()
except robo.RowEnd as e:
    m = str(e)
m
`);
    expect(msg).toBe("Robo can't walk past the last tree. If you're using a loop, check that it stops.");
  });

  it('tree actions at the gate raise NotAtTree and log nothing', () => {
    for (const call of ['check()', 'is_ripe()', 'pick()', 'wait()', 'throw()', 'water()']) {
      const r = run(call, { trees: ['ripe'], start: -1 });
      expect(r.error, call).toBe('NotAtTree');
      expect(r.actions, call).toEqual([]);
    }
  });

  it('NotAtTree on an empty row', () => {
    expect(run('pick()', { trees: [] }).error).toBe('NotAtTree');
  });

  it('after leaving the gate tree actions work', () => {
    const r = run('move()\npick()', { trees: ['ripe'], start: -1 });
    expect(r.error).toBeNull();
    expect(r.actions).toEqual([{ t: 'move', x: 0 }, { t: 'pick', x: 0, ok: true }]);
  });

  it('tank_level returns the tank and is not logged', () => {
    const r = run('print(tank_level())', { trees: ['raw'], tank: 7 });
    expect(r.out.trim()).toBe('7');
    expect(r.actions).toEqual([]);
    expect(run('print(tank_level())', { trees: ['raw'] }).out.trim()).toBe('0');
  });

  it('print is not an action', () => {
    expect(run('print("hi")', row('raw')).actions).toEqual([]);
  });

  it('next_customer pops the queue in order and returns 0 when empty', () => {
    const r = run('a = next_customer()\nb = next_customer()\nc = next_customer()\nprint(a, b, c)', { customers: [5, 20] });
    expect(r.out.trim()).toBe('5 20 0');
    expect(r.actions).toEqual([
      { t: 'customer', money: 5 },
      { t: 'customer', money: 20 },
      { t: 'customer', money: 0 },
    ]);
    expect(r.state.queue).toEqual([]);
    expect(r.state.lastMoney).toBe(0);
  });

  it('state reports the remaining queue and lastMoney', () => {
    const r = run('next_customer()', { customers: [5, 20, 8] });
    expect(r.state.queue).toEqual([20, 8]);
    expect(r.state.lastMoney).toBe(5);
    expect(run('', { customers: [5] }).state.lastMoney).toBeNull();
  });

  it('serve is ok when the customer has enough money', () => {
    const r = run('next_customer()\nserve("durian")', { customers: [20] });
    expect(r.actions[1]).toEqual({ t: 'serve', item: 'durian', qty: 1, ok: true });
  });

  it('serve is bad when the customer has too little money', () => {
    const r = run('next_customer()\nserve("durian")', { customers: [10] });
    expect(r.actions[1].ok).toBe(false);
  });

  it('serve uses qty, ignores case, and unknown items cost 0', () => {
    const r = run('next_customer()\nserve("Nasi Lemak", 3)\nserve("teh tarik", 2)\nserve("mystery")', { customers: [9] });
    expect(r.actions.slice(1).map((a) => [a.item, a.qty, a.ok])).toEqual([
      ['Nasi Lemak', 3, true],
      ['teh tarik', 2, true],
      ['mystery', 1, true],
    ]);
    expect(run('next_customer()\nserve("nasi lemak", 4)', { customers: [9] }).actions[1].ok).toBe(false);
  });

  it('serve before any customer is not ok', () => {
    expect(run('serve("nasi lemak")', { customers: [10] }).actions[0].ok).toBe(false);
  });

  it('give_change logs the amount', () => {
    const r = run('give_change(2.5)\ngive_change(0)', {});
    expect(r.actions).toEqual([{ t: 'change', amount: 2.5 }, { t: 'change', amount: 0 }]);
  });

  it('allows exactly 500 actions, then raises ActionLimit', () => {
    const r = run('while True:\n    wait()', row('raw'));
    expect(r.error).toBe('ActionLimit');
    expect(r.actions).toHaveLength(500);
  });

  it('exactly 500 actions in a finite loop is not an error', () => {
    const r = run('for i in range(500):\n    wait()', row('raw'));
    expect(r.error).toBeNull();
    expect(r.actions).toHaveLength(500);
    expect(run('for i in range(501):\n    wait()', row('raw')).error).toBe('ActionLimit');
  });

  it('reset clears state between runs', () => {
    const first = run('pick()\nmove()', { trees: ['ripe', 'raw'], tank: 3, customers: [4] });
    expect(first.actions).toHaveLength(2);
    const second = run('', { trees: ['ripe'] });
    expect(second.actions).toEqual([]);
    expect(second.state).toEqual({
      robot: { x: 0 },
      trees: [{ state: 'ripe', picked: false, thrown: false }],
      basket: [],
      tank: 0,
      queue: [],
      lastMoney: null,
    });
  });

  it('reset returns only the allowed game functions', () => {
    const r = run('', row('raw'), ['move', 'pick', 'print', 'type', 'len']);
    expect(r.names).toEqual(['move', 'pick']);
    expect(run('', row('raw'), []).names).toEqual([]);
  });

  it('a function that is not allowed is a NameError', () => {
    expect(run('pick()', row('ripe'), ['move']).error).toBe('NameError');
  });

  it('wrong argument counts give a normal TypeError and keep the module usable', () => {
    expect(run('move(1)', row('raw', 'raw')).error).toBe('TypeError');
    expect(run('give_change()', {}).error).toBe('TypeError');
    expect(run('move()', row('raw', 'raw')).error).toBeNull();
  });

  it('student errors keep the actions logged so far', () => {
    const r = run('move()\n1/0', row('raw', 'raw'));
    expect(r.error).toBe('ZeroDivisionError');
    expect(r.actions).toEqual([{ t: 'move', x: 1 }]);
  });
});

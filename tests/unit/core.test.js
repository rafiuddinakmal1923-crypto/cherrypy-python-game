// Execution core (src/runner/core.js + harness.py) through the real Pyodide in Node.
// Sandbox tests use a tiny fake robo source; the last block uses the real robo.py.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';
import { prepare, runScenarios, failedResults } from '../../src/runner/core.js';

const FAKE_ROBO = `
class GameError(Exception):
    key = "GameError"
class RowEnd(GameError):
    key = "RowEnd"
class NotAtTree(GameError):
    key = "NotAtTree"
class ActionLimit(GameError):
    key = "ActionLimit"

_log = []
_x = [0]

def _move():
    _x[0] += 1
    _log.append({"t": "move", "x": _x[0]})

def _bump():
    raise RowEnd("Robo can't walk past the last tree.")

_FUNCS = {"move": _move, "bump": _bump}

def reset(setup, allowed_api):
    _log.clear()
    _x[0] = setup.get("start", 0)
    return {k: v for k, v in _FUNCS.items() if k in allowed_api}

def get_actions():
    return [dict(a) for a in _log]

def get_state():
    return {"robot": {"x": _x[0]}, "odd": float("nan")}
`;

const one = [{ id: 'only', setup: {} }];

describe('core with a fake robo', () => {
  let py;
  const run = (code, { api = ['print', 'move', 'bump'], scenarios = one } = {}) =>
    runScenarios(py, { code, api, scenarios });

  beforeAll(async () => {
    py = await loadPyodide();
    prepare(py, { roboSource: FAKE_ROBO });
  });

  it('returns one result per scenario in the SDD 5.2 shape', () => {
    const rs = run('move()\nprint("hi")', {
      scenarios: [{ id: 'a', setup: { start: 0 } }, { id: 'b', setup: { start: 5 } }],
    });
    expect(rs.map((r) => r.scenario)).toEqual(['a', 'b']);
    for (const r of rs) {
      expect(Object.keys(r).sort()).toEqual(
        ['actions', 'durationMs', 'error', 'finalState', 'ok', 'scenario', 'stdout', 'varTypes', 'vars'],
      );
      expect(r.ok).toBe(true);
      expect(r.error).toBeNull();
      expect(typeof r.durationMs).toBe('number');
    }
    expect(rs[0].actions).toEqual([{ t: 'move', x: 1 }]);
    expect(rs[1].actions).toEqual([{ t: 'move', x: 6 }]);
    expect(rs[1].finalState.robot).toEqual({ x: 6 });
    expect(rs[0].finalState.odd).toBeNull(); // NaN can't travel as JSON
  });

  it('captures stdout separately for each scenario', () => {
    const rs = run('print("x is", 1)\nprint(2.5)', {
      scenarios: [{ id: 'a', setup: {} }, { id: 'b', setup: {} }],
    });
    expect(rs[0].stdout).toBe('x is 1\n2.5\n');
    expect(rs[1].stdout).toBe('x is 1\n2.5\n');
  });

  it('caps very long output but keeps running', () => {
    const [r] = run('for i in range(20000):\n    print("0123456789")\ndone = True');
    expect(r.stdout.length).toBe(64 * 1024);
    expect(r.vars.done).toBe(true);
  });

  it('gives each scenario and each run fresh globals', () => {
    const code = 'try:\n    seen = counter\nexcept NameError:\n    seen = -1\ncounter = 1';
    const rs = run(code, { scenarios: [{ id: 'a', setup: {} }, { id: 'b', setup: {} }] });
    expect(rs[0].vars).toEqual({ seen: -1, counter: 1 });
    expect(rs[1].vars).toEqual({ seen: -1, counter: 1 });
    expect(run(code)[0].vars.seen).toBe(-1);
    expect(run('print(counter)')[0].error.type).toBe('NameError');
  });

  it('only gives the code the level API', () => {
    const [r] = run('move()', { api: ['print'] });
    expect(r.ok).toBe(false);
    expect(r.error.type).toBe('NameError');
    expect(r.error.message).toBe("name 'move' is not defined");
    expect(r.error.line).toBe(1);
  });

  it('does not change the real builtins', () => {
    run('__builtins__["len"] = None\n__builtins__["input"] = None');
    expect(run('n = len("abc")')[0].vars.n).toBe(3);
    expect(run('input()')[0].error.type).toBe('InputNotSupported');
    expect(py.runPython('import builtins; builtins.input.__module__')).toBe('builtins');
  });

  it('reports a SyntaxError with line and column', () => {
    const [r] = run('if True\n    pass');
    expect(r.ok).toBe(false);
    expect(r.error.type).toBe('SyntaxError');
    expect(r.error.message).toBe("expected ':'");
    expect(r.error.line).toBe(1);
    expect(r.error.col).toBeGreaterThan(0);
    expect(r.error.raw).toContain('main.py');
    expect(r.error.raw).toMatch(/SyntaxError: expected ':'$/);
  });

  it('reports an IndentationError as its own type', () => {
    const [r] = run('x = 1\n  y = 2');
    expect(r.error).toMatchObject({ type: 'IndentationError', message: 'unexpected indent', line: 2 });
  });

  it('reports the line of a runtime error and keeps earlier variables', () => {
    const [r] = run('price = 3\nqty = 2\ntotal = price * qtty\n');
    expect(r.error).toMatchObject({ type: 'NameError', message: "name 'qtty' is not defined", line: 3 });
    expect(r.error.col).toBe(17); // 1-based, start of `qtty`
    expect(r.vars).toEqual({ price: 3, qty: 2 });
  });

  it('uses the deepest main.py line for errors inside functions', () => {
    const [r] = run('def half(n):\n    return n / 0\n\nhalf(4)');
    expect(r.error).toMatchObject({ type: 'ZeroDivisionError', line: 2 });
  });

  it('keeps harness and Pyodide internals out of the traceback', () => {
    for (const code of ['x = 1 / 0', 'bump()', 'input("Name? ")', 'import js']) {
      const [r] = run(code);
      expect(r.error.raw, code).toMatch(/^Traceback \(most recent call last\):\n {2}File "main\.py", line 1/);
      expect(r.error.raw, code).not.toMatch(/harness|_robo_harness|robo\.py|pyodide|<exec>|_pyodide/);
    }
  });

  it('uses the GameError key as the type', () => {
    const [r] = run('print("go")\nbump()');
    expect(r.error).toMatchObject({ type: 'RowEnd', message: "Robo can't walk past the last tree.", line: 2 });
    expect(r.error.raw).toMatch(/RowEnd: Robo can't walk past the last tree\.$/);
    expect(r.stdout).toBe('go\n');
  });

  it('makes input() raise InputNotSupported', () => {
    const [r] = run('name = input("Name? ")');
    expect(r.ok).toBe(false);
    expect(r.error).toMatchObject({ type: 'InputNotSupported', line: 1 });
    expect(r.error.message).toMatch(/input\(\)/);
  });

  it('never waits for keyboard input through sys.stdin', () => {
    const [r] = run('import sys\nline = sys.stdin.readline()');
    expect(r.ok).toBe(false);
    expect(r.error.line).toBe(2);
  });

  it('blocks js and pyodide imports with a friendly message', () => {
    const blocked = ['import js', 'import pyodide', 'from pyodide.ffi import to_js', 'import pyodide_js',
      'import _pyodide', 'from js import document', 'import pyodide.http'];
    for (const code of blocked) {
      const [r] = run(code);
      expect(r.error, code).toMatchObject({
        type: 'ImportError', message: "That module isn't available in this game.", line: 1,
      });
    }
  });

  it('still allows normal standard-library imports', () => {
    const [r] = run('import math\nfrom random import randint\nroot = math.sqrt(16)\nn = randint(1, 1)');
    expect(r.ok).toBe(true);
    expect(r.vars).toEqual({ root: 4, n: 1 });
  });

  it('snapshots only simple top-level variables', () => {
    const code = [
      'count = 3', 'price = 2.5', 'name = "Pak Abu"', 'ready = True', 'done = False',
      '_secret = 1', 'items = [1, 2]', 'def helper():\n    inner = 5', 'import math',
      'move = 7', 'bad = float("inf")', 'nan = float("nan")', 'big = 10 ** 30',
    ].join('\n');
    const [r] = run(code);
    expect(r.ok).toBe(true);
    expect(r.vars).toEqual({ count: 3, price: 2.5, name: 'Pak Abu', ready: true, done: false, big: 1e30 });
    expect(typeof r.vars.ready).toBe('boolean');
    expect(Number.isInteger(r.vars.count)).toBe(true);
    // JSON loses 3 vs 3.0, so the Python type travels separately (var_type rule).
    expect(r.varTypes).toEqual({ count: 'int', price: 'float', name: 'str', ready: 'bool', done: 'bool', big: 'int' });
    expect(run('whole = 3.0')[0].varTypes).toEqual({ whole: 'float' });
  });

  it('catches exit() instead of stopping Python', () => {
    const [r] = run('print("bye")\nexit()');
    expect(r.error.type).toBe('SystemExit');
    expect(r.stdout).toBe('bye\n');
    expect(run('ok = 1')[0].ok).toBe(true);
  });

  it('turns deep recursion into a RecursionError', () => {
    const [r] = run('def f(n):\n    return f(n + 1)\nf(0)');
    expect(r.error).toMatchObject({ type: 'RecursionError', line: 2 });
    expect(r.error.raw.length).toBeLessThan(2000); // repeated frames are folded
  });

  it('keeps compile warnings out of the output', () => {
    const [r] = run('x = 5\nif x is 5:\n    print("five")');
    expect(r.stdout).toBe('five\n');
  });

  it('failedResults builds one result per scenario', () => {
    const rs = failedResults([{ id: 'a' }, { id: 'b' }], { type: 'InternalError', message: 'boom' });
    expect(rs).toHaveLength(2);
    expect(rs[1]).toEqual({
      scenario: 'b', ok: false, stdout: '', actions: [], vars: {}, varTypes: {}, finalState: null,
      error: { type: 'InternalError', message: 'boom' }, durationMs: 0,
    });
  });
});

describe('core with the real robo.py', () => {
  let py;
  const level = (file) => JSON.parse(readFileSync(`levels/${file}`, 'utf8'));

  beforeAll(async () => {
    py = await loadPyodide();
    prepare(py); // default source: src/runner/robo.py
  });

  it('while True: move() on a 5-tree row stops at once with RowEnd', () => {
    const [r] = runScenarios(py, {
      code: 'while True:\n    move()',
      api: ['print', 'move'],
      scenarios: [{ id: 'row', setup: { trees: ['raw', 'raw', 'raw', 'raw', 'raw'], start: 0 } }],
    });
    expect(r.error).toMatchObject({ type: 'RowEnd', line: 2 });
    expect(r.actions).toHaveLength(4);
    expect(r.finalState.robot.x).toBe(4);
    expect(r.durationMs).toBeLessThan(1000);
  });

  it('while True: wait() at a tree stops with ActionLimit', () => {
    const [r] = runScenarios(py, {
      code: 'while True:\n    wait()',
      api: ['print', 'wait'],
      scenarios: [{ id: 'tree', setup: { trees: ['raw'], start: 0 } }],
    });
    expect(r.error).toMatchObject({ type: 'ActionLimit', line: 2 });
    expect(r.actions).toHaveLength(500);
  });

  it('does not offer game functions outside the level API', () => {
    const [r] = runScenarios(py, { code: 'move()', api: ['print'], scenarios: [{ id: 's', setup: { trees: ['raw', 'raw'] } }] });
    expect(r.error.type).toBe('NameError');
  });

  it('level 8 solution picks only the ripe tree', () => {
    const lv = level('08-only-the-ripe-one.json');
    const rs = runScenarios(py, { code: lv.solution, api: lv.api, scenarios: lv.scenarios });
    const byId = Object.fromEntries(rs.map((r) => [r.scenario, r]));
    expect(rs.every((r) => r.ok)).toBe(true);
    expect(byId.ripe.actions).toEqual([{ t: 'check', x: 0, result: 'ripe' }, { t: 'pick', x: 0, ok: true }]);
    expect(byId.unripe.actions).toEqual([{ t: 'check', x: 0, result: 'raw' }]);
    expect(byId.ripe.finalState.basket).toHaveLength(1);
    expect(byId.unripe.finalState.basket).toHaveLength(0);
  });

  it('level 8 wrong sample picks the unripe tree', () => {
    const lv = level('08-only-the-ripe-one.json');
    const rs = runScenarios(py, { code: 'pick()\n', api: lv.api, scenarios: lv.scenarios });
    const unripe = rs.find((r) => r.scenario === 'unripe');
    expect(unripe.actions).toEqual([{ t: 'pick', x: 0, ok: false }]);
  });

  it('level 11 solution waters the whole row from the gate', () => {
    const lv = level('11-walk-the-row.json');
    const [r] = runScenarios(py, { code: lv.solution, api: lv.api, scenarios: lv.scenarios });
    expect(r.ok).toBe(true);
    expect(r.actions.filter((a) => a.t === 'water')).toHaveLength(5);
    expect(r.vars).toEqual({ i: 4 });
  });
});

describe('bare game command detection (harness.py)', () => {
  let py2;
  beforeAll(async () => {
    py2 = await loadPyodide();
    prepare(py2);
  });
  const run = (code, api) => runScenarios(py2, { code, api, scenarios: [{ id: 's', setup: { trees: ['ripe'], start: 0 } }] })[0];

  it('a bare command is an error with its line, and nothing runs', () => {
    const r = run('print("a")\npick', ['pick']);
    expect(r.ok).toBe(false);
    expect(r.error).toMatchObject({ type: 'BareFunction', message: 'pick', line: 2 });
    expect(r.stdout).toBe('');
    expect(r.actions).toEqual([]);
  });

  it('catches a command used as a condition or value', () => {
    expect(run('if is_ripe:\n    pick()', ['is_ripe', 'pick']).error).toMatchObject({ message: 'is_ripe', line: 1 });
    expect(run('x = tank_level\nprint(x)', ['tank_level']).error).toMatchObject({ message: 'tank_level', line: 1 });
    expect(run('print(is_ripe)', ['is_ripe']).error).toMatchObject({ type: 'BareFunction' });
  });

  it('reports the earliest one', () => {
    expect(run('wait\npick', ['wait', 'pick']).error).toMatchObject({ message: 'wait', line: 1 });
  });

  it('real calls and unrelated names are fine', () => {
    expect(run('pick()\nif is_ripe():\n    wait()', ['pick', 'is_ripe', 'wait']).error).toBeNull();
    expect(run('pick', ['move']).error).toMatchObject({ type: 'NameError' }); // not offered: a normal NameError
  });

  it('a name the student creates is their own', () => {
    expect(run('water = 5\nprint(water)', ['water']).error).toBeNull();
    expect(run('def wait2(check):\n    return check\nprint(wait2(1))', ['check']).error).toBeNull();
  });

  it('a syntax error still wins', () => {
    expect(run('pick(\n', ['pick']).error.type).toBe('SyntaxError');
  });
});

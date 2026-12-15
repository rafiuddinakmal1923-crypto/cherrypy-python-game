import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { evaluate, grade, starCount, mergeStars } from '../../src/checker/checker.js';

function res(scenario, over = {}) {
  return {
    scenario,
    ok: true,
    stdout: '',
    actions: [],
    vars: {},
    varTypes: {},
    finalState: { robot: { x: 0 }, trees: [], basket: [], tank: 0, queue: [], lastMoney: null },
    error: null,
    durationMs: 1,
    ...over,
  };
}

const level = {
  lineTarget: 2,
  scenarios: [{ id: 'a' }, { id: 'b' }],
  checks: [
    { rule: 'var_equals', name: 'x', value: 1, reason: 'x_wrong' },
    { rule: 'stdout_contains', text: 'hi', scenario: 'b', reason: 'no_hi' },
    { rule: 'var_equals', name: 'y', value: 2, reason: 'y_wrong' },
  ],
  bonus: { checks: [{ rule: 'stdout_contains', text: 'bonus', reason: 'no_bonus' }] },
};
const good = (id, over = {}) => res(id, { vars: { x: 1, y: 2 }, stdout: 'hi bonus', ...over });

describe('evaluate', () => {
  it('passes when every check passes', () => {
    expect(evaluate(level, [good('a'), good('b')], 'x = 1', level.checks)).toEqual({
      passed: true, reason: null, scenarioId: null, error: null,
    });
  });

  it('an error in the second scenario wins over a failing check in the first', () => {
    const err = { type: 'NameError', message: 'x', line: 1, col: 0, raw: '' };
    const out = evaluate(level, [res('a'), good('b', { error: err })], '', level.checks);
    expect(out).toEqual({ passed: false, reason: 'NameError', scenarioId: 'b', error: err });
  });

  it('a game error key is used as the reason', () => {
    const err = { type: 'RowEnd', message: 'm', line: 2, col: 0, raw: '' };
    const out = evaluate(level, [good('a', { error: err }), good('b')], '', level.checks);
    expect(out.reason).toBe('RowEnd');
    expect(out.scenarioId).toBe('a');
  });

  it('a missing scenario result is an InternalError', () => {
    const out = evaluate(level, [good('a')], '', level.checks);
    expect(out.passed).toBe(false);
    expect(out.reason).toBe('InternalError');
    expect(out.scenarioId).toBe('b');
    expect(out.error).toEqual({ type: 'InternalError', message: 'No result for scenario' });
  });

  it('no results at all reports the first scenario', () => {
    expect(evaluate(level, [], '', level.checks).scenarioId).toBe('a');
  });

  it('checks scoped by scenario only run against that scenario', () => {
    // only scenario "a" lacks "hi": the scoped check must not look at it
    const out = evaluate(level, [good('a', { stdout: '' }), good('b')], '', level.checks);
    expect(out.passed).toBe(true);
    // and it fails against "b"
    const out2 = evaluate(level, [good('a'), good('b', { stdout: '' })], '', level.checks);
    expect(out2).toMatchObject({ passed: false, reason: 'no_hi', scenarioId: 'b' });
  });

  it('the first failing check in listed order wins', () => {
    const r = [good('a', { vars: { x: 0, y: 0 } }), good('b')];
    expect(evaluate(level, r, '', level.checks).reason).toBe('x_wrong');
    const reversed = [...level.checks].reverse();
    expect(evaluate(level, r, '', reversed).reason).toBe('y_wrong');
  });

  it('for one check the first failing scenario in level order is reported', () => {
    const r = [good('a', { vars: { x: 0, y: 2 } }), good('b', { vars: { x: 0, y: 2 } })];
    expect(evaluate(level, r, '', level.checks).scenarioId).toBe('a');
  });

  it('follows level.scenarios order even when results are shuffled', () => {
    const r = [good('b', { vars: { x: 0, y: 2 } }), good('a', { vars: { x: 0, y: 2 } })];
    expect(evaluate(level, r, '', level.checks)).toMatchObject({ reason: 'x_wrong', scenarioId: 'a' });
    const err = { type: 'ZeroDivisionError', message: '', line: 1, col: 0, raw: '' };
    const r2 = [good('b', { error: { ...err, type: 'TypeError' } }), good('a', { error: err })];
    expect(evaluate(level, r2, '', level.checks)).toMatchObject({ reason: 'ZeroDivisionError', scenarioId: 'a' });
  });

  it('uses the checks it is given (no checks = pass)', () => {
    expect(evaluate(level, [res('a'), res('b')], '', []).passed).toBe(true);
  });
});

describe('grade', () => {
  const results = [good('a'), good('b')];

  it('earns all three stars when short and bonus pass', () => {
    const g = grade(level, 'x = 1\ny = 2', results);
    expect(g).toMatchObject({ passed: true, short: true, bonus: true, lines: 2 });
    expect(g.feedback.passed).toBe(true);
  });

  it('passes but too long: short false, bonus still true', () => {
    const g = grade(level, 'x = 1\ny = 2\nz = 3', results);
    expect(g).toMatchObject({ passed: true, short: false, bonus: true, lines: 3 });
  });

  it('passes without the bonus output: bonus false, short true', () => {
    const g = grade(level, 'x = 1', [good('a', { stdout: 'hi' }), good('b', { stdout: 'hi' })]);
    expect(g).toMatchObject({ passed: true, short: true, bonus: false });
  });

  it('comments and blank lines do not count towards short', () => {
    const g = grade(level, '# a\n\nx = 1\n# b\ny = 2\n', results);
    expect(g.short).toBe(true);
    expect(g.lines).toBe(2);
  });

  it('a failing run earns nothing even with short code', () => {
    const g = grade(level, 'x = 1', [good('a', { vars: {} }), good('b')]);
    expect(g).toMatchObject({ passed: false, short: false, bonus: false });
    expect(g.feedback).toMatchObject({ passed: false, reason: 'x_wrong', scenarioId: 'a' });
  });

  it('an error earns nothing and is returned as feedback', () => {
    const err = { type: 'SyntaxError', message: 'm', line: 1, col: 1, raw: '' };
    const g = grade(level, 'x', [good('a', { error: err }), good('b')]);
    expect(g.passed).toBe(false);
    expect(g.feedback.error).toBe(err);
  });

  it('tolerates a level without bonus', () => {
    const lv = { ...level, bonus: undefined };
    expect(grade(lv, 'x = 1', results)).toMatchObject({ passed: true, bonus: true });
  });
});

describe('starCount', () => {
  it('counts the true stars', () => {
    expect(starCount({ passed: true, short: true, bonus: true })).toBe(3);
    expect(starCount({ passed: true, short: false, bonus: true })).toBe(2);
    expect(starCount({ passed: false, short: false, bonus: false })).toBe(0);
    expect(starCount(undefined)).toBe(0);
  });
});

describe('mergeStars', () => {
  it('keeps stars once earned', () => {
    expect(
      mergeStars({ passed: true, short: true, bonus: false }, { passed: true, short: false, bonus: true }),
    ).toEqual({ passed: true, short: true, bonus: true });
  });
  it('a worse run does not remove stars', () => {
    expect(
      mergeStars({ passed: true, short: true, bonus: true }, { passed: false, short: false, bonus: false }),
    ).toEqual({ passed: true, short: true, bonus: true });
  });
  it('tolerates undefined best or run', () => {
    expect(mergeStars(undefined, { passed: true, short: false, bonus: false })).toEqual({
      passed: true, short: false, bonus: false,
    });
    expect(mergeStars({ passed: true }, undefined)).toEqual({ passed: true, short: false, bonus: false });
    expect(mergeStars(undefined, undefined)).toEqual({ passed: false, short: false, bonus: false });
  });
});

describe('parity with a real level (level 8)', () => {
  const lv8 = JSON.parse(readFileSync('levels/08-only-the-ripe-one.json', 'utf8'));
  const ripeRun = (stdout = '') =>
    res('ripe', {
      stdout,
      actions: [{ t: 'check', x: 0, result: 'ripe' }, { t: 'pick', x: 0, ok: true }],
      finalState: { robot: { x: 0 }, trees: [{ state: 'ripe', picked: true, thrown: false }], basket: [0] },
    });
  const unripeRun = (stdout = '') =>
    res('unripe', {
      stdout,
      actions: [{ t: 'check', x: 0, result: 'raw' }],
      finalState: { robot: { x: 0 }, trees: [{ state: 'raw', picked: false, thrown: false }], basket: [] },
    });

  it('solution earns passed + short but not bonus', () => {
    expect(grade(lv8, lv8.solution, [ripeRun(), unripeRun()])).toMatchObject({
      passed: true, short: true, bonus: false,
    });
  });

  it('bonus solution earns the bonus', () => {
    const g = grade(lv8, lv8.bonusSolution, [ripeRun(), unripeRun('Not yet!\n')]);
    expect(g.passed).toBe(true);
    expect(g.bonus).toBe(true);
  });

  it('starter code (no pick, no if) fails with ripe_not_picked', () => {
    const noPick = res('ripe', { finalState: { robot: { x: 0 }, trees: [{ state: 'ripe', picked: false }] } });
    expect(evaluate(lv8, [noPick, unripeRun()], lv8.starterCode, lv8.checks)).toMatchObject({
      passed: false, reason: 'ripe_not_picked', scenarioId: 'ripe',
    });
  });

  it('wrong sample "pick()" fails with unripe_picked', () => {
    const badUnripe = res('unripe', {
      actions: [{ t: 'pick', x: 0, ok: false }],
      finalState: { robot: { x: 0 }, trees: [{ state: 'raw', picked: false }] },
    });
    expect(evaluate(lv8, [ripeRun(), badUnripe], 'pick()\n', lv8.checks).reason).toBe('unripe_picked');
  });

  it('wrong sample with a SyntaxError reports the error type', () => {
    const err = { type: 'SyntaxError', message: "expected ':'", line: 1, col: 14, raw: '' };
    const out = evaluate(lv8, [res('ripe', { error: err }), res('unripe', { error: err })], 'x', lv8.checks);
    expect(out.reason).toBe('SyntaxError');
  });
});

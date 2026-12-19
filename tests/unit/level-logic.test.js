import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';
import { prepare, runScenarios } from '../../src/runner/core.js';
import { translate } from '../../src/errors/translate.js';
import { emptyLevel } from '../../src/store/store.js';
import {
  hintsUnlocked,
  secondsUntilNextHint,
  pickText,
  scenarioChips,
  runOutcome,
  describeOutcome,
  applyRun,
  formatAction,
} from '../../src/screens/level-logic.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../levels/${f}`, import.meta.url), 'utf8'));
const L8 = load('08-only-the-ripe-one.json');
const L1 = load('01-signboard.json');
const t = (key, params) => `${key}|${JSON.stringify(params)}`;

let py;
beforeAll(async () => {
  py = await loadPyodide();
  prepare(py);
});
const run = (level, code) => runScenarios(py, { code, api: level.api, scenarios: level.scenarios });
const outcomeFor = (level, code) => runOutcome(level, code, run(level, code));

describe('hints', () => {
  it.each([
    [0, 0, 1], [0, 59, 1], [0, 60, 2], [1, 0, 2], [1, 119, 2],
    [0, 120, 3], [2, 0, 3], [5, 500, 3],
  ])('failed %i, open %i s -> %i', (failedRuns, secondsOpen, n) => {
    expect(hintsUnlocked({ failedRuns, secondsOpen })).toBe(n);
  });
  it('defaults to hint 1', () => expect(hintsUnlocked()).toBe(1));
  it.each([
    [0, 0, 60], [0, 45, 15], [1, 90, 30], [1, 60, 60], [2, 0, null], [0, 130, null],
  ])('next hint: failed %i, open %i s -> %s', (failedRuns, secondsOpen, s) => {
    expect(secondsUntilNextHint({ failedRuns, secondsOpen })).toBe(s);
  });
});

it('pickText falls back to English then empty', () => {
  expect(pickText({ en: 'a', ms: 'b' }, 'ms')).toBe('b');
  expect(pickText({ en: 'a' }, 'ms')).toBe('a');
  expect(pickText(undefined, 'ms')).toBe('');
});

describe('chips', () => {
  it('are notrun before any run', () => {
    expect(scenarioChips(L8, '', null).map((c) => c.state)).toEqual(['notrun', 'notrun']);
    expect(scenarioChips(L8, '', [])[0]).toMatchObject({ id: 'ripe', index: 1 });
  });
});

describe('runOutcome with real runs', () => {
  it('level 8 solution passes', () => {
    const o = outcomeFor(L8, L8.solution);
    expect(o).toMatchObject({ kind: 'passed', stars: { passed: true, short: true, bonus: false } });
    expect(o.chips.map((c) => c.state)).toEqual(['passed', 'passed']);
    expect(o.shownScenarioId).toBe('ripe');
  });

  it('level 8 bare pick() is not yet', () => {
    const o = outcomeFor(L8, 'pick()\n');
    expect(o).toMatchObject({ kind: 'notyet', reason: 'unripe_picked', scenarioId: 'unripe', scenarioIndex: 2 });
    expect(o.chips.map((c) => c.state)).toEqual(['passed', 'failed']);
    expect(o.shownScenarioId).toBe('unripe');
    expect(Array.isArray(o.actions)).toBe(true);
  });

  it('level 8 missing colon is an error', () => {
    const code = 'if is_ripe()\n    pick()\n';
    const o = outcomeFor(L8, code);
    expect(o.kind).toBe('error');
    expect(o.error.type).toBe('SyntaxError');
    expect(o.error.line).toBe(1);
    expect(o.chips.map((c) => c.state)).toEqual(['error', 'error']);
    const d = describeOutcome(o, L8, { lang: 'en', code, t });
    expect(d.title).toBe(t('level.confused', { n: 1 }));
    expect(d.message).toBe(translate(o.error, { lang: 'en', levelApi: L8.api, studentNames: [] }).message);
    expect(d.message).toContain('colon');
    expect(d.line).toBe(1);
  });

  it('level 1 bonus solution earns the bonus', () => {
    const o = outcomeFor(L1, L1.bonusSolution);
    expect(o.kind).toBe('passed');
    expect(o.stars.bonus).toBe(true);
  });
});

describe('describeOutcome', () => {
  it('notyet uses the level reason in the chosen language', () => {
    const o = outcomeFor(L8, 'pick()\n');
    const d = describeOutcome(o, L8, { lang: 'ms', code: 'pick()\n', t });
    expect(d.title).toBe(t('level.notYet'));
    expect(d.message).toBe(L8.reasons.unripe_picked.ms);
    expect(d.scenarioLabel).toBe(t('test.label', { n: 2, label: L8.scenarios[1].label.ms }));
  });
  it('the unchanged starter gets the friendly waiting message, not a level reason (C3-7)', () => {
    const lv = { ...L8, starterCode: '# write here\n' };
    const o = { kind: 'notyet', reason: 'unripe_picked', scenarioId: 'ripe', scenarioIndex: 1 };
    expect(describeOutcome(o, lv, { lang: 'en', code: '# write here\n\n  ', t }).message).toBe(t('level.starterUnchanged'));
    expect(describeOutcome(o, lv, { lang: 'en', code: '# write here\npick()\n', t }).message).toBe(L8.reasons.unripe_picked.en);
  });
  it('notyet without reason text uses the generic key', () => {
    const o = { kind: 'notyet', reason: 'nope', scenarioId: 'ripe', scenarioIndex: 1 };
    expect(describeOutcome(o, L8, { lang: 'en', code: '', t }).message).toBe(t('level.notYetGeneric'));
  });
  it('error without a line uses confusedNoLine', () => {
    const o = { kind: 'error', error: { type: 'ActionLimit', message: 'x', line: null }, scenarioId: 'ripe', scenarioIndex: 1 };
    expect(describeOutcome(o, L8, { lang: 'en', code: '', t }).title).toBe(t('level.confusedNoLine'));
  });
  it('passed title carries the level id', () => {
    expect(describeOutcome({ kind: 'passed' }, L8, { lang: 'en', code: '', t }).title).toBe(
      t('pass.title', { n: 8 }),
    );
  });
});

describe('applyRun', () => {
  const NOW = '2027-01-15T10:00:00.000Z';
  const LATER = '2027-01-15T11:00:00.000Z';
  const passed = (stars) => ({ kind: 'passed', stars });
  const notyet = { kind: 'notyet', reason: 'x', scenarioId: 'a', scenarioIndex: 1 };

  it('does not mutate the input and counts runs', () => {
    const e = emptyLevel();
    const snapshot = JSON.stringify(e);
    const { entry } = applyRun(e, notyet, { code: 'abc', nowIso: NOW });
    expect(JSON.stringify(e)).toBe(snapshot);
    expect(entry).toMatchObject({ runs: 1, code: 'abc', firstOpenedAt: NOW, status: 'open', passedAt: null });
  });

  it('first pass sets status, passedAt and newlyEarned', () => {
    const r = applyRun(emptyLevel(), passed({ passed: true, short: true, bonus: false }), { code: 'c', nowIso: NOW });
    expect(r.entry).toMatchObject({ status: 'passed', passedAt: NOW });
    expect(r.entry.stars).toEqual({ passed: true, short: true, bonus: false });
    expect(r.newlyEarned).toEqual({ passed: true, short: true, bonus: false });
  });

  it('keeps stars, passedAt and status on later runs', () => {
    const first = applyRun(emptyLevel(), passed({ passed: true, short: true, bonus: false }), { code: 'c', nowIso: NOW }).entry;
    const failed = applyRun(first, notyet, { code: 'd', nowIso: LATER });
    expect(failed.entry).toMatchObject({ status: 'passed', passedAt: NOW, runs: 2, code: 'd' });
    expect(failed.entry.stars).toEqual({ passed: true, short: true, bonus: false });
    expect(failed.newlyEarned).toEqual({ passed: false, short: false, bonus: false });

    const again = applyRun(first, passed({ passed: true, short: false, bonus: true }), { code: 'e', nowIso: LATER });
    expect(again.entry.stars).toEqual({ passed: true, short: true, bonus: true });
    expect(again.entry.passedAt).toBe(NOW);
    expect(again.newlyEarned).toEqual({ passed: false, short: false, bonus: true });
  });
});

describe('applyRun passedCode', () => {
  const NOW = '2027-01-15T10:00:00.000Z';
  const LATER = '2027-01-15T11:00:00.000Z';
  const passed = (stars) => ({ kind: 'passed', stars });
  const notyet = { kind: 'notyet', reason: 'x', scenarioId: 'a', scenarioIndex: 1 };
  it('keeps the code of every pass, not of a failed run', () => {
    const e1 = applyRun(emptyLevel(), passed({ passed: true, short: true, bonus: false }), { code: 'good', nowIso: NOW }).entry;
    expect(e1.passedCode).toBe('good');
    const e2 = applyRun(e1, notyet, { code: 'half done', nowIso: LATER }).entry;
    expect(e2.code).toBe('half done');
    expect(e2.passedCode).toBe('good');
    const e3 = applyRun(e2, passed({ passed: true, short: false, bonus: true }), { code: 'better', nowIso: LATER }).entry;
    expect(e3.passedCode).toBe('better');
  });
});

describe('formatAction', () => {
  it.each([
    [{ t: 'move', x: 0 }, 'move()  → 1'],
    [{ t: 'check', x: 0, result: 'ripe' }, 'check()  → "ripe"'],
    [{ t: 'pick', x: 0, ok: true }, 'pick()  ✓'],
    [{ t: 'pick', x: 0, ok: false }, 'pick()  ✕'],
    [{ t: 'wait', x: 0 }, 'wait()'],
    [{ t: 'throw', x: 0, ok: true }, 'throw()  ✓'],
    [{ t: 'throw', x: 0, ok: false }, 'throw()  ✕'],
    [{ t: 'water', x: 0 }, 'water()'],
    [{ t: 'customer', money: 5 }, 'next_customer()  → 5'],
    [{ t: 'serve', item: 'nasi', qty: 2, ok: true }, 'serve("nasi", 2)  ✓'],
    [{ t: 'serve', item: 'nasi', qty: 2, ok: false }, 'serve("nasi", 2)  ✕'],
    [{ t: 'change', amount: 3 }, 'give_change(3)'],
    [{ t: 'zzz', q: 1 }, '{"t":"zzz","q":1}'],
  ])('%j', (a, s) => expect(formatAction(a)).toBe(s));
});

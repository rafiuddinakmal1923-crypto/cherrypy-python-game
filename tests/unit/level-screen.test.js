// Pure helpers of the level screen view (src/screens/level-view.js).
import { describe, it, expect, beforeEach } from 'vitest';
import en from '../../src/i18n/en.json';
import ms from '../../src/i18n/ms.json';
import { t, setLang, _resetForTests } from '../../src/i18n/i18n.js';
import {
  parseLevelId, worldKey, levelContext, initialCode, chipText, hintPanelState, passRows,
  nextLevelHash, passNextHash, starsText, createTimeTracker, TOTAL_LEVELS, chipParts, groupOf, isPreviewOnly,
} from '../../src/screens/level-view.js';
import { showStuckLine, announceText } from '../../src/screens/level-logic.js';

const level = {
  id: 12,
  world: 'dusun',
  concept: 'for',
  lineTarget: 4,
  starterCode: 'for i in range(6):\n    pass\n',
  scenarios: [
    { id: 'mixed', label: { en: 'Mixed row', ms: 'Barisan campur' } },
    { id: 'all', label: { en: 'All ripe', ms: 'Semua masak' } },
  ],
  bonus: { task: { en: 'Also `print()` the count', ms: 'Juga `print()` bilangan' } },
};

beforeEach(() => {
  _resetForTests();
});

describe('parseLevelId', () => {
  it('accepts 1..16 as digits only', () => {
    expect(parseLevelId('1')).toBe(1);
    expect(parseLevelId('16')).toBe(16);
    expect(parseLevelId(8)).toBe(8);
  });
  it('rejects anything else', () => {
    for (const bad of ['0', '17', '99', '-1', '1.5', 'abc', '', ' 3', '03x', undefined, null]) {
      expect(parseLevelId(bad)).toBeNull();
    }
  });
});

describe('levelContext', () => {
  it('names the world and level in EN and BM', () => {
    expect(levelContext(level, t)).toBe('Dusun · Level 12 of 16');
    setLang('ms');
    expect(levelContext(level, t)).toBe('Dusun · Level 12 daripada 16');
    expect(levelContext({ id: 1, world: 'gerai' }, t)).toBe('Gerai Pak Abu · Level 1 daripada 16');
  });
  it('has a name key for every world and concept used by levels', () => {
    for (const w of ['gerai', 'dusun', 'pasar']) {
      expect(en[worldKey(w)]).toBeTruthy();
      expect(ms[worldKey(w)]).toBeTruthy();
    }
    for (const c of ['print', 'variables', 'datatypes', 'arithmetic', 'comparison', 'if', 'for', 'while', 'checkpoint', 'capstone']) {
      expect(en[`concept.${c}`]).toBeTruthy();
      expect(ms[`concept.${c}`]).toBeTruthy();
    }
    expect(TOTAL_LEVELS).toBe(16);
  });
});

describe('initialCode', () => {
  it('uses the saved attempt, else the starter code', () => {
    expect(initialCode({ code: 'move()\n' }, level)).toBe('move()\n');
    expect(initialCode({ code: '' }, level)).toBe(level.starterCode);
    expect(initialCode({ code: '   \n' }, level)).toBe(level.starterCode);
    expect(initialCode(null, level)).toBe(level.starterCode);
  });
});

describe('chipText', () => {
  const chip = (state) => ({ index: 1, label: level.scenarios[0].label, state });
  it('uses a mark and words for every state, never colour alone', () => {
    expect(chipText(chip('notrun'), 'en', t)).toBe('Test 1 · Mixed row: not run');
    expect(chipText(chip('passed'), 'en', t)).toBe('Test 1 · Mixed row: ✓ passed');
    expect(chipText(chip('failed'), 'en', t)).toBe('Test 1 · Mixed row: ✕ not yet');
    expect(chipText(chip('error'), 'en', t)).toBe('Test 1 · Mixed row: ✕ Robo got confused');
  });
  it('follows the language', () => {
    setLang('ms');
    expect(chipText({ index: 2, label: level.scenarios[1].label, state: 'passed' }, 'ms', t)).toBe('Ujian 2 · Semua masak: ✓ lulus');
  });
  it('treats an unknown state as not run', () => {
    expect(chipText(chip('weird'), 'en', t)).toBe('Test 1 · Mixed row: not run');
  });
});

describe('hintPanelState', () => {
  it('lets hint 1 be opened at once', () => {
    expect(hintPanelState({ hintsUsed: 0 })).toEqual({ opened: 0, left: 3, canOpenNext: true, lockedSeconds: null, allOpen: false });
  });
  it('locks hint 2 until a failed run or 60 s', () => {
    expect(hintPanelState({ hintsUsed: 1, failedRuns: 0, secondsOpen: 15 })).toMatchObject({ opened: 1, left: 2, canOpenNext: false, lockedSeconds: 45 });
    expect(hintPanelState({ hintsUsed: 1, failedRuns: 1, secondsOpen: 15 })).toMatchObject({ canOpenNext: true, lockedSeconds: null });
    expect(hintPanelState({ hintsUsed: 1, failedRuns: 0, secondsOpen: 60 })).toMatchObject({ canOpenNext: true });
  });
  it('locks hint 3 until two failed runs or 120 s', () => {
    expect(hintPanelState({ hintsUsed: 2, failedRuns: 1, secondsOpen: 30 })).toMatchObject({ canOpenNext: false, lockedSeconds: 90 });
    expect(hintPanelState({ hintsUsed: 2, failedRuns: 2, secondsOpen: 30 })).toMatchObject({ canOpenNext: true });
  });
  it('reports all hints open and clamps bad counts', () => {
    expect(hintPanelState({ hintsUsed: 3 })).toEqual({ opened: 3, left: 0, canOpenNext: false, lockedSeconds: null, allOpen: true });
    expect(hintPanelState({ hintsUsed: 7 }).opened).toBe(3);
    expect(hintPanelState({ hintsUsed: -2 }).opened).toBe(0);
    expect(hintPanelState({ hintsUsed: 'x' }).opened).toBe(0);
  });
  it('keeps hints opened on an earlier visit open', () => {
    // Opened 2 last time; this visit has no failed runs yet: both stay shown.
    expect(hintPanelState({ hintsUsed: 2, failedRuns: 0, secondsOpen: 0 })).toMatchObject({ opened: 2, left: 1, canOpenNext: false });
  });
});

describe('passRows', () => {
  const outcome = { kind: 'passed', lines: 4, lineTarget: 4 };
  it('builds Passed, Short code and Bonus rows from the best stars', () => {
    const entry = { stars: { passed: true, short: true, bonus: false } };
    const rows = passRows(level, entry, outcome, { passed: true, short: false, bonus: false }, 'en', t);
    expect(rows).toEqual([
      { id: 'passed', name: 'Passed', detail: 'Mixed row, All ripe', detailIsMarkdown: false, earned: true, isNew: true },
      { id: 'short', name: 'Short code', detail: '4 lines (target: 4 or fewer)', detailIsMarkdown: false, earned: true, isNew: false },
      { id: 'bonus', name: 'Bonus', detail: 'Also `print()` the count', detailIsMarkdown: true, earned: false, isNew: false },
    ]);
  });
  it('keeps a star earned before even if this run missed it', () => {
    const entry = { stars: { passed: true, short: true, bonus: true } };
    const rows = passRows(level, entry, { ...outcome, lines: 9 }, { passed: false, short: false, bonus: false }, 'en', t);
    expect(rows.map((r) => r.earned)).toEqual([true, true, true]);
    expect(rows[1].detail).toBe('Earned on an earlier run (target: 4 or fewer)');
  });
  it('shows the line count when this run missed a star not yet earned', () => {
    const rows = passRows(level, { stars: { passed: true } }, { ...outcome, lines: 9 }, null, 'en', t);
    expect(rows[1].detail).toBe('9 lines (target: 4 or fewer)');
  });
  it('says "1 line" for one line', () => {
    const rows = passRows({ ...level, lineTarget: 1 }, { stars: { passed: true } }, { lines: 1, lineTarget: 1 }, null, 'en', t);
    expect(rows[1].detail).toBe('1 line (target: 1 or fewer)');
  });
  it('uses BM text', () => {
    setLang('ms');
    const rows = passRows(level, { stars: { passed: true } }, outcome, null, 'ms', t);
    expect(rows[0]).toMatchObject({ name: 'Lulus', detail: 'Barisan campur, Semua masak' });
    expect(rows[1].detail).toBe('4 baris (sasaran: 4 atau kurang)');
    expect(rows[2].detail).toBe('Juga `print()` bilangan');
  });
});

describe('passNextHash', () => {
  it('goes to the next level, and to the report card after level 16', () => {
    expect(passNextHash(3)).toBe('#/level/4');
    expect(passNextHash(16)).toBe('#/report');
  });
});

describe('nextLevelHash and starsText', () => {
  it('goes to the next level, then the map after level 16', () => {
    expect(nextLevelHash(1)).toBe('#/level/2');
    expect(nextLevelHash(15)).toBe('#/level/16');
    expect(nextLevelHash(16)).toBe('#/map');
  });
  it('shows earned stars as ★ and the rest as ☆', () => {
    expect(starsText(undefined)).toBe('☆☆☆');
    expect(starsText({ passed: true, short: false, bonus: true })).toBe('★☆★');
    expect(starsText({ passed: true, short: true, bonus: true })).toBe('★★★');
  });
});

describe('createTimeTracker', () => {
  it('returns whole seconds since the last take and keeps the remainder', () => {
    let now = 1000;
    const tr = createTimeTracker(() => now);
    now += 2500;
    expect(tr.take()).toBe(2);
    now += 600; // 0.5 s left over + 0.6 s
    expect(tr.take()).toBe(1);
    expect(tr.take()).toBe(0);
    now += 30_000;
    expect(tr.take()).toBe(30);
    expect(tr.elapsed()).toBe(33);
  });
  it('never goes negative if the clock steps back', () => {
    let now = 5000;
    const tr = createTimeTracker(() => now);
    now = 1000;
    expect(tr.take()).toBe(0);
    expect(tr.elapsed()).toBe(0);
  });
});

describe('createTimeTracker visibility', () => {
  it('counts nothing while hidden', () => {
    let now = 0;
    const tr = createTimeTracker(() => now);
    now += 10_000;
    tr.setVisible(false);
    now += 3_600_000; // a lunch break
    expect(tr.take()).toBe(10);
    tr.setVisible(true);
    now += 5_000;
    expect(tr.elapsed()).toBe(15);
  });
});

describe('chipParts', () => {
  it('splits the decorative mark from the words', () => {
    const c = { index: 1, label: level.scenarios[0].label, state: 'passed' };
    expect(chipParts(c, 'en', t)).toEqual({ mark: '✓', text: 'Test 1 · Mixed row: passed' });
    expect(chipParts({ ...c, state: 'notrun' }, 'en', t).mark).toBe('');
  });
});

describe('groupOf and levelContext', () => {
  const loaded = { worlds: [{ id: 'dusun', levelIds: [12] }, { id: 'pasar', levelIds: [14] }] };
  it('uses the map group, falling back to the scene world', () => {
    expect(groupOf(loaded, { id: 14, world: 'dusun' })).toBe('pasar');
    expect(groupOf(loaded, { id: 99, world: 'gerai' })).toBe('gerai');
    expect(groupOf(null, level)).toBe('dusun');
  });
  it('names the map group in the header', () => {
    expect(levelContext({ id: 14, world: 'dusun' }, t, 'pasar')).toBe('Hari Pasar · Level 14 of 16');
  });
});

describe('isPreviewOnly', () => {
  it('is a preview unless the level is unlocked', () => {
    expect(isPreviewOnly(false)).toBe(true);
    expect(isPreviewOnly(true)).toBe(false);
  });
});

describe('showStuckLine and announceText', () => {
  it('shows the stuck line from the fifth failed run', () => {
    expect(showStuckLine(4)).toBe(false);
    expect(showStuckLine(5)).toBe(true);
  });
  it('keeps a literal * in the status line (C3-6)', () => {
    expect(announceText({ kind: 'notyet' }, { title: 'Not quite yet', message: '`earnings` should be `count * 15`.' }))
      .toBe('Not quite yet. earnings should be count * 15.');
    expect(announceText({ kind: 'notyet' }, { title: 'Hmm', message: 'Python uses `*` to multiply, not `x`.' }))
      .toBe('Hmm. Python uses * to multiply, not x.');
  });
  it('announces one short sentence per run', () => {
    expect(announceText({ kind: 'passed' }, { title: 'Level 3 passed!', message: '' })).toBe('Level 3 passed!');
    expect(announceText({ kind: 'notyet' }, { title: 'Not quite yet', message: 'Use `pick()` inside the `if`. More text.' }))
      .toBe('Not quite yet. Use pick() inside the if.');
    expect(announceText({ kind: 'error' }, { title: 'Robo got confused', message: '' })).toBe('Robo got confused');
    // The message opening with the title's words is not said twice.
    expect(announceText({ kind: 'error' }, { title: 'Robo got confused at line 1', message: 'Robo got confused at line 1. Add a colon.' }))
      .toBe('Robo got confused at line 1. Add a colon.');
    expect(announceText({ kind: 'error' }, { title: 'Robo got confused at line 1', message: 'Robo got confused at line 1.' }))
      .toBe('Robo got confused at line 1');
  });
});

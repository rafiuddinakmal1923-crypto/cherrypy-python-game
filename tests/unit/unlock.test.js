// Unlock rules (src/store/unlock.js).
import { describe, it, expect } from 'vitest';
import { newProgress, emptyLevel } from '../../src/store/store.js';
import { loadLevels } from '../../src/levels/loader.js';
import {
  isPassed, isUnlocked, levelState, currentLevel, nextLevelToPlay,
  worldProgress, facilitatorUnlock, checkPin, syncStatuses, canOpenLevel,
} from '../../src/store/unlock.js';

const IDS = [...Array(16)].map((_, i) => i + 1);
const range = (a, b) => IDS.filter((n) => n >= a && n <= b);
const fresh = () => newProgress({ name: 'Ali', school: 'MRSM', class: '4A' }, 'en', '2027-01-15T00:00:00.000Z');
const withPassed = (p, ...ids) => {
  const levels = { ...p.levels };
  for (const id of ids) {
    levels[id] = { ...emptyLevel(), status: 'passed', stars: { passed: true, short: false, bonus: false } };
  }
  return { ...p, levels };
};

describe('basic rules', () => {
  it('fresh progress: only level 1 unlocked and current', () => {
    const p = fresh();
    expect(IDS.filter((id) => isUnlocked(p, id))).toEqual([1]);
    expect(currentLevel(p)).toBe(1);
    expect(levelState(p, 1)).toBe('current');
    for (const id of range(2, 16)) expect(levelState(p, id)).toBe('locked');
    expect(canOpenLevel(p, 1)).toBe(true);
    expect(canOpenLevel(p, 2)).toBe(false);
  });

  it('passing 1 makes 2 current', () => {
    const p = withPassed(fresh(), 1);
    expect(levelState(p, 1)).toBe('passed');
    expect(currentLevel(p)).toBe(2);
    expect(nextLevelToPlay(p)).toBe(2);
  });

  it('passed by stars or by status', () => {
    const p = fresh();
    p.levels[3] = { ...emptyLevel(), status: 'open', stars: { passed: true, short: false, bonus: false } };
    p.levels[4] = { ...emptyLevel(), status: 'passed' };
    expect(isPassed(p, 3)).toBe(true);
    expect(isPassed(p, 4)).toBe(true);
    expect(isPassed(p, 5)).toBe(false);
  });

  it('does not trust a stored open status', () => {
    const p = fresh();
    p.levels[9] = emptyLevel();
    expect(isUnlocked(p, 9)).toBe(false);
    expect(levelState(p, 9)).toBe('locked');
  });

  it('all passed: current null, next is last id', () => {
    const p = withPassed(fresh(), ...IDS);
    expect(currentLevel(p)).toBeNull();
    expect(nextLevelToPlay(p)).toBe(16);
  });

  it('unknown id is locked', () => {
    expect(isUnlocked(fresh(), 99)).toBe(false);
  });

  it('missing level id 10: 11 needs 9 passed', () => {
    const ids = IDS.filter((n) => n !== 10);
    expect(isUnlocked(withPassed(fresh(), 1, 2, 3, 4, 5, 6, 7, 8), 11, ids)).toBe(false);
    expect(isUnlocked(withPassed(fresh(), 1, 2, 3, 4, 5, 6, 7, 8, 9), 11, ids)).toBe(true);
  });
});

describe('E2: Continue after a facilitator unlock', () => {
  it('stuck on 5, unlocked up to 6: current and next are 6, level 5 stays open', () => {
    const p = withPassed(fresh(), 1, 2, 3, 4);
    expect(currentLevel(p)).toBe(5);
    const { progress } = facilitatorUnlock(p, 6);
    expect(currentLevel(progress)).toBe(6);
    expect(nextLevelToPlay(progress)).toBe(6);
    expect(levelState(progress, 5)).toBe('open');
    expect(canOpenLevel(progress, 5)).toBe(true);
    expect(levelState(progress, 7)).toBe('locked');
  });

  it('passing the unlocked level moves current on; passing 6 then makes 7 current', () => {
    const { progress } = facilitatorUnlock(withPassed(fresh(), 1, 2, 3, 4), 6);
    expect(currentLevel(withPassed(progress, 6))).toBe(7);
  });

  it('without an unlock current is still the first level not passed', () => {
    expect(currentLevel(withPassed(fresh(), 1, 2, 3))).toBe(4);
  });
});

describe('facilitatorUnlock', () => {
  it('unlocks 2..14 from fresh and leaves 15, 16 locked', () => {
    const p = fresh();
    const { progress, unlocked } = facilitatorUnlock(p, 14, IDS, { nowIso: '2027-01-16T00:00:00.000Z' });
    expect(unlocked).toEqual(range(2, 14));
    for (const id of range(1, 14)) expect(isUnlocked(progress, id)).toBe(true);
    for (const id of range(2, 14)) {
      expect(progress.levels[id].unlockedBy).toBe('facilitator');
      expect(progress.levels[id].status).toBe('open');
    }
    expect(isUnlocked(progress, 15)).toBe(false);
    expect(isUnlocked(progress, 16)).toBe(false);
    expect(currentLevel(progress)).toBe(14); // highest unlocked, not passed
    expect(levelState(progress, 14)).toBe('current');
    expect(levelState(progress, 1)).toBe('open'); // the stuck level stays reachable
    expect(levelState(progress, 5)).toBe('open');
    expect(progress.updatedAt).toBe('2027-01-16T00:00:00.000Z');
  });

  it('does not touch passed or already unlocked levels', () => {
    const p = withPassed(fresh(), 1, 2);
    p.levels[2].stars.short = true;
    const { progress, unlocked } = facilitatorUnlock(p, 4);
    expect(unlocked).toEqual([4]);
    expect(progress.levels[1]).toEqual(p.levels[1]);
    expect(progress.levels[2]).toEqual(p.levels[2]);
    expect(progress.levels[3]).toBeUndefined();
    expect(isUnlocked(progress, 3)).toBe(true);
  });

  it('keeps existing entry data when unlocking a stored locked entry', () => {
    const p = fresh();
    p.levels[5] = { ...emptyLevel(), status: 'open', code: 'x = 1', runs: 3 };
    const { progress } = facilitatorUnlock(p, 5);
    expect(progress.levels[5].code).toBe('x = 1');
    expect(progress.levels[5].runs).toBe(3);
    expect(progress.levels[5].unlockedBy).toBe('facilitator');
  });

  it('does not mutate the input', () => {
    const p = withPassed(fresh(), 1);
    const before = JSON.stringify(p);
    facilitatorUnlock(p, 10);
    expect(JSON.stringify(p)).toBe(before);
  });

  it('no change when nothing is locked', () => {
    const { unlocked } = facilitatorUnlock(fresh(), 1);
    expect(unlocked).toEqual([]);
  });
});

describe('worldProgress', () => {
  it('summarises each real world', async () => {
    const loaded = await loadLevels();
    const ids = loaded.levels.map((l) => l.id);
    const byId = Object.fromEntries(loaded.levels.map((l) => [l.id, l]));
    const worlds = loaded.worlds.map((w) => ({ id: w.id, levels: w.levelIds.map((i) => byId[i]) }));
    const p = withPassed(fresh(), 1, 2, 3);
    const [gerai, dusun, pasar] = worlds.map((w) => worldProgress(p, w, ids));
    expect(gerai).toEqual({ done: 3, total: 7, locked: false, unlockAfter: null });
    expect(dusun).toEqual({ done: 0, total: 6, locked: true, unlockAfter: 7 });
    expect(pasar).toEqual({ done: 0, total: 3, locked: true, unlockAfter: 13 });
    const all = withPassed(fresh(), ...range(1, 7));
    expect(worldProgress(all, worlds[1], ids).locked).toBe(false);
  });

  it('accepts levelIds worlds', () => {
    expect(worldProgress(fresh(), { id: 'x', levelIds: [8, 9] }, IDS)).toEqual({ done: 0, total: 2, locked: true, unlockAfter: 7 });
  });
});

describe('checkPin', () => {
  it('accepts exactly the 4-digit PIN', () => {
    const c = { facilitatorPin: '2027' };
    expect(checkPin('2027', c)).toBe(true);
    expect(checkPin(' 2027 ', c)).toBe(true);
    for (const bad of ['2028', '202', '20270', 'abcd', '', null, undefined]) expect(checkPin(bad, c)).toBe(false);
  });
  it('handles number PIN and missing PIN', () => {
    expect(checkPin('2027', { facilitatorPin: 2027 })).toBe(true);
    expect(checkPin('2027', {})).toBe(false);
    expect(checkPin('2027', null)).toBe(false);
    expect(checkPin('', { facilitatorPin: '' })).toBe(false);
  });
});

describe('syncStatuses', () => {
  it('fixes wrong statuses', () => {
    const p = withPassed(fresh(), 1);
    p.levels[2] = { ...emptyLevel(), status: 'locked' };
    p.levels[9] = emptyLevel();
    const s = syncStatuses(p);
    expect(s).not.toBe(p);
    expect(s.levels[1].status).toBe('passed');
    expect(s.levels[2].status).toBe('open');
    expect(s.levels[9].status).toBe('locked');
    expect(p.levels[9].status).toBe('open');
  });
  it('returns the same object when nothing changes', () => {
    const p = withPassed(fresh(), 1);
    expect(syncStatuses(p)).toBe(p);
    expect(syncStatuses(fresh())).toEqual(fresh());
  });
});

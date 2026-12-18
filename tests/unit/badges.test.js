// Concept badges (src/store/badges.js): earning, awarding, hints.
import { describe, it, expect } from 'vitest';
import {
  BADGES,
  isPassed,
  earnedBadges,
  awardBadges,
  nextBadgeHint,
  badgesForLevel,
} from '../../src/store/badges.js';

/** Build a progress object where the given level ids are passed (via stars.passed). */
function passed(...ids) {
  const levels = {};
  for (const id of ids) {
    levels[String(id)] = { status: 'passed', stars: { passed: true, short: false, bonus: false } };
  }
  return { levels, badges: [] };
}

const ALL_IDS = [...new Set(BADGES.flatMap((b) => b.levels))];

describe('BADGES table', () => {
  it('lists the nine badges in order, frozen', () => {
    expect(BADGES.map((b) => b.key)).toEqual([
      'print', 'variables', 'datatypes', 'arithmetic', 'comparison',
      'if', 'for', 'while', 'problemsolver',
    ]);
    expect(Object.isFrozen(BADGES)).toBe(true);
    for (const b of BADGES) {
      expect(Object.isFrozen(b)).toBe(true);
      expect(Object.isFrozen(b.levels)).toBe(true);
    }
  });
});

describe('isPassed', () => {
  it('is true when stars.passed is true', () => {
    expect(isPassed({ levels: { 1: { stars: { passed: true } } } }, 1)).toBe(true);
  });

  it('is true when status is passed', () => {
    expect(isPassed({ levels: { 2: { status: 'passed' } } }, 2)).toBe(true);
  });

  it('is false for open levels and missing progress', () => {
    expect(isPassed({ levels: { 3: { status: 'open', stars: { passed: false } } } }, 3)).toBe(false);
    expect(isPassed({ levels: {} }, 4)).toBe(false);
    expect(isPassed(undefined, 4)).toBe(false);
  });
});

describe('earnedBadges', () => {
  it('returns nothing when no level is passed', () => {
    expect(earnedBadges({ levels: {} })).toEqual([]);
  });

  it('returns only the badges whose levels are all passed, in BADGES order', () => {
    expect(earnedBadges(passed(1, 2, 4))).toEqual(['print', 'variables']);
    expect(earnedBadges(passed(4))).toEqual([]);
  });

  it('returns every badge when all levels are passed', () => {
    expect(earnedBadges(passed(...ALL_IDS))).toEqual(BADGES.map((b) => b.key));
  });

  it('counts stars.passed alone', () => {
    const p = { levels: { 6: { stars: { passed: true } } } };
    expect(earnedBadges(p)).toEqual(['comparison']);
  });

  it('counts status passed alone', () => {
    const p = { levels: { 6: { status: 'passed' } } };
    expect(earnedBadges(p)).toEqual(['comparison']);
  });
});

describe('awardBadges', () => {
  it('returns earned badges as new when none were stored', () => {
    expect(awardBadges(passed(1))).toEqual({ badges: ['print'], newBadges: ['print'] });
  });

  it('keeps old badges and returns only the new ones', () => {
    const p = { ...passed(1, 2), badges: ['print'] };
    expect(awardBadges(p)).toEqual({ badges: ['print', 'variables'], newBadges: ['variables'] });
  });

  it('keeps a badge even when its level is no longer passed', () => {
    const p = { levels: {}, badges: ['print'] };
    expect(awardBadges(p)).toEqual({ badges: ['print'], newBadges: [] });
  });

  it('drops unknown stored keys', () => {
    const p = { ...passed(1), badges: ['bogus', 'print'] };
    expect(awardBadges(p)).toEqual({ badges: ['print'], newBadges: [] });
  });

  it('does not mutate the progress object', () => {
    const p = { ...passed(1, 2), badges: ['print'] };
    const snapshot = JSON.parse(JSON.stringify(p));
    const result = awardBadges(p);
    expect(p).toEqual(snapshot);
    result.badges.push('x');
    expect(p.badges).toEqual(['print']);
  });
});

describe('badgesForLevel', () => {
  it('returns the badges that include the level', () => {
    expect(badgesForLevel(13)).toEqual(['for', 'problemsolver']);
    expect(badgesForLevel(1)).toEqual(['print']);
  });

  it('returns an empty list for a level in no badge', () => {
    expect(badgesForLevel(99)).toEqual([]);
  });
});

describe('nextBadgeHint', () => {
  it('points at the open badge and its missing level', () => {
    expect(nextBadgeHint(passed(11, 12), 12)).toEqual({ key: 'for', missing: [13] });
  });

  it('skips earned badges and reports missing levels of the first open one', () => {
    const hint = nextBadgeHint(passed(11, 12, 13), 13);
    expect(hint).toEqual({ key: 'problemsolver', missing: [7, 16] });
  });

  it('returns the first badge with no missing levels when all containing badges are earned', () => {
    expect(nextBadgeHint(passed(1), 1)).toEqual({ key: 'print', missing: [] });
  });

  it('returns null when no badge contains the level', () => {
    expect(nextBadgeHint(passed(), 99)).toBeNull();
  });
});

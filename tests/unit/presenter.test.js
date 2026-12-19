// Presenter mode helpers (src/presenter/presenter-logic.js).
import { describe, it, expect } from 'vitest';
import { newProgress } from '../../src/store/store.js';
import { facilitatorUnlock, checkPin } from '../../src/store/unlock.js';
import {
  isPresenterShortcut, clampLevel, routeLevelId, canEnterLevel, presenterLayout, solutionText, levelOptionLabel,
  MAX_SCALE, MIN_APP_WIDTH, MIN_APP_HEIGHT,
} from '../../src/presenter/presenter-logic.js';

const fresh = () => newProgress({ name: 'Ali', school: 'MRSM', class: '4A' }, 'en', '2027-01-15T00:00:00.000Z');

describe('isPresenterShortcut', () => {
  it('accepts Ctrl+Shift+P by key code, whatever the layout', () => {
    expect(isPresenterShortcut({ ctrlKey: true, shiftKey: true, code: 'KeyP', key: 'P' })).toBe(true);
    expect(isPresenterShortcut({ ctrlKey: true, shiftKey: true, code: 'KeyP', key: 'ح' })).toBe(true);
  });
  it('accepts Cmd+Shift+P on a Mac', () => {
    expect(isPresenterShortcut({ metaKey: true, shiftKey: true, code: 'KeyP' })).toBe(true);
  });
  it('falls back to the key when there is no code', () => {
    expect(isPresenterShortcut({ ctrlKey: true, shiftKey: true, key: 'P' })).toBe(true);
    expect(isPresenterShortcut({ ctrlKey: true, shiftKey: true, key: 'x' })).toBe(false);
  });
  it('accepts the Ctrl+Alt+P fallback (Edge reserves Ctrl+Shift+P)', () => {
    expect(isPresenterShortcut({ ctrlKey: true, altKey: true, code: 'KeyP', key: 'p' })).toBe(true);
    expect(isPresenterShortcut({ metaKey: true, altKey: true, code: 'KeyP' })).toBe(true);
    expect(isPresenterShortcut({ ctrlKey: true, altKey: true, key: 'p' })).toBe(true);
    expect(isPresenterShortcut({ ctrlKey: true, altKey: true, code: 'KeyO' })).toBe(false);
    expect(isPresenterShortcut({ altKey: true, code: 'KeyP' })).toBe(false);
  });
  it('rejects other combinations', () => {
    expect(isPresenterShortcut({ ctrlKey: true, code: 'KeyP' })).toBe(false); // no Shift
    expect(isPresenterShortcut({ shiftKey: true, code: 'KeyP' })).toBe(false); // no Ctrl/Cmd
    expect(isPresenterShortcut({ ctrlKey: true, shiftKey: true, altKey: true, code: 'KeyP' })).toBe(false);
    expect(isPresenterShortcut({ ctrlKey: true, shiftKey: true, code: 'KeyO' })).toBe(false);
    expect(isPresenterShortcut(null)).toBe(false);
    expect(isPresenterShortcut({})).toBe(false);
  });
});

describe('clampLevel', () => {
  it('keeps 1..16 and clamps the rest', () => {
    expect(clampLevel(5)).toBe(5);
    expect(clampLevel('12')).toBe(12);
    expect(clampLevel(0)).toBe(1);
    expect(clampLevel(99)).toBe(16);
    expect(clampLevel(-3)).toBe(1);
    expect(clampLevel(7.9)).toBe(7);
  });
  it('uses the fallback for non-numbers', () => {
    expect(clampLevel('x', 4)).toBe(4);
    expect(clampLevel('', 3)).toBe(3);
    expect(clampLevel(undefined, 2)).toBe(2);
    expect(clampLevel(null)).toBe(1);
    expect(clampLevel(NaN, 6)).toBe(6);
  });
});

describe('routeLevelId', () => {
  it('reads the level from a level route', () => {
    expect(routeLevelId('#/level/8')).toBe(8);
    expect(routeLevelId('#/level/16/')).toBe(16);
    expect(routeLevelId('#/level/3?x=1')).toBe(3);
  });
  it('is null for other routes and bad ids', () => {
    expect(routeLevelId('#/map')).toBeNull();
    expect(routeLevelId('#/')).toBeNull();
    expect(routeLevelId('#/level/0')).toBeNull();
    expect(routeLevelId('#/level/17')).toBeNull();
    expect(routeLevelId('#/level/abc')).toBeNull();
    expect(routeLevelId('#/level/8/extra')).toBeNull();
    expect(routeLevelId('')).toBeNull();
    expect(routeLevelId(undefined)).toBeNull();
  });
});

describe('canEnterLevel (route guard)', () => {
  it('lets a student into unlocked levels only', () => {
    const p = fresh();
    expect(canEnterLevel(p, 1, false)).toBe(true);
    expect(canEnterLevel(p, 2, false)).toBe(false);
  });
  it('lets presenter mode into a locked level, without changing the progress', () => {
    const p = fresh();
    const before = JSON.stringify(p);
    expect(canEnterLevel(p, 9, true)).toBe(true);
    expect(JSON.stringify(p)).toBe(before);
  });
  it('is back to normal once presenter mode is off', () => {
    expect(canEnterLevel(fresh(), 9, false)).toBe(false);
  });
  it('treats only a real true as presenter mode', () => {
    expect(canEnterLevel(fresh(), 9, undefined)).toBe(false);
    expect(canEnterLevel(fresh(), 9, 'yes')).toBe(false);
  });
});

describe('presenter unlock and PIN (real facilitator unlock, same rules as the map)', () => {
  it('unlock up to 5 marks levels 2-5 as unlocked by the facilitator', () => {
    const res = facilitatorUnlock(fresh(), 5, undefined, { nowIso: '2027-01-15T01:00:00.000Z' });
    expect(res.unlocked).toEqual([2, 3, 4, 5]);
    for (const id of [2, 3, 4, 5]) expect(res.progress.levels[id].unlockedBy).toBe('facilitator');
    expect(res.progress.levels[6]?.unlockedBy).toBeUndefined();
  });
  it('the PIN comes from config and must be 4 digits', () => {
    expect(checkPin('2027', { facilitatorPin: '2027' })).toBe(true);
    expect(checkPin('1234', { facilitatorPin: '2027' })).toBe(false);
    expect(checkPin('2027', {})).toBe(false);
  });
});

describe('presenterLayout', () => {
  it('uses the biggest scale that keeps the app area usable on a 1920 x 1080 projector', () => {
    const l = presenterLayout(1920, 1080);
    expect(l.scale).toBeGreaterThanOrEqual(1.35);
    expect(l.scale).toBeLessThanOrEqual(MAX_SCALE);
    expect(l.appCssWidth).toBeGreaterThanOrEqual(MIN_APP_WIDTH - 1);
    expect(l.appCssHeight).toBeGreaterThanOrEqual(MIN_APP_HEIGHT - 1);
    expect(l.panelPx + l.appCssWidth * l.scale).toBeCloseTo(1920, 0);
  });
  it('never goes above 150% or below 100%', () => {
    expect(presenterLayout(3840, 2160).scale).toBe(MAX_SCALE);
    expect(presenterLayout(1366, 768).scale).toBe(1);
    expect(presenterLayout(800, 600).scale).toBe(1);
  });
  it('falls back to a laptop size for bad input', () => {
    expect(presenterLayout(0, 0).scale).toBe(1);
    expect(presenterLayout(NaN, undefined).scale).toBe(1);
  });
});

describe('solutionText', () => {
  const level = { solution: 'print("hi")\n', bonusSolution: 'print("hi")\nprint("!")\n' };
  it('returns the solution, then the bonus solution', () => {
    expect(solutionText(level, 'solution')).toBe(level.solution);
    expect(solutionText(level, 'bonus')).toBe(level.bonusSolution);
  });
  it('is empty when hidden, missing or without a bonus', () => {
    expect(solutionText(level, null)).toBe('');
    expect(solutionText({ solution: 'x' }, 'bonus')).toBe('');
    expect(solutionText(undefined, 'solution')).toBe('');
  });
});

describe('levelOptionLabel', () => {
  const t = (key, p) => (key === 'presenter.levelOption' ? `Level ${p.n} · ${p.title}` : `Level ${p.n}`);
  it('shows the title in the chosen language, English as fallback', () => {
    const level = { title: { en: 'The signboard', ms: 'Papan tanda' } };
    expect(levelOptionLabel(1, level, 'ms', t)).toBe('Level 1 · Papan tanda');
    expect(levelOptionLabel(1, { title: { en: 'Only EN' } }, 'ms', t)).toBe('Level 1 · Only EN');
  });
  it('shows just the number before the levels have loaded', () => {
    expect(levelOptionLabel(4, undefined, 'en', t)).toBe('Level 4');
  });
});

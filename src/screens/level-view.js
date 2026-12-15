// Pure (no DOM) helpers for the level screen's view: top bar context, test
// chip text, hint panel state, Level passed rows and time accounting.
// Kept apart from level.js so they can be unit tested in Node.
import { hintsUnlocked, secondsUntilNextHint, pickText } from './level-logic.js';

/** Number of levels in the workshop (top bar "Level n of 16"). */
export const TOTAL_LEVELS = 16;

/** Hints per level (SDD §6.1). */
export const HINT_COUNT = 3;

/**
 * Whether a route parameter is a level id the app has (1..16, digits only).
 * @param {unknown} raw e.g. '8'
 * @returns {number|null} the id, or null
 */
export function parseLevelId(raw) {
  const s = String(raw ?? '');
  if (!/^\d{1,2}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= TOTAL_LEVELS ? n : null;
}

/**
 * i18n key for a world's name.
 * @param {string} world 'gerai' | 'dusun' | 'pasar'
 * @returns {string}
 */
export function worldKey(world) {
  return `world.${world}`;
}

/**
 * Top bar context text, e.g. "Dusun · Level 12 of 16".
 * @param {{id: number, world: string}} level
 * @param {(key: string, params?: object) => string} t
 * @returns {string}
 */
export function levelContext(level, t) {
  return t('level.context', { world: t(worldKey(level.world)), n: level.id, total: TOTAL_LEVELS });
}

/**
 * The code to put in the editor: the saved attempt, or the starter code.
 * @param {{code?: string}|null} entry
 * @param {{starterCode: string}} level
 * @returns {string}
 */
export function initialCode(entry, level) {
  const saved = entry?.code;
  return typeof saved === 'string' && saved.trim() !== '' ? saved : level.starterCode;
}

const CHIP_STATE = {
  notrun: { key: 'test.notRun', mark: '' },
  passed: { key: 'test.passed', mark: '✓ ' },
  failed: { key: 'test.failed', mark: '✕ ' },
  error: { key: 'test.error', mark: '✕ ' },
};

/**
 * Text for one test chip, e.g. "Test 1 · Mixed row: ✓ passed". The mark
 * (✓ / ✕) plus words carry the state, never colour alone (UI.md §4.3).
 * @param {{index: number, label: {en?: string, ms?: string}, state: string}} chip from scenarioChips
 * @param {string} lang
 * @param {(key: string, params?: object) => string} t
 * @returns {string}
 */
export function chipText(chip, lang, t) {
  const s = CHIP_STATE[chip.state] ?? CHIP_STATE.notrun;
  return t('test.chip', { n: chip.index, label: pickText(chip.label, lang), state: `${s.mark}${t(s.key)}` });
}

/**
 * What the hints panel shows.
 * @param {{hintsUsed: number, failedRuns: number, secondsOpen: number}} state
 *   hintsUsed: hints opened so far (stored); failedRuns and secondsOpen: this visit
 * @returns {{opened: number, left: number, canOpenNext: boolean, lockedSeconds: number|null, allOpen: boolean}}
 *   lockedSeconds: seconds until the next hint opens by time, when it is still locked
 */
export function hintPanelState({ hintsUsed = 0, failedRuns = 0, secondsOpen = 0 } = {}) {
  const opened = Math.max(0, Math.min(HINT_COUNT, Math.floor(Number(hintsUsed) || 0)));
  const unlocked = hintsUnlocked({ failedRuns, secondsOpen });
  const allOpen = opened >= HINT_COUNT;
  const canOpenNext = !allOpen && opened < unlocked;
  let lockedSeconds = null;
  if (!allOpen && !canOpenNext) lockedSeconds = secondsUntilNextHint({ failedRuns, secondsOpen });
  return { opened, left: HINT_COUNT - opened, canOpenNext, lockedSeconds, allOpen };
}

/**
 * The three rows of the Level passed dialog. `earned` uses the best stars kept
 * in the store; `isNew` marks a star first earned in this run.
 * @param {object} level
 * @param {{stars: {passed: boolean, short: boolean, bonus: boolean}}} entry stored entry after the run
 * @param {{lines: number, lineTarget: number}} outcome passed outcome from runOutcome
 * @param {{passed: boolean, short: boolean, bonus: boolean}} newlyEarned from applyRun
 * @param {string} lang
 * @param {(key: string, params?: object) => string} t
 * @returns {{id: 'passed'|'short'|'bonus', name: string, detail: string, detailIsMarkdown: boolean, earned: boolean, isNew: boolean}[]}
 *   detailIsMarkdown: the detail is level text with `code` spans (render with renderInline)
 */
export function passRows(level, entry, outcome, newlyEarned, lang, t) {
  const stars = entry?.stars ?? {};
  const labels = (level.scenarios ?? []).map((s) => pickText(s.label, lang)).filter(Boolean).join(', ');
  const target = outcome?.lineTarget ?? level.lineTarget;
  const lines = outcome?.lines ?? 0;
  return [
    { id: 'passed', name: t('pass.star.passed'), detail: labels, detailIsMarkdown: false },
    // A Short code star kept from an earlier run shouldn't sit next to this run's longer line count.
    { id: 'short', name: t('pass.star.short'), detail: stars.short && lines > target ? t('pass.linesEarlier', { target }) : t(lines === 1 ? 'pass.linesOne' : 'pass.lines', { lines, target }), detailIsMarkdown: false },
    { id: 'bonus', name: t('pass.star.bonus'), detail: pickText(level.bonus?.task, lang), detailIsMarkdown: true },
  ].map((row) => ({ ...row, earned: Boolean(stars[row.id]), isNew: Boolean(newlyEarned?.[row.id]) }));
}

/**
 * Where "Next level" goes: the next level, or the map after the last one.
 * @param {number} id current level id
 * @returns {string} hash
 */
export function nextLevelHash(id) {
  return id >= TOTAL_LEVELS ? '#/map' : `#/level/${id + 1}`;
}

/**
 * Star text for the map list, e.g. "★★☆".
 * @param {{passed?: boolean, short?: boolean, bonus?: boolean}|undefined} stars
 * @returns {string}
 */
export function starsText(stars) {
  return ['passed', 'short', 'bonus'].map((k) => (stars?.[k] ? '★' : '☆')).join('');
}

/**
 * Counts whole seconds spent on a screen. take() returns the seconds since
 * the last take (the part of a second left over is kept for next time).
 * @param {() => number} [now] milliseconds clock (tests pass a fake)
 * @returns {{ take: () => number, elapsed: () => number }}
 *   elapsed: whole seconds since the tracker was created
 */
export function createTimeTracker(now = () => Date.now()) {
  const start = now();
  let last = start;
  return {
    take() {
      const t = now();
      const secs = Math.max(0, Math.floor((t - last) / 1000));
      last += secs * 1000;
      return secs;
    },
    elapsed() {
      return Math.max(0, Math.floor((now() - start) / 1000));
    },
  };
}

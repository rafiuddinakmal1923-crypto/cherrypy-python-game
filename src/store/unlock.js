// Level unlock rules (SRS FR-05 to FR-08). The state of a level is always derived
// from passes and facilitator unlocks; a stored status of 'open' is never trusted.

import { emptyLevel } from './store.js';

/** Default level ids when none are given. */
export const DEFAULT_IDS = Object.freeze([...Array(16)].map((_, i) => i + 1));

const entryOf = (progress, id) => progress?.levels?.[String(id)] ?? null;

/**
 * True when the level has been passed.
 * @param {object} progress
 * @param {number} id
 * @returns {boolean}
 */
export function isPassed(progress, id) {
  const e = entryOf(progress, id);
  return !!e && (e.stars?.passed === true || e.status === 'passed');
}

/**
 * True when the level is unlocked: the first level, a level whose predecessor is
 * passed, or a level unlocked by the facilitator.
 * @param {object} progress
 * @param {number} id
 * @param {number[]} [ids] Sorted level ids.
 * @returns {boolean}
 */
export function isUnlocked(progress, id, ids = DEFAULT_IDS) {
  const i = ids.indexOf(id);
  if (i === -1) return false;
  if (i === 0) return true;
  if (entryOf(progress, id)?.unlockedBy === 'facilitator') return true;
  return isPassed(progress, ids[i - 1]);
}

/**
 * The level to continue with: the highest unlocked level that is not passed, or
 * null if all are passed. Normally that is the first level not yet passed; after a
 * facilitator unlock it is the newest unlocked level, so Continue no longer points
 * back at the level the student was stuck on (which stays open on the map).
 * @param {object} progress
 * @param {number[]} [ids]
 * @returns {number|null}
 */
export function currentLevel(progress, ids = DEFAULT_IDS) {
  for (let i = ids.length - 1; i >= 0; i -= 1) {
    const id = ids[i];
    if (isUnlocked(progress, id, ids) && !isPassed(progress, id)) return id;
  }
  return null;
}

/**
 * @param {object} progress
 * @param {number} id
 * @param {number[]} [ids]
 * @returns {'passed'|'current'|'open'|'locked'}
 */
export function levelState(progress, id, ids = DEFAULT_IDS) {
  if (isPassed(progress, id)) return 'passed';
  if (!isUnlocked(progress, id, ids)) return 'locked';
  return currentLevel(progress, ids) === id ? 'current' : 'open';
}

/**
 * The level to play next: the current level, or the last level when all are passed.
 * @param {object} progress
 * @param {number[]} [ids]
 * @returns {number}
 */
export function nextLevelToPlay(progress, ids = DEFAULT_IDS) {
  const c = currentLevel(progress, ids);
  return c === null ? ids[ids.length - 1] : c;
}

/**
 * Progress summary for one world.
 * @param {object} progress
 * @param {{ id: string, levels?: Array<object|number>, levelIds?: number[] }} world
 * @param {number[]} [ids]
 * @returns {{ done: number, total: number, locked: boolean, unlockAfter: number|null }}
 */
export function worldProgress(progress, world, ids = DEFAULT_IDS) {
  const worldIds = world.levelIds ?? (world.levels ?? []).map((l) => (typeof l === 'number' ? l : l.id));
  const first = worldIds[0];
  const i = ids.indexOf(first);
  return {
    done: worldIds.filter((id) => isPassed(progress, id)).length,
    total: worldIds.length,
    locked: worldIds.length > 0 && !isUnlocked(progress, first, ids),
    unlockAfter: i > 0 ? ids[i - 1] : null,
  };
}

/**
 * Unlock every locked level up to and including `upTo`. Does not mutate.
 * @param {object} progress
 * @param {number} upTo
 * @param {number[]} [ids]
 * @param {{ nowIso?: string }} [opts]
 * @returns {{ progress: object, unlocked: number[] }}
 */
export function facilitatorUnlock(progress, upTo, ids = DEFAULT_IDS, { nowIso } = {}) {
  const unlocked = ids.filter((id) => id <= upTo && !isUnlocked(progress, id, ids));
  const levels = { ...progress.levels };
  for (const id of unlocked) {
    const old = entryOf(progress, id);
    levels[String(id)] = {
      ...(old ? { ...old, stars: { ...old.stars } } : emptyLevel()),
      unlockedBy: 'facilitator',
      status: 'open',
    };
  }
  const next = { ...progress, levels };
  if (unlocked.length > 0 && nowIso) next.updatedAt = nowIso;
  return { progress: next, unlocked };
}

/**
 * True when `input` is the facilitator PIN (exactly 4 digits after trimming).
 * @param {unknown} input
 * @param {{ facilitatorPin?: string|number }} config
 * @returns {boolean}
 */
export function checkPin(input, config) {
  const pin = config?.facilitatorPin;
  if (pin === undefined || pin === null || pin === '') return false;
  const s = String(input ?? '').trim();
  return /^\d{4}$/.test(s) && s === String(pin);
}

/**
 * Make every stored entry's status match the rules. Returns the same object
 * when nothing changes.
 * @param {object} progress
 * @param {number[]} [ids]
 * @returns {object}
 */
export function syncStatuses(progress, ids = DEFAULT_IDS) {
  let levels = null;
  for (const [key, e] of Object.entries(progress.levels ?? {})) {
    const id = Number(key);
    const want = isPassed(progress, id) ? 'passed' : isUnlocked(progress, id, ids) ? 'open' : 'locked';
    if (e.status !== want) {
      levels ??= { ...progress.levels };
      levels[key] = { ...e, status: want };
    }
  }
  return levels ? { ...progress, levels } : progress;
}

/**
 * Route guard: may this level be opened?
 * @param {object} progress
 * @param {number} id
 * @param {number[]} [ids]
 * @returns {boolean}
 */
export function canOpenLevel(progress, id, ids = DEFAULT_IDS) {
  return isUnlocked(progress, id, ids);
}

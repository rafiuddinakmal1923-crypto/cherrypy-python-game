// Concept badges (docs/SRS.md FR-25): a badge is earned when every level listed for it is passed.
// Pure functions over a progress object (src/store/store.js); no storage, no DOM.

/**
 * The nine concept badges, in display order. A badge lists the level ids that
 * must all be passed.
 * @type {ReadonlyArray<{ key: string, levels: ReadonlyArray<number> }>}
 */
export const BADGES = Object.freeze([
  Object.freeze({ key: 'print', levels: Object.freeze([1]) }),
  Object.freeze({ key: 'variables', levels: Object.freeze([2]) }),
  Object.freeze({ key: 'datatypes', levels: Object.freeze([3]) }),
  Object.freeze({ key: 'arithmetic', levels: Object.freeze([4, 5]) }),
  Object.freeze({ key: 'comparison', levels: Object.freeze([6]) }),
  Object.freeze({ key: 'if', levels: Object.freeze([8, 9, 10]) }),
  Object.freeze({ key: 'for', levels: Object.freeze([11, 12, 13]) }),
  Object.freeze({ key: 'while', levels: Object.freeze([14, 15]) }),
  Object.freeze({ key: 'problemsolver', levels: Object.freeze([7, 13, 16]) }),
]);

/**
 * A level counts as passed when its stars.passed is true or its status is 'passed'.
 * @param {object} progress
 * @param {number|string} id Level id.
 * @returns {boolean}
 */
export function isPassed(progress, id) {
  const entry = progress?.levels?.[String(id)];
  if (!entry || typeof entry !== 'object') return false;
  return entry.stars?.passed === true || entry.status === 'passed';
}

/**
 * Badge keys earned by the progress object, in BADGES order.
 * @param {object} progress
 * @returns {string[]}
 */
export function earnedBadges(progress) {
  return BADGES.filter((b) => b.levels.every((id) => isPassed(progress, id))).map((b) => b.key);
}

/**
 * Merge the earned badges with the badges already stored on the progress object.
 * Badges once earned stay earned. Unknown stored keys are dropped.
 * Does not mutate `progress`.
 * @param {object} progress
 * @returns {{ badges: string[], newBadges: string[] }} `badges` in BADGES order;
 *   `newBadges` are the keys not present in progress.badges before.
 */
export function awardBadges(progress) {
  const previous = Array.isArray(progress?.badges) ? progress.badges : [];
  const earned = earnedBadges(progress);
  const badges = BADGES.map((b) => b.key).filter((k) => earned.includes(k) || previous.includes(k));
  const newBadges = badges.filter((k) => !previous.includes(k));
  return { badges, newBadges };
}

/**
 * Badge keys that include the given level, in BADGES order.
 * @param {number|string} levelId
 * @returns {string[]}
 */
export function badgesForLevel(levelId) {
  const id = Number(levelId);
  return BADGES.filter((b) => b.levels.includes(id)).map((b) => b.key);
}

/**
 * The badge hint for the level-passed modal: the first badge containing the level
 * that is not yet earned, with the level ids still missing for it. If every badge
 * containing the level is earned, the first of them with an empty `missing`.
 * @param {object} progress
 * @param {number|string} levelId
 * @returns {{ key: string, missing: number[] }|null} null if no badge contains the level.
 */
export function nextBadgeHint(progress, levelId) {
  const id = Number(levelId);
  const containing = BADGES.filter((b) => b.levels.includes(id));
  if (containing.length === 0) return null;
  const earned = earnedBadges(progress);
  const open = containing.find((b) => !earned.includes(b.key));
  if (!open) return { key: containing[0].key, missing: [] };
  const missing = open.levels.filter((lv) => !isPassed(progress, lv)).slice().sort((a, b) => a - b);
  return { key: open.key, missing };
}

// Pure (no DOM) view model of the world map (UI.md §4.2, Figma frame 2) and the
// badge line of the Level passed dialog (UI.md §4.4). Kept apart from map.js and
// level.js so it can be unit tested in Node.
import { DEFAULT_IDS, levelState, worldProgress, nextLevelToPlay, currentLevel, isPassed } from '../store/unlock.js';
import { awardBadges, nextBadgeHint, badgesForLevel } from '../store/badges.js';
import { escapeHtml } from '../ui/mini-markdown.js';
import { pickText } from './level-logic.js';
import { starsText } from './level-view.js';

/** Stars a level can give (Passed, Short code, Bonus). */
export const STARS_PER_LEVEL = 3;

/**
 * First word of a student's name, for "Welcome back, <first name>!".
 * @param {string} name
 * @returns {string}
 */
export function firstName(name) {
  return String(name ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * Join items as "7", "7 and 16", "7, 13 and 16" ("dan" in BM, via list.and).
 * @param {Array<string|number>} items
 * @param {(key: string, params?: object) => string} t
 * @returns {string}
 */
export function joinList(items, t) {
  const list = (items ?? []).map(String);
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} ${t('list.and')} ${list[list.length - 1]}`;
}

/**
 * Number of stars earned in a stars object.
 * @param {{passed?: boolean, short?: boolean, bonus?: boolean}|undefined} stars
 * @returns {number}
 */
export function starCountOf(stars) {
  return ['passed', 'short', 'bonus'].filter((k) => stars?.[k] === true).length;
}

/**
 * Topics line of a world card: the concept names of its levels, in level order,
 * each once, e.g. "Print, Variables, Data types, …".
 * @param {Array<{concept?: string}>} levels the world's levels
 * @param {(key: string, params?: object) => string} t
 * @returns {string}
 */
export function topicsLine(levels, t) {
  const seen = [];
  for (const l of levels ?? []) {
    if (l?.concept && !seen.includes(l.concept)) seen.push(l.concept);
  }
  return seen.map((c) => t(`concept.${c}`)).join(', ');
}

/**
 * One level node of a world card.
 * @param {object|undefined} level the level data (for its concept)
 * @param {number} id
 * @param {object} progress
 * @param {(key: string, params?: object) => string} t
 * @param {number[]} [ids]
 * @returns {{ id: number, state: 'passed'|'current'|'open'|'locked', stars: string, starCount: number,
 *   label: string, aria: string, href: string|null }}
 *   stars: "★★☆" for a passed level, '' otherwise; href: null for a locked level
 */
export function nodeView(level, id, progress, t, ids = DEFAULT_IDS) {
  const state = levelState(progress, id, ids);
  const entryStars = progress?.levels?.[String(id)]?.stars;
  const starCount = state === 'passed' ? starCountOf(entryStars) : 0;
  const label = level?.concept ? t(`concept.${level.concept}`) : '';
  const aria = t(`map.node.${state}`, { n: id, concept: label, stars: starCount });
  return {
    id,
    state,
    stars: state === 'passed' ? starsText(entryStars) : '',
    starCount,
    label,
    aria,
    href: state === 'locked' ? null : `#/level/${id}`,
  };
}

/**
 * The world cards of the map, in index.json order.
 * @param {{ worlds?: Array<{id: string, levelIds: number[]}>, levels?: object[] }} loaded from loadLevels
 * @param {object} progress
 * @param {(key: string, params?: object) => string} t
 * @param {number[]} [ids]
 * @returns {Array<{ id: string, title: string, topics: string, weight: number, locked: boolean,
 *   pill: string, note: string|null, nodes: ReturnType<typeof nodeView>[] }>}
 *   weight: number of levels (the card's share of the row)
 */
export function worldCards(loaded, progress, t, ids = DEFAULT_IDS) {
  const levels = loaded?.levels ?? [];
  const byId = new Map(levels.map((l) => [l.id, l]));
  const worlds = loaded?.worlds ?? [];
  return worlds.map((world, i) => {
    const levelIds = world.levelIds ?? [];
    const wp = worldProgress(progress, { id: world.id, levelIds }, ids);
    let note = null;
    if (wp.locked && wp.unlockAfter != null) {
      const after = byId.get(wp.unlockAfter);
      const prev = worlds[i - 1];
      note = after?.checkpoint === true && prev
        ? t('map.unlocksAfterCheckpoint', { world: t(`world.${prev.id}`), n: wp.unlockAfter })
        : t('map.unlocksAfter', { n: wp.unlockAfter });
    }
    return {
      id: world.id,
      title: t(`world.${world.id}`),
      topics: topicsLine(levelIds.map((id) => byId.get(id)), t),
      weight: levelIds.length,
      locked: wp.locked,
      pill: wp.locked ? t('map.worldLocked') : t('map.worldDone', { done: wp.done, total: wp.total }),
      note,
      nodes: levelIds.map((id) => nodeView(byId.get(id), id, progress, t, ids)),
    };
  });
}

/**
 * Welcome banner text and the Continue button target.
 * @param {object} progress
 * @param {{ levels?: object[] }} loaded
 * @param {string} lang
 * @param {(key: string, params?: object) => string} t
 * @param {number[]} [ids]
 * @returns {{ title: string, line: string, next: number, allDone: boolean, button: string, href: string }}
 */
export function welcomeView(progress, loaded, lang, t, ids = DEFAULT_IDS) {
  const isNew = Object.keys(progress?.levels ?? {}).length === 0;
  const name = firstName(progress?.student?.name);
  const next = nextLevelToPlay(progress, ids);
  const level = (loaded?.levels ?? []).find((l) => l.id === next);
  const title = pickText(level?.title, lang);
  const allDone = currentLevel(progress, ids) === null;
  let line;
  if (allDone) line = t('map.allDone', { total: ids.length });
  else line = t(isNew ? 'map.firstUp' : 'map.nextUp', { n: next, title });
  return {
    title: t(isNew ? 'map.welcomeNew' : 'map.welcome', { name }),
    line,
    next,
    allDone,
    // Everything passed: the main call to action is the report card (UX-8).
    button: allDone ? t('map.reportCta') : t('map.continue', { n: next }),
    href: allDone ? '#/report' : `#/level/${next}`,
  };
}

/**
 * Badge name in the current language.
 * @param {string} key e.g. 'for'
 * @param {(key: string, params?: object) => string} t
 * @returns {string}
 */
export function badgeName(key, t) {
  return t(`badge.${key}`);
}

/**
 * Footer line, e.g. "11 of 16 levels done · badges: Print, Variables".
 * Badges are the stored ones plus any earned since (awardBadges).
 * @param {object} progress
 * @param {(key: string, params?: object) => string} t
 * @param {number[]} [ids]
 * @returns {string}
 */
export function footerText(progress, t, ids = DEFAULT_IDS) {
  const done = ids.filter((id) => isPassed(progress, id)).length;
  const { badges } = awardBadges(progress ?? {});
  if (badges.length === 0) return t('map.footerNoBadges', { done, total: ids.length });
  return t('map.footer', { done, total: ids.length, badges: badges.map((k) => badgeName(k, t)).join(', ') });
}

/**
 * Total stars on offer, e.g. 48 for 16 levels.
 * @param {number[]} [ids]
 * @returns {number}
 */
export function maxStars(ids = DEFAULT_IDS) {
  return ids.length * STARS_PER_LEVEL;
}

/**
 * The badge line of the Level passed dialog (UI.md §4.4, Figma frame 4).
 * - a new badge that includes this level: { kind: 'new' } ("New badge: For Loop")
 * - else from nextBadgeHint: levels still missing → { kind: 'hint' }
 *   ("Pass levels 7 and 16 to earn the Problem Solver badge."), none missing →
 *   { kind: 'earned' } ("For Loop badge earned.")
 * - no badge includes the level → null
 * `text` is plain; `html` is escaped with the badge name in <strong>.
 * @param {object} progress progress after the run
 * @param {number} levelId
 * @param {string[]} newBadges from awardBadges for this run
 * @param {(key: string, params?: object) => string} t
 * @returns {{ kind: 'new'|'hint'|'earned', badges: string[], text: string, html: string }|null}
 */
export function badgeLine(progress, levelId, newBadges, t) {
  const mine = badgesForLevel(levelId);
  const fresh = (newBadges ?? []).filter((k) => mine.includes(k));
  const make = (kind, badges, key, params = {}) => {
    const name = badges.map((k) => badgeName(k, t));
    const joined = joinList(name, t);
    const text = t(key, { ...params, badge: joined });
    const marker = '\u0000badge\u0000';
    const html = escapeHtml(t(key, { ...params, badge: marker }))
      .replace(marker, joinList(name.map((n) => `<strong>${escapeHtml(n)}</strong>`), t));
    return { kind, badges, text, html };
  };
  if (fresh.length > 0) return make('new', fresh, fresh.length > 1 ? 'pass.badgeNewMany' : 'pass.badgeNew');
  const hint = nextBadgeHint(progress, levelId);
  if (!hint) return null;
  if (hint.missing.length === 0) return make('earned', [hint.key], 'pass.badgeEarned');
  return make('hint', [hint.key], hint.missing.length > 1 ? 'pass.badgeHintMany' : 'pass.badgeHintOne', {
    levels: joinList(hint.missing, t),
  });
}

/**
 * Whether pressing Next level after a pass opens the Checkpoint save dialog
 * (UI.md §4.4, SRS FR-27). Follows the level data (`checkpoint: true`).
 * @param {{ checkpoint?: boolean }|null|undefined} level
 * @returns {boolean}
 */
export function needsCheckpoint(level) {
  return level?.checkpoint === true;
}

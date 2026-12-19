// Pure helpers for presenter mode (UI.md §4.6, FR-37, FR-38). No DOM, so they
// can be unit tested in Node.
import { canOpenLevel } from '../store/unlock.js';
import { normalizeHash } from '../router.js';

/** Levels in the workshop. */
export const LEVEL_COUNT = 16;

/** Largest root scale (150%, FR-37). */
export const MAX_SCALE = 1.5;

/** Panel width in CSS px of the scaled layout. */
export const PANEL_CSS_WIDTH = 260;

/** Smallest app area (CSS px) the screens are designed for at this scale. */
export const MIN_APP_WIDTH = 1100;
export const MIN_APP_HEIGHT = 760; // above the 720 / 740 px short-screen media queries

/**
 * True for Ctrl+Shift+P (Cmd+Shift+P on a Mac) and the fallback Ctrl+Alt+P
 * (Cmd+Option+P): Edge opens an InPrivate window on Ctrl+Shift+P, so the page
 * may never see it. Uses `code` so it works with the BM or any other keyboard
 * layout; falls back to `key` when `code` is missing.
 * @param {{ ctrlKey?: boolean, metaKey?: boolean, shiftKey?: boolean, altKey?: boolean, code?: string, key?: string }} e
 * @returns {boolean}
 */
export function isPresenterShortcut(e) {
  if (!e) return false;
  if (!e.ctrlKey && !e.metaKey) return false;
  if (!!e.shiftKey === !!e.altKey) return false; // exactly one of Shift / Alt
  if (e.code) return e.code === 'KeyP';
  return String(e.key ?? '').toLowerCase() === 'p';
}

/**
 * Whole level number within 1..max; anything else becomes `fallback`.
 * @param {unknown} value
 * @param {number} [fallback] returned for NaN / non-numbers
 * @param {number} [max]
 * @returns {number}
 */
export function clampLevel(value, fallback = 1, max = LEVEL_COUNT) {
  const n = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '') ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(1, Math.trunc(n)));
}

/**
 * The level number in a '#/level/:id' hash, or null for any other route.
 * @param {string} hash
 * @param {number} [max]
 * @returns {number|null}
 */
export function routeLevelId(hash, max = LEVEL_COUNT) {
  const m = /^#\/level\/(\d{1,2})$/.exec(normalizeHash(hash));
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= max ? n : null;
}

/**
 * Level route guard: a level opens when the student may open it, or while
 * presenter mode is on (nothing is written to the progress for that).
 * @param {object} progress
 * @param {number} id
 * @param {boolean} presenterOn
 * @param {number[]} [ids]
 * @returns {boolean}
 */
export function canEnterLevel(progress, id, presenterOn, ids) {
  return presenterOn === true || canOpenLevel(progress, id, ids);
}

/**
 * Root scale and sizes for presenter mode. The app and the panel are laid out
 * in a virtual canvas of (viewport / scale) CSS px: up to 150%, less when the
 * screen is too small to keep the app area at least MIN_APP_WIDTH × MIN_APP_HEIGHT.
 * Never below 100%.
 * @param {number} viewW viewport width in px
 * @param {number} viewH viewport height in px
 * @returns {{ scale: number, panelPx: number, appCssWidth: number, appCssHeight: number }}
 */
export function presenterLayout(viewW, viewH) {
  const w = Number(viewW) > 0 ? Number(viewW) : 1366;
  const h = Number(viewH) > 0 ? Number(viewH) : 768;
  const raw = Math.min(MAX_SCALE, w / (MIN_APP_WIDTH + PANEL_CSS_WIDTH), h / MIN_APP_HEIGHT);
  const scale = Math.max(1, Math.floor(raw * 100) / 100);
  const panelPx = Math.round(PANEL_CSS_WIDTH * scale);
  return { scale, panelPx, appCssWidth: (w - panelPx) / scale, appCssHeight: h / scale };
}

/**
 * Which code the solution box shows.
 * @param {{ solution?: string, bonusSolution?: string }|undefined} level
 * @param {'solution'|'bonus'|null} which
 * @returns {string} '' when nothing is shown or the level has no such code
 */
export function solutionText(level, which) {
  if (!level) return '';
  if (which === 'solution') return typeof level.solution === 'string' ? level.solution : '';
  if (which === 'bonus') return typeof level.bonusSolution === 'string' ? level.bonusSolution : '';
  return '';
}

/**
 * Option text for the level selector, e.g. "Level 4 · Today's menu".
 * @param {number} id
 * @param {{ title?: {en?: string, ms?: string} }|undefined} level
 * @param {string} lang
 * @param {(key: string, params?: object) => string} t
 * @returns {string}
 */
export function levelOptionLabel(id, level, lang, t) {
  const title = level?.title?.[lang] || level?.title?.en || '';
  return title ? t('presenter.levelOption', { n: id, title }) : t('presenter.levelOptionBare', { n: id });
}

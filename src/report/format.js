// Formatting helpers for the report card and its file name (SDD §10.1, FR-29, FR-30).
// Pure functions, no DOM, no Intl: output is identical on every lab PC.

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_BM = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];

/** True when `lang` asks for Bahasa Malaysia ('ms' or 'bm'). */
function isBm(lang) {
  return lang === 'ms' || lang === 'bm';
}

/**
 * Make a string safe for a file name: trim, whitespace runs to `_`, drop every
 * character outside A–Z a–z 0–9 `_` `-`, collapse repeated `_`, trim `_` from both ends.
 * @param {unknown} s
 * @param {string} fallback returned when nothing is left
 * @returns {string}
 */
export function safeNamePart(s, fallback) {
  const v = String(s ?? '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return v || fallback;
}

/**
 * Report card file name: `CherryPy_<Name>_<Class>.html`.
 * @param {{ name?: string, class?: string }} student
 * @returns {string}
 */
export function reportFileName(student) {
  return `CherryPy_${safeNamePart(student?.name, 'Student')}_${safeNamePart(student?.class, 'Class')}.html`;
}

/**
 * Human duration, rounded down to whole minutes.
 * EN: "0 min", "25 min", "3 h 05 min". BM: "0 min", "25 min", "3 j 05 min".
 * @param {number} totalSec
 * @param {string} lang 'en' or 'ms'
 * @returns {string}
 */
export function formatDuration(totalSec, lang) {
  const sec = Number(totalSec);
  if (!Number.isFinite(sec) || sec < 0) return '0 min';
  const minutes = Math.floor(sec / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, '0');
  return `${h} ${isBm(lang) ? 'j' : 'h'} ${m} min`;
}

/**
 * Date as "15 Jan 2027" with month names from a fixed table (BM: Mac, Mei, Ogo, Okt, Dis).
 * A date-only ISO string ("2027-01-15") is read as a local date, not UTC.
 * @param {Date|string} date
 * @param {string} lang 'en' or 'ms'
 * @returns {string} '' when the date is invalid
 */
export function formatDate(date, lang) {
  let d;
  if (date instanceof Date) {
    d = date;
  } else {
    const str = String(date ?? '');
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(str);
  }
  if (Number.isNaN(d.getTime())) return '';
  const months = isBm(lang) ? MONTHS_BM : MONTHS_EN;
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Escape text for HTML: & < > " ' become entities. null/undefined become ''.
 * @param {unknown} s
 * @returns {string}
 */
export function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Three stars in order passed, short, bonus: ★ when earned, ☆ otherwise.
 * @param {{ passed?: boolean, short?: boolean, bonus?: boolean }} stars
 * @returns {string}
 */
export function starString(stars) {
  return ['passed', 'short', 'bonus'].map((k) => (stars?.[k] ? '★' : '☆')).join('');
}

/**
 * How many of the three stars are earned (0..3).
 * @param {{ passed?: boolean, short?: boolean, bonus?: boolean }} stars
 * @returns {number}
 */
export function starCount(stars) {
  return ['passed', 'short', 'bonus'].filter((k) => stars?.[k]).length;
}

/**
 * Total time spent across all levels, in seconds. Missing values count as 0.
 * @param {{ levels?: Record<string, { timeSpentSec?: number }> }} progress
 * @returns {number}
 */
export function totalTimeSec(progress) {
  return Object.values(progress?.levels ?? {}).reduce(
    (sum, lv) => sum + (Number(lv?.timeSpentSec) || 0),
    0,
  );
}

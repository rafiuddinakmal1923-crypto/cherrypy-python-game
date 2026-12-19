// Students saved on this PC (UX-5, QA-14, PROD-11): list them for the login
// screen and spot a likely typo before an empty profile is created.
// No DOM; the storage object is passed in so it can be tested with a fake.
import { progressIdFromKey, validateProgress, migrate, cleanField, studentId } from '../store/store.js';
import { DEFAULT_IDS } from '../store/unlock.js';

/** Most students offered on the login screen. */
export const MAX_SAVED_STUDENTS = 6;

/**
 * Summary of one valid progress record, shaped like `store.lastSummary()` plus `updatedAt`.
 * @param {object} p a valid progress object
 * @returns {{ id: string, name: string, school: string, class: string, lang: string, levelReached: number, passed: number, stars: number, updatedAt: string }}
 */
export function summarizeProgress(p) {
  let highestPassed = 0;
  let passed = 0;
  let stars = 0;
  for (const key of Object.keys(p.levels)) {
    const e = p.levels[key];
    if (e.status === 'passed') {
      highestPassed = Math.max(highestPassed, Number(key));
      passed += 1;
    }
    stars += Object.values(e.stars).filter(Boolean).length;
  }
  const max = DEFAULT_IDS.length;
  return {
    id: p.student.id,
    name: p.student.name,
    school: p.student.school,
    class: p.student.class,
    lang: p.lang,
    levelReached: highestPassed === 0 ? 1 : Math.min(highestPassed + 1, max),
    passed,
    stars,
    updatedAt: p.updatedAt,
  };
}

/**
 * Students whose progress is saved in `storage`, most recently updated first.
 * Keys that are not a valid progress record are ignored (the "last student"
 * pointer, `.unreadable-` copies, damaged records). Never throws.
 * @param {Storage|{ length: number, key: (i: number) => string|null, getItem: (k: string) => string|null }|null|undefined} storage
 * @param {number} [max]
 * @returns {ReturnType<typeof summarizeProgress>[]}
 */
export function listSavedStudents(storage, max = MAX_SAVED_STUDENTS) {
  if (!storage) return [];
  const out = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      const id = progressIdFromKey(key);
      if (id === null) continue;
      try {
        const p = migrate(JSON.parse(storage.getItem(key)));
        if (!p || validateProgress(p).length > 0 || p.student.id !== id) continue;
        out.push(summarizeProgress(p));
      } catch {
        // an unreadable record is simply not offered
      }
    }
  } catch {
    return [];
  }
  out.sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
  return out.slice(0, Math.max(0, max));
}

/**
 * Levenshtein edit distance between two strings.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function editDistance(a, b) {
  const s = [...String(a)];
  const t = [...String(b)];
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;
  let prev = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const cur = [i];
    for (let j = 1; j <= t.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[t.length];
}

/** Lower-case and drop every space, so "4  Bestari" and "4bestari" compare equal. */
function squash(v) {
  return String(v ?? '').toLowerCase().replace(/\s+/g, '');
}

/** Names this short (letters, spaces ignored) are only a near match at edit distance 1 (QA2-3, AP2-11). */
export const SHORT_NAME_LETTERS = 5;

/**
 * Largest edit distance that still counts as a typo for two squashed names.
 * @param {string} a
 * @param {string} b
 * @returns {number} 1 when either name has 5 letters or fewer, else 2
 */
export function nearDistanceLimit(a, b) {
  return Math.min([...a].length, [...b].length) <= SHORT_NAME_LETTERS ? 1 : 2;
}

/**
 * Whether a typed login is probably an existing student with a typo: same
 * school and class (ignoring case and spaces) and a name that is equal
 * ignoring case and spaces, or within edit distance 2 (1 when either name has
 * 5 letters or fewer, so Aina / Alia are not confused). An identical id is NOT a
 * near match: logging in with it simply continues that student.
 * @param {{ name: string, school: string, class: string }} typed
 * @param {{ id?: string, name: string, school: string, class: string }} existing
 * @returns {boolean}
 */
export function isNearMatch(typed, existing) {
  const t = { name: cleanField(typed?.name), school: cleanField(typed?.school), class: cleanField(typed?.class) };
  if (!t.name || !t.school || !t.class || !existing) return false;
  const eid = existing.id ?? studentId(existing);
  if (studentId(t) === eid) return false;
  if (squash(t.school) !== squash(existing.school) || squash(t.class) !== squash(existing.class)) return false;
  const a = squash(t.name);
  const b = squash(existing.name);
  return a === b || editDistance(a, b) <= nearDistanceLimit(a, b);
}

/**
 * The saved student a typed login probably means (the most recent one), or null.
 * @param {{ name: string, school: string, class: string }} typed
 * @param {Array<{ id?: string, name: string, school: string, class: string }>} students
 * @returns {object|null}
 */
export function findNearMatch(typed, students) {
  for (const s of students ?? []) if (isNearMatch(typed, s)) return s;
  return null;
}

/**
 * The saved student with exactly this login (same student id), or null.
 * @param {{ name: string, school: string, class: string }} typed
 * @param {Array<{ id: string }>} students
 * @returns {object|null}
 */
export function findExact(typed, students) {
  const id = studentId({ name: cleanField(typed?.name), school: cleanField(typed?.school), class: cleanField(typed?.class) });
  return (students ?? []).find((s) => s.id === id) ?? null;
}

/** Saved students shown on the login screen before "Show all". */
export const VISIBLE_SAVED_STUDENTS = 3;

/**
 * How many saved-student cards are visible: at most 3 until "Show all" (QA2-4).
 * @param {number} total saved students
 * @param {boolean} expanded "Show all" was pressed
 * @param {number} [limit]
 * @returns {{ visible: number, hidden: number }}
 */
export function visibleSavedCount(total, expanded, limit = VISIBLE_SAVED_STUDENTS) {
  const n = Math.max(0, Number(total) || 0);
  const visible = expanded ? n : Math.min(n, limit);
  return { visible, hidden: n - visible };
}

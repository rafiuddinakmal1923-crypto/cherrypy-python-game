// Error translator (SDD 8). Turns a run result's `error` into a friendly,
// language-aware message. Never throws, whatever it is given.
import en from '../i18n/en.json';
import ms from '../i18n/ms.json';
import { PATTERNS } from './patterns.js';

const DICTS = { en, ms };

/** Names a beginner might mistype: Python built-ins, constants and keywords. */
export const PY_BUILTINS = [
  'print', 'len', 'range', 'int', 'float', 'str', 'bool', 'input', 'round', 'abs',
  'min', 'max', 'sum', 'type', 'list', 'True', 'False', 'None',
  'if', 'elif', 'else', 'for', 'while', 'in', 'and', 'or', 'not', 'def', 'return',
  'break', 'continue', 'pass',
];

/** Built-ins a student has met; the only ones "Did you mean" may suggest. */
const SUGGESTABLE_BUILTINS = [
  'print', 'len', 'range', 'int', 'float', 'str', 'bool', 'round', 'abs', 'min', 'max', 'sum', 'type', 'list',
];

/** Constants suggested only for a capital-letter slip (`true` -> `True`), never as a spelling guess. */
const CASE_ONLY = ['True', 'False'];

/** Every command robo.py can provide (robo.GAME_FUNCTIONS); a level only offers some of them. */
export const GAME_FUNCTIONS = [
  'move', 'check', 'is_ripe', 'pick', 'wait', 'throw', 'water',
  'tank_level', 'next_customer', 'serve', 'give_change',
];

/**
 * Levenshtein edit distance between two strings.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function levenshtein(a, b) {
  a = String(a);
  b = String(b);
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

const NAME = '[A-Za-z_][A-Za-z0-9_]*';
const ASSIGN = new RegExp(`^\\s*(${NAME})\\s*(?://|\\*\\*|<<|>>|[-+*/%@&|^])?=(?!=)`);
const FOR_IN = new RegExp(`^\\s*for\\s+(${NAME})\\s+in\\b`);
const DEF = new RegExp(`^\\s*def\\s+(${NAME})\\s*\\(`);

/**
 * Names the student creates: `name =`, `name += ...`, `for name in`, `def name(`.
 * @param {string} code
 * @returns {string[]} unique, in order of appearance
 */
export function namesFromCode(code) {
  const out = [];
  if (typeof code !== 'string') return out;
  for (const line of code.split(/\r?\n/)) {
    const m = ASSIGN.exec(line) || FOR_IN.exec(line) || DEF.exec(line);
    if (m && !out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

/**
 * Best "did you mean" candidate for an unknown name, or null.
 * A case-insensitive exact match wins; otherwise the closest name within
 * distance 2 (distance 1 for names of 3 letters or fewer). Ties go to the
 * earliest candidate, so callers pass them in priority order.
 * @param {string} name
 * @param {string[]} candidates
 * @returns {string|null}
 */
export function suggestName(name, candidates) {
  if (typeof name !== 'string' || !name || !Array.isArray(candidates)) return null;
  const pool = candidates.filter((c) => typeof c === 'string' && c && c !== name);
  const lower = name.toLowerCase();
  const sameLetters = pool.find((c) => c.toLowerCase() === lower);
  if (sameLetters) return sameLetters;
  // One-letter names never get a spelling guess (`i` is not a typo of `in`).
  const limit = name.length > 3 ? 2 : name.length > 1 ? 1 : 0;
  let best = null;
  let bestDist = Infinity;
  for (const c of pool) {
    const d = levenshtein(name, c);
    if (d <= limit && d < bestDist) {
      best = c;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Message text for `err.<key>` with {placeholders} filled in.
 * Unknown language falls back to English; a key missing in BM falls back to
 * English; unknown placeholders are left as they are.
 * @param {string} lang 'en' | 'ms'
 * @param {string} key key without the "err." prefix
 * @param {Record<string, string|number>} [params]
 * @returns {string}
 */
export function format(lang, key, params = {}) {
  const full = `err.${key}`;
  const dict = DICTS[lang] || en;
  const template = dict[full] ?? en[full] ?? full;
  return template.replace(/\{(\w+)\}/g, (whole, p) =>
    params && Object.hasOwn(params, p) && params[p] != null ? String(params[p]) : whole,
  );
}

/**
 * Translate a run result's error into a friendly message.
 * @param {{type?: string, message?: string, line?: number|null, raw?: string}|null|undefined} error
 * @param {{lang?: string, levelApi?: string[], studentNames?: string[], concept?: string}} [opts]
 *   concept is the level's `concept` (e.g. 'while'); it picks the loop example in the timeout message.
 * @returns {{key: string, line: number|null, params: object, message: string, raw: string}|null}
 */
export function translate(error, options) {
  if (error == null) return null;
  const { lang = 'en', levelApi = [], studentNames = [], concept = '' } = options ?? {};
  const e = typeof error === 'object' ? error : { message: String(error) };
  const norm = {
    type: typeof e.type === 'string' ? e.type : '',
    message: typeof e.message === 'string' ? e.message : '',
  };
  const line = typeof e.line === 'number' && Number.isFinite(e.line) ? e.line : null;
  const raw = typeof e.raw === 'string' ? e.raw : norm.message;
  norm.raw = raw;
  norm.line = line;

  let key = null;
  let params = {};
  try {
    for (const p of PATTERNS) {
      const hit = p.test(norm);
      if (hit) {
        key = p.key;
        params = { ...hit };
        break;
      }
    }
  } catch {
    key = null;
  }

  if (key === 'name') {
    const api = asList(levelApi);
    const mine = asList(studentNames);
    if (GAME_FUNCTIONS.includes(params.name) && !api.includes(params.name) && !mine.includes(params.name)) {
      key = 'name_other_level';
    } else {
      // Never keywords or None/pass: a novice has not met them. A capital-letter
      // slip is found first (`true` is `True`, not a typo of `str`); built-ins
      // are only a spelling guess when they start with the same letter.
      const first = params.name[0].toLowerCase();
      const builtins = SUGGESTABLE_BUILTINS.filter((b) => b[0] === first);
      const names = [...new Set([...mine, ...api, ...SUGGESTABLE_BUILTINS, ...CASE_ONLY])];
      const sameLetters = names.find((c) => c !== params.name && c.toLowerCase() === params.name.toLowerCase());
      const suggest =
        sameLetters ?? suggestName(params.name, [...new Set([...mine, ...api, ...builtins])]);
      if (suggest) {
        key = suggest.toLowerCase() === params.name.toLowerCase() ? 'name_case' : 'name_typo';
        params.suggest = suggest;
      } else {
        key = 'name_undefined';
      }
    }
  }
  if (key === 'timeout' && concept === 'while') key = 'timeout_while';
  if (key === 'need_block' || key === 'need_indent') {
    const m = /on line (\d+)/.exec(norm.message);
    if (m) params.opener = Number(m[1]);
  }
  if (!key) key = 'generic';
  params.n = line;

  // Without a line number, messages that print "line {n}" would show a raw
  // placeholder, so use the plain fallback instead.
  if (line == null && (en[`err.${key}`] || '').includes('{n}')) key = 'generic_noline';

  return { key, line, params, message: format(lang, key, params), raw };
}

function asList(x) {
  return Array.isArray(x) ? x.filter((s) => typeof s === 'string') : [];
}

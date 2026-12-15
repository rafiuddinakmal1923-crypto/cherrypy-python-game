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
 * @param {{lang?: string, levelApi?: string[], studentNames?: string[]}} [opts]
 * @returns {{key: string, line: number|null, params: object, message: string, raw: string}|null}
 */
export function translate(error, options) {
  if (error == null) return null;
  const { lang = 'en', levelApi = [], studentNames = [] } = options ?? {};
  const e = typeof error === 'object' ? error : { message: String(error) };
  const norm = {
    type: typeof e.type === 'string' ? e.type : '',
    message: typeof e.message === 'string' ? e.message : '',
  };
  const line = typeof e.line === 'number' && Number.isFinite(e.line) ? e.line : null;
  const raw = typeof e.raw === 'string' ? e.raw : norm.message;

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
    const candidates = [...new Set([...asList(studentNames), ...asList(levelApi), ...PY_BUILTINS])];
    const suggest = suggestName(params.name, candidates);
    if (suggest) {
      key = 'name_typo';
      params.suggest = suggest;
    } else {
      key = 'name_undefined';
    }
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

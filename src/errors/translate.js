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

const COND_WORDS = new Set(['True', 'False', 'None', 'and', 'or', 'not', 'in', 'is', 'if', 'else']);

/**
 * The variable a while loop waits on that the loop body never changes, e.g.
 * `tank` for `while tank > 0:` with no `tank = ...` inside. Looks at the first
 * while loop. Game commands such as tank_level() are not variables.
 * (harness.py does the same with the AST for errors raised while running;
 * this copy serves the timeout, where the worker is killed.)
 * @param {string} code
 * @returns {string|null}
 */
export function whileVariable(code) {
  if (typeof code !== 'string') return null;
  const lines = code.split(/\r?\n/);
  const at = lines.findIndex((l) => /^\s*while\b.*:\s*(#.*)?$/.test(l));
  if (at < 0) return null;
  const indent = (l) => /^\s*/.exec(l)[0].length;
  const base = indent(lines[at]);
  const body = [];
  for (let i = at + 1; i < lines.length; i++) {
    if (lines[i].trim() === '') continue;
    if (indent(lines[i]) <= base) break;
    body.push(lines[i].replace(/#.*$/, ''));
  }
  const cond = lines[at].replace(/^\s*while\b/, '').replace(/:\s*(#.*)?$/, '').replace(/(["']).*?\1/g, '');
  const names = [...cond.matchAll(/([A-Za-z_][A-Za-z0-9_]*)(\s*\()?/g)]
    .filter((m) => !m[2] && !COND_WORDS.has(m[1]))
    .map((m) => m[1]);
  const text = body.join('\n');
  return (
    names.find((n) => !new RegExp(`(^|[^\\w.])${n}\\s*(?://|\\*\\*|[-+*/%])?=(?!=)`, 'm').test(text)) ?? null
  );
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
 * @param {{lang?: string, levelApi?: string[], studentNames?: string[], concept?: string, code?: string, solution?: string}} [opts]
 *   concept is the level's `concept` (e.g. 'while'); it picks the loop example in the timeout message.
 *   code is the student's code; on a while level it lets the message name the variable the loop never changes.
 *   solution is the level's reference solution; the while hints take the step size (`tank - 2`) from it.
 * @returns {{key: string, line: number|null, params: object, message: string, raw: string}|null}
 */
export function translate(error, options) {
  if (error == null) return null;
  const { lang = 'en', levelApi = [], studentNames = [], concept = '', code = '', solution = '' } = options ?? {};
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
      let suggest =
        sameLetters ?? suggestName(params.name, [...new Set([...mine, ...api, ...builtins])]);
      // `price == 3` or `prit = 3`: the student is storing or comparing a value, so a game command
      // or built-in is never the fix; only one of their own names is.
      const src = codeLine(code, line);
      const before = new RegExp(`^\\s*${params.name}\\s*==(?!=)\\s*([^#]*?)\\s*(?:#.*)?$`).exec(src);
      if (before) {
        key = 'equals_statement';
        params.value = before[1] || '0';
        suggest = null;
      } else if (suggest && !mine.includes(suggest) && new RegExp(`\\b${params.name}\\s*==?(?!=)`).test(src)) {
        suggest = null;
      }
      if (before) {
        // key is already equals_statement
      } else if (suggest) {
        key = suggest.toLowerCase() === params.name.toLowerCase() ? 'name_case' : 'name_typo';
        params.suggest = suggest;
      } else {
        key = 'name_undefined';
      }
    }
  }
  if (key === 'timeout' && concept === 'while') key = 'timeout_while';
  // A loop that never changes its variable, or changes it the wrong way: name it. On a while level
  // always; on any other level (the capstone) when the code has a while loop and the error is in it.
  let cause = null;
  if (['timeout', 'timeout_while', 'row_end', 'action_limit'].includes(key) && inWhileLoop(code, concept, key, line)) {
    const v = (typeof e.whileVar === 'string' && e.whileVar) || whileVariable(code);
    if (v) {
      params.var = v;
      params.op = whileStep(code, v);
      params.step = solutionStep(solution, v);
      if (key === 'timeout_while' || key === 'timeout') key = 'while_stuck';
      else cause = 'while_cause';
    } else {
      const wrong = whileWrongWay(code);
      if (wrong) {
        params.var = wrong.var;
        params.cond = wrong.cond;
        params.op = wrong.want;
        params.step = solutionStep(solution, wrong.var);
        cause = wrong.want === '-' ? 'while_wrong_bigger' : 'while_wrong_smaller';
      }
    }
  }
  if (key === 'need_block' || key === 'need_indent') {
    const m = /on line (\d+)/.exec(norm.message);
    if (m) params.opener = Number(m[1]);
  }
  if (!key) key = 'generic';
  params.n = line;

  // Without a line number, messages that print "line {n}" would show a raw
  // placeholder, so use the plain fallback instead.
  if (line == null && (key === 'generic' || (en[`err.${key}`] || '').includes('{n}'))) key = 'generic_noline';

  let message = format(lang, key, params);
  if (cause) message += ` ${format(lang, cause, params)}`;
  return { key, line, params, message, raw };
}

/**
 * One line (1-based) of the student's code, or '' when there is none.
 * @param {string} code
 * @param {number|null} line
 * @returns {string}
 */
function codeLine(code, line) {
  if (typeof code !== 'string' || line == null) return '';
  return code.split(/\r?\n/)[line - 1] ?? '';
}

/**
 * Whether the while-loop hints apply: on a `while` level always; elsewhere only when the code has a
 * while loop and the error is a timeout or happened on a line inside that loop (so a RowEnd in an
 * earlier `for` loop never blames the while loop).
 * @param {string} code
 * @param {string} concept
 * @param {string} key
 * @param {number|null} line
 * @returns {boolean}
 */
function inWhileLoop(code, concept, key, line) {
  if (concept === 'while') return key !== 'timeout';
  if (typeof code !== 'string') return false;
  const lines = code.split(/\r?\n/);
  const at = lines.findIndex((l) => /^\s*while\b.*:\s*(#.*)?$/.test(l));
  if (at < 0) return false;
  if (key === 'timeout') return true;
  if (line == null) return false;
  const indent = (l) => /^\s*/.exec(l)[0].length;
  let end = at;
  for (let i = at + 1; i < lines.length; i++) {
    if (lines[i].trim() === '') continue;
    if (indent(lines[i]) <= indent(lines[at])) break;
    end = i;
  }
  return line - 1 >= at && line - 1 <= end;
}

/**
 * Which way the example line in the while hints should step `v`: "-" when the
 * loop waits for it to go down (`while tank > 0:`), "+" otherwise
 * (`while basket < 8:`).
 * @param {string} code
 * @param {string} v
 * @returns {'+'|'-'}
 */
export function whileStep(code, v) {
  const head = typeof code === 'string' ? code.split(/\r?\n/).find((l) => /^\s*while\b/.test(l)) : null;
  if (!head) return '+';
  const down = new RegExp(`\\b${v}\\s*>=?|[<]=?\\s*${v}\\b`);
  return down.test(head) ? '-' : '+';
}

/**
 * The number the level's own solution steps `v` by (`tank = tank - 2` gives 2); 1 when unknown.
 * @param {string} solution reference solution code
 * @param {string} v
 * @returns {number}
 */
export function solutionStep(solution, v) {
  if (typeof solution !== 'string' || !v) return 1;
  const m =
    new RegExp(`\\b${v}\\s*=\\s*${v}\\s*[-+]\\s*(\\d+)\\b`).exec(solution) ||
    new RegExp(`\\b${v}\\s*[-+]=\\s*(\\d+)\\b`).exec(solution);
  return m ? Number(m[1]) : 1;
}

/**
 * A while loop whose variable changes, but the wrong way for its condition
 * (`while tank > 0:` with `tank = tank + 2`). Looks at the first while loop.
 * @param {string} code
 * @returns {{var: string, cond: string, want: '+'|'-'}|null} want is the way it should go
 */
export function whileWrongWay(code) {
  if (typeof code !== 'string') return null;
  const lines = code.split(/\r?\n/);
  const at = lines.findIndex((l) => /^\s*while\b.*:\s*(#.*)?$/.test(l));
  if (at < 0) return null;
  const indent = (l) => /^\s*/.exec(l)[0].length;
  const base = indent(lines[at]);
  const body = [];
  for (let i = at + 1; i < lines.length; i++) {
    if (lines[i].trim() === '') continue;
    if (indent(lines[i]) <= base) break;
    body.push(lines[i].replace(/#.*$/, ''));
  }
  const text = body.join('\n');
  const cond = lines[at].replace(/^\s*while\b/, '').replace(/:\s*(#.*)?$/, '').trim();
  const bare = cond.replace(/(["']).*?\1/g, '');
  // Only `<`, `<=`, `>`, `>=` say which way the variable must go; `!=` and `==` do not.
  if (!/[<>]/.test(bare)) return null;
  const names = [...bare.matchAll(/([A-Za-z_][A-Za-z0-9_]*)(\s*\()?/g)]
    .filter((m) => !m[2] && !COND_WORDS.has(m[1]))
    .map((m) => m[1]);
  for (const n of new Set(names)) {
    const up = new RegExp(`\\b${n}\\s*(?:=\\s*${n}\\s*\\+|\\+=)`).test(text);
    const down = new RegExp(`\\b${n}\\s*(?:=\\s*${n}\\s*-|-=)`).test(text);
    if (!up && !down) continue;
    const want = whileStep(lines[at], n);
    if (want === '-' && up && !down) return { var: n, cond, want };
    if (want === '+' && down && !up) return { var: n, cond, want };
  }
  return null;
}

function asList(x) {
  return Array.isArray(x) ? x.filter((s) => typeof s === 'string') : [];
}

// Level checker (SDD §6.3, LEVELS.md "How levels work"): errors first, then the first
// failing check in listed order; three independent stars kept once earned.
import { checkOne, codeLines } from './rules.js';

/**
 * Evaluate checks against the run results of every scenario.
 * @param {object} level level JSON (uses `scenarios`)
 * @param {object[]} results run results, one per scenario (any order)
 * @param {string} code student code
 * @param {object[]} checks checks to apply, in feedback order
 * @returns {{passed: boolean, reason: string|null, scenarioId: string|null, error: object|null}}
 */
export function evaluate(level, results, code, checks) {
  const scenarios = level.scenarios ?? [];
  const byId = new Map((results ?? []).map((r) => [r?.scenario, r]));
  const missing = { type: 'InternalError', message: 'No result for scenario' };

  for (const s of scenarios) {
    const r = byId.get(s.id);
    const error = r ? r.error : missing;
    if (error) return { passed: false, reason: error.type, scenarioId: s.id, error };
  }
  for (const c of checks ?? []) {
    for (const s of scenarios) {
      if (c.scenario && c.scenario !== s.id) continue;
      if (!checkOne(c, byId.get(s.id), code)) {
        return { passed: false, reason: c.reason, scenarioId: s.id, error: null };
      }
    }
  }
  return { passed: true, reason: null, scenarioId: null, error: null };
}

/**
 * Grade one run: three independent stars plus feedback for the first failure.
 * @param {object} level
 * @param {string} code
 * @param {object[]} results
 * @returns {{passed: boolean, short: boolean, bonus: boolean, lines: number, feedback: object}}
 */
export function grade(level, code, results) {
  const feedback = evaluate(level, results, code, level.checks ?? []);
  const passed = feedback.passed;
  const lines = codeLines(code);
  const short = passed && lines <= level.lineTarget;
  const bonus =
    passed &&
    evaluate(level, results, code, [...(level.checks ?? []), ...(level.bonus?.checks ?? [])]).passed;
  return { passed, short, bonus, lines, feedback };
}

/**
 * Number of stars earned.
 * @param {{passed?: boolean, short?: boolean, bonus?: boolean}} stars
 * @returns {number}
 */
export function starCount(stars) {
  return [stars?.passed, stars?.short, stars?.bonus].filter(Boolean).length;
}

/**
 * Merge a run's stars into the best stars so far (stars are kept once earned).
 * @param {object|undefined} best
 * @param {object|undefined} run
 * @returns {{passed: boolean, short: boolean, bonus: boolean}}
 */
export function mergeStars(best, run) {
  const k = (name) => Boolean(best?.[name] || run?.[name]);
  return { passed: k('passed'), short: k('short'), bonus: k('bonus') };
}

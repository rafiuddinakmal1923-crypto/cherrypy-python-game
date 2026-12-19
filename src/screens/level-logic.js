// Pure (no DOM) logic of the level screen: hints, test chips, run outcome,
// output texts and progress updates. Kept apart so it can be unit tested.
import { evaluate, grade, mergeStars } from '../checker/checker.js';
import { translate, namesFromCode } from '../errors/translate.js';

/**
 * How many hints (1 to 3) are available. Hint 1 is always open; hint n opens
 * after n-1 failed runs or 60*(n-1) seconds.
 * @param {{failedRuns?: number, secondsOpen?: number}} [state]
 * @returns {1|2|3}
 */
export function hintsUnlocked({ failedRuns = 0, secondsOpen = 0 } = {}) {
  let n = 1;
  for (const k of [2, 3]) {
    if (failedRuns >= k - 1 || secondsOpen >= 60 * (k - 1)) n = k;
  }
  return n;
}

/**
 * Seconds until the next hint opens by time, or null when all are open.
 * @param {{failedRuns?: number, secondsOpen?: number}} [state]
 * @returns {number|null}
 */
export function secondsUntilNextHint({ failedRuns = 0, secondsOpen = 0 } = {}) {
  const n = hintsUnlocked({ failedRuns, secondsOpen });
  if (n >= 3) return null;
  return Math.max(0, 60 * n - secondsOpen);
}

/**
 * Text in the wanted language, falling back to English, then ''.
 * @param {{en?: string, ms?: string}|null|undefined} textObj
 * @param {string} lang
 * @returns {string}
 */
export function pickText(textObj, lang) {
  return textObj?.[lang] ?? textObj?.en ?? '';
}

// Rules that look at the code, not at one scenario's run: they say nothing about a test chip.
const CODE_RULES = new Set(['code_contains', 'code_lines_max']);

/**
 * One chip per scenario, in level order. Code-only checks are left out, so a
 * chip shows whether that scenario's run did the right thing.
 * @param {object} level
 * @param {string} code
 * @param {object[]|null} results
 * @returns {{id: string, index: number, label: {en: string, ms: string}, state: 'notrun'|'error'|'passed'|'failed'}[]}
 */
export function scenarioChips(level, code, results) {
  const ran = Array.isArray(results) && results.length > 0;
  return (level.scenarios ?? []).map((s, i) => {
    let state = 'notrun';
    if (ran) {
      const r = results.find((x) => x?.scenario === s.id);
      if (r?.error) {
        state = 'error';
      } else {
        const solo = { ...level, scenarios: [s] };
        const checks = (level.checks ?? []).filter((c) => !CODE_RULES.has(c.rule));
        state = evaluate(solo, results, code, checks).passed ? 'passed' : 'failed';
      }
    }
    return { id: s.id, index: i + 1, label: s.label, state };
  });
}

/**
 * Language-independent description of a run.
 * @param {object} level
 * @param {string} code
 * @param {object[]} results one per scenario
 * @returns {object} `{kind: 'error'|'notyet'|'passed', ...}` plus chips, stdout, actions, shownScenarioId
 */
export function runOutcome(level, code, results) {
  const g = grade(level, code, results);
  const f = g.feedback;
  const scenarios = level.scenarios ?? [];
  const chips = scenarioChips(level, code, results);
  const indexOf = (id) => scenarios.findIndex((s) => s.id === id) + 1;

  let outcome;
  if (f.error) {
    outcome = { kind: 'error', error: f.error, scenarioId: f.scenarioId, scenarioIndex: indexOf(f.scenarioId) };
  } else if (!f.passed) {
    outcome = { kind: 'notyet', reason: f.reason, scenarioId: f.scenarioId, scenarioIndex: indexOf(f.scenarioId) };
  } else {
    outcome = {
      kind: 'passed',
      stars: { passed: g.passed, short: g.short, bonus: g.bonus },
      lines: g.lines,
      lineTarget: level.lineTarget,
    };
  }

  const bad = chips.find((c) => c.state === 'error' || c.state === 'failed');
  const shownScenarioId = outcome.scenarioId ?? bad?.id ?? scenarios[0]?.id ?? null;
  const shown = (results ?? []).find((r) => r?.scenario === shownScenarioId);
  return {
    ...outcome,
    chips,
    stdout: shown?.stdout ?? '',
    actions: shown?.actions ?? [],
    shownScenarioId,
  };
}

/** True when the code is still the level's starter code (trailing whitespace ignored). */
function isStarter(level, code) {
  const norm = (x) => String(x ?? '').replace(/\r\n/g, '\n').trimEnd();
  return typeof level.starterCode === 'string' && norm(level.starterCode) !== '' && norm(code) === norm(level.starterCode);
}

/**
 * Texts for the Output card.
 * @param {object} outcome from runOutcome
 * @param {object} level
 * @param {{lang: string, code: string, t: (key: string, params?: object) => string}} ctx
 * @returns {{title: string, message: string, raw: string, line: number|null, scenarioLabel: string}}
 */
export function describeOutcome(outcome, level, { lang, code, t }) {
  const out = { title: '', message: '', raw: '', line: null, scenarioLabel: '' };
  if (outcome.kind === 'error') {
    const tr = translate(outcome.error, {
      lang,
      levelApi: level.api,
      studentNames: namesFromCode(code),
      concept: level.concept,
      code,
      solution: level.solution,
    });
    out.line = tr.line;
    out.title = tr.line != null ? t('level.confused', { n: tr.line }) : t('level.confusedNoLine');
    out.message = tr.message;
    out.raw = tr.raw;
  } else if (outcome.kind === 'notyet') {
    out.title = t('level.notYet');
    out.message = isStarter(level, code)
      ? t('level.starterUnchanged')
      : pickText(level.reasons?.[outcome.reason], lang) || t('level.notYetGeneric');
    const s = (level.scenarios ?? [])[outcome.scenarioIndex - 1];
    out.scenarioLabel = t('test.label', { n: outcome.scenarioIndex, label: pickText(s?.label, lang) });
  } else {
    out.title = t('pass.title', { n: level.id });
  }
  return out;
}

/** Failed runs on a level after which the gentle "Stuck?" line shows. */
export const STUCK_AFTER_RUNS = 5;

/**
 * Whether to show the "Stuck? Try a hint, or wave to a facilitator." line.
 * @param {number} failedRuns failed runs on this level this visit
 * @returns {boolean}
 */
export function showStuckLine(failedRuns) {
  return Number(failedRuns) >= STUCK_AFTER_RUNS;
}

/**
 * One short plain sentence for a screen reader after a run: the title plus the
 * first sentence of the friendly message (no markdown marks).
 * @param {object} outcome from runOutcome
 * @param {{title: string, message: string}} desc from describeOutcome
 * @returns {string}
 */
export function announceText(outcome, desc) {
  if (outcome?.kind === 'passed') return desc.title;
  let plain = String(desc.message ?? '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
  // The message may open with the same words as the title ("Robo got confused at line 1."): say them once.
  const title = String(desc.title ?? '');
  const bare = (x) => x.toLowerCase().replace(/[\s.:!?]+$/, '');
  if (title && bare(plain).startsWith(bare(title))) plain = plain.slice(title.length).replace(/^[\s.:!?-]+/, '');
  const first = plain.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? plain;
  return first ? `${title}. ${first}` : title;
}

/**
 * Apply a run to a level entry. Returns a copy; the input is untouched.
 * @param {object} entry level entry from the store
 * @param {object} outcome from runOutcome
 * @param {{code: string, nowIso: string}} ctx
 * @returns {{entry: object, newlyEarned: {passed: boolean, short: boolean, bonus: boolean}}}
 */
export function applyRun(entry, outcome, { code, nowIso }) {
  const next = {
    ...entry,
    stars: { ...entry.stars },
    runs: (entry.runs ?? 0) + 1,
    code,
    firstOpenedAt: entry.firstOpenedAt ?? nowIso,
  };
  const newlyEarned = { passed: false, short: false, bonus: false };
  if (outcome.kind === 'passed') {
    next.status = 'passed';
    next.passedCode = code; // the code that passed, kept for the .py download
    next.passedAt = entry.passedAt ?? nowIso;
    next.stars = mergeStars(entry.stars, outcome.stars);
    for (const k of Object.keys(newlyEarned)) newlyEarned[k] = next.stars[k] && !entry.stars?.[k];
  }
  return { entry: next, newlyEarned };
}

/**
 * Short, language-neutral line for one Robo action (temporary list until the renderer).
 * @param {object} a action from robo.py (`t` is the type)
 * @returns {string}
 */
export function formatAction(a) {
  const mark = a?.ok ? '✓' : '✕';
  switch (a?.t) {
    case 'move': return `move()  → ${a.x + 1}`;
    case 'check': return `check()  → "${a.result}"`;
    case 'pick': return `pick()  ${mark}`;
    case 'wait': return 'wait()';
    case 'throw': return `throw()  ${mark}`;
    case 'water': return 'water()';
    case 'customer': return `next_customer()  → ${a.money}`;
    case 'serve': return `serve("${a.item}", ${a.qty})  ${mark}`;
    case 'change': return `give_change(${a.amount})`;
    default: return JSON.stringify(a);
  }
}

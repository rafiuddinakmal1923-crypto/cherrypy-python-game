// Loads levels/index.json and every level file it lists (SDD §6, FR-18, NFR-20).
// The levels folder sits at the repo root, outside public/, so Vite bundles it.
// ?raw keeps a bad JSON file from breaking the build; we parse it ourselves.
const RAW = import.meta.glob('../../levels/*.json', { query: '?raw', import: 'default' });

/** Fields every level file must have (SDD §6.1). */
export const REQUIRED_FIELDS = [
  'id', 'world', 'concept', 'title', 'story', 'task', 'starterCode', 'lineTarget',
  'api', 'scenarios', 'checks', 'bonus', 'hints', 'solution', 'wrongSamples',
  'estMinutes', 'reasons', 'bonusSolution'
];

const WORLD_IDS = ['gerai', 'dusun', 'pasar'];

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(obj, key) {
  return isObject(obj) && Object.prototype.hasOwnProperty.call(obj, key);
}

function baseName(path) {
  const parts = String(path).split('/');
  return parts[parts.length - 1];
}

function describeError(err) {
  return err && err.message ? err.message : String(err);
}

/**
 * Validate level data against SDD §6.1 and the check rules in §6.3.
 * @param {unknown} level parsed JSON of one level file
 * @param {string} fileName basename used in messages, e.g. "08-only-the-ripe-one.json"
 * @returns {string[]} problems found; an empty array means the level is valid
 */
export function validateLevel(level, fileName) {
  const problems = [];
  const add = (msg) => problems.push(`${fileName}: ${msg}`);

  if (!isObject(level)) {
    add('level must be a JSON object');
    return problems;
  }

  for (const field of REQUIRED_FIELDS) {
    if (level[field] === undefined) add(`missing field "${field}"`);
  }

  const checkText = (value, field, needMs) => {
    if (value === undefined) return;
    if (!isObject(value)) {
      add(`"${field}" must be an object with en text`);
      return;
    }
    if (typeof value.en !== 'string') add(`"${field}.en" must be a string`);
    if (needMs && typeof value.ms !== 'string') add(`"${field}.ms" must be a string`);
  };

  const reasons = isObject(level.reasons) ? level.reasons : {};
  const hasReasonMessage = (key) =>
    hasOwn(reasons, key) && isObject(reasons[key]) && typeof reasons[key].en === 'string';

  const checkRule = (check, path, scenarioIds) => {
    if (!isObject(check)) {
      add(`${path} must be an object`);
      return;
    }
    if (typeof check.rule !== 'string') add(`${path}.rule must be a string`);
    if (typeof check.reason !== 'string') {
      add(`${path}.reason must be a string`);
    } else if (!hasReasonMessage(check.reason)) {
      add(`${path}: reason "${check.reason}" has no entry with "en" in "reasons"`);
    }
    if (check.scenario !== undefined && !scenarioIds.has(check.scenario)) {
      add(`${path}: scenario "${check.scenario}" is not a scenario id`);
    }
  };

  if (level.id !== undefined &&
      !(Number.isInteger(level.id) && level.id >= 1 && level.id <= 99)) {
    add('"id" must be an integer from 1 to 99');
  }
  if (level.world !== undefined && !WORLD_IDS.includes(level.world)) {
    add(`"world" must be one of ${WORLD_IDS.join(', ')}`);
  }
  checkText(level.title, 'title', true);
  checkText(level.story, 'story', true);
  checkText(level.task, 'task', true);

  for (const field of ['starterCode', 'solution', 'bonusSolution']) {
    if (level[field] !== undefined && typeof level[field] !== 'string') {
      add(`"${field}" must be a string`);
    }
  }
  for (const field of ['lineTarget', 'estMinutes']) {
    if (level[field] !== undefined &&
        !(typeof level[field] === 'number' && Number.isFinite(level[field]) && level[field] > 0)) {
      add(`"${field}" must be a positive number`);
    }
  }
  if (level.api !== undefined &&
      !(Array.isArray(level.api) && level.api.every((name) => typeof name === 'string'))) {
    add('"api" must be an array of strings');
  }

  const scenarioIds = new Set();
  if (level.scenarios !== undefined) {
    if (!Array.isArray(level.scenarios) || level.scenarios.length === 0) {
      add('"scenarios" must be a non-empty array');
    } else {
      level.scenarios.forEach((scenario, i) => {
        const path = `scenarios[${i}]`;
        if (!isObject(scenario)) {
          add(`${path} must be an object`);
          return;
        }
        if (typeof scenario.id !== 'string') {
          add(`${path}.id must be a string`);
        } else if (scenarioIds.has(scenario.id)) {
          add(`${path}: duplicate scenario id "${scenario.id}"`);
        } else {
          scenarioIds.add(scenario.id);
        }
        if (!isObject(scenario.label) || typeof scenario.label.en !== 'string') {
          add(`${path}.label must be an object with string "en"`);
        }
        if (!isObject(scenario.setup)) add(`${path}.setup must be an object`);
      });
    }
  }

  if (level.checks !== undefined) {
    if (!Array.isArray(level.checks) || level.checks.length === 0) {
      add('"checks" must be a non-empty array');
    } else {
      level.checks.forEach((check, i) => checkRule(check, `checks[${i}]`, scenarioIds));
    }
  }

  if (level.bonus !== undefined) {
    if (!isObject(level.bonus)) {
      add('"bonus" must be an object');
    } else {
      if (level.bonus.task !== undefined) checkText(level.bonus.task, 'bonus.task', false);
      if (!Array.isArray(level.bonus.checks)) {
        add('"bonus.checks" must be an array');
      } else {
        level.bonus.checks.forEach((check, i) =>
          checkRule(check, `bonus.checks[${i}]`, scenarioIds));
      }
    }
  }

  if (level.hints !== undefined) {
    if (!Array.isArray(level.hints) || level.hints.length !== 3) {
      add('"hints" must be an array of 3 entries');
    } else {
      level.hints.forEach((hint, i) => checkText(hint, `hints[${i}]`, false));
    }
  }

  if (level.wrongSamples !== undefined) {
    if (!Array.isArray(level.wrongSamples) || level.wrongSamples.length < 2) {
      add('"wrongSamples" must be an array of at least 2 entries');
    } else {
      level.wrongSamples.forEach((sample, i) => {
        const path = `wrongSamples[${i}]`;
        if (!isObject(sample)) {
          add(`${path} must be an object`);
          return;
        }
        if (typeof sample.code !== 'string') add(`${path}.code must be a string`);
        if (typeof sample.expectFail !== 'string') add(`${path}.expectFail must be a string`);
      });
    }
  }

  if (level.reasons !== undefined && !isObject(level.reasons)) {
    add('"reasons" must be an object');
  }

  return problems;
}

/**
 * Load index.json and every level file it lists. Never throws: problems are
 * collected in `errors` and the bad level is skipped.
 * @param {Record<string, () => Promise<string>>} [source] glob-style map of
 *   path -> loader returning the file text; files match by basename
 * @returns {Promise<{ worlds: {id: string, levelIds: number[]}[], levels: object[], errors: string[] }>}
 */
export async function loadLevels(source = RAW) {
  const worlds = [];
  const levels = [];
  const errors = [];

  try {
    const files = new Map();
    for (const key of Object.keys(source || {})) {
      files.set(baseName(key), source[key]);
    }

    const indexLoader = files.get('index.json');
    if (typeof indexLoader !== 'function') {
      return { worlds, levels, errors: ['index.json: file not found'] };
    }

    let index;
    try {
      index = JSON.parse(await indexLoader());
    } catch (err) {
      return { worlds, levels, errors: [`index.json: ${describeError(err)}`] };
    }
    if (!isObject(index) || !Array.isArray(index.worlds)) {
      return { worlds, levels, errors: ['index.json: missing "worlds" list'] };
    }

    const usedIds = new Map(); // level id -> file that claimed it

    for (const world of index.worlds) {
      if (!isObject(world) || !Array.isArray(world.levels)) {
        errors.push('index.json: each world needs an "id" and a "levels" list');
        continue;
      }
      const levelIds = [];

      for (const entry of world.levels) {
        const file = baseName(entry);
        const loader = files.get(file);
        if (typeof loader !== 'function') {
          errors.push(`${file}: listed in index.json but file not found`);
          continue;
        }

        let level;
        try {
          level = JSON.parse(await loader());
        } catch (err) {
          errors.push(`${file}: invalid JSON (${describeError(err)})`);
          continue;
        }

        const problems = validateLevel(level, file);
        if (problems.length > 0) {
          errors.push(...problems);
          continue;
        }

        if (usedIds.has(level.id)) {
          errors.push(`${file}: duplicate id ${level.id} (already used by ${usedIds.get(level.id)})`);
          continue;
        }

        usedIds.set(level.id, file);
        level.file = file;
        levels.push(level);
        levelIds.push(level.id);
      }

      worlds.push({ id: world.id, levelIds });
    }
  } catch (err) {
    errors.push(`levels: unexpected error (${describeError(err)})`);
  }

  levels.sort((a, b) => a.id - b.id);
  return { worlds, levels, errors };
}

/**
 * @param {{ levels: object[] }} loaded result of loadLevels
 * @param {number} id level id
 * @returns {object | undefined}
 */
export function getLevel(loaded, id) {
  if (!loaded || !Array.isArray(loaded.levels)) return undefined;
  return loaded.levels.find((level) => level.id === id);
}

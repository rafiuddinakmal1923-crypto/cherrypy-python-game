// Level loader (src/levels/loader.js): real levels via import.meta.glob, plus fake sources with broken entries.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadLevels, getLevel, validateLevel, REQUIRED_FIELDS } from '../../src/levels/loader.js';

const LEVELS_DIR = fileURLToPath(new URL('../../levels/', import.meta.url));
const readLevelText = (name) => readFileSync(LEVELS_DIR + name, 'utf8');
const readLevel = (name) => JSON.parse(readLevelText(name));

const INDEX = JSON.parse(readLevelText('index.json'));
const ALL_FILES = INDEX.worlds.flatMap((w) => w.levels);

/** Text of every real file, keyed by basename. */
function realTexts() {
  const texts = { 'index.json': readLevelText('index.json') };
  for (const name of ALL_FILES) texts[name] = readLevelText(name);
  return texts;
}

/** Build a source shaped like import.meta.glob output; keys have a folder prefix so basename matching is tested. */
function makeSource(texts) {
  const source = {};
  for (const [name, text] of Object.entries(texts)) {
    source[`x/${name}`] = async () => text;
  }
  return source;
}

describe('loadLevels with the real levels/ folder', () => {
  it('loads all 16 levels in 3 worlds with no errors', async () => {
    const loaded = await loadLevels();
    expect(loaded.errors).toEqual([]);
    expect(loaded.levels.map((l) => l.id)).toEqual([...Array(16)].map((_, i) => i + 1));
    expect(loaded.worlds).toEqual([
      { id: 'gerai', levelIds: [1, 2, 3, 4, 5, 6, 7] },
      { id: 'dusun', levelIds: [8, 9, 10, 11, 12, 13] },
      { id: 'pasar', levelIds: [14, 15, 16] }
    ]);
    expect(loaded.levels[7].file).toBe('08-only-the-ripe-one.json');
  });
});

describe('loadLevels with a fake source', () => {
  it('reports bad JSON and still loads the other levels', async () => {
    const texts = realTexts();
    texts['02-price-and-stock.json'] = '{ not json';
    const loaded = await loadLevels(makeSource(texts));
    expect(loaded.errors).toHaveLength(1);
    expect(loaded.errors[0]).toMatch(/02-price-and-stock\.json: invalid JSON/);
    expect(loaded.levels).toHaveLength(15);
    expect(getLevel(loaded, 2)).toBeUndefined();
    expect(loaded.worlds[0].levelIds).toEqual([1, 3, 4, 5, 6, 7]);
  });

  it('reports a listed file that is missing', async () => {
    const texts = realTexts();
    delete texts['03-menu-card.json'];
    const loaded = await loadLevels(makeSource(texts));
    expect(loaded.errors).toEqual(['03-menu-card.json: listed in index.json but file not found']);
    expect(loaded.levels).toHaveLength(15);
  });

  it('reports a level missing a field by name', async () => {
    const level = readLevel('08-only-the-ripe-one.json');
    delete level.hints;
    const texts = realTexts();
    texts['08-only-the-ripe-one.json'] = JSON.stringify(level);
    const loaded = await loadLevels(makeSource(texts));
    expect(loaded.errors).toEqual(['08-only-the-ripe-one.json: missing field "hints"']);
    expect(getLevel(loaded, 8)).toBeUndefined();
  });

  it('reports a check that names an unknown scenario', async () => {
    const level = readLevel('08-only-the-ripe-one.json');
    level.checks[0].scenario = 'nope';
    const texts = realTexts();
    texts['08-only-the-ripe-one.json'] = JSON.stringify(level);
    const loaded = await loadLevels(makeSource(texts));
    expect(loaded.errors).toHaveLength(1);
    expect(loaded.errors[0]).toMatch(/scenario "nope" is not a scenario id/);
  });

  it('reports a reason with no message', async () => {
    const level = readLevel('08-only-the-ripe-one.json');
    delete level.reasons.ripe_not_picked;
    const texts = realTexts();
    texts['08-only-the-ripe-one.json'] = JSON.stringify(level);
    const loaded = await loadLevels(makeSource(texts));
    expect(loaded.errors).toHaveLength(1);
    expect(loaded.errors[0]).toMatch(/reason "ripe_not_picked" has no entry/);
  });

  it('reports a duplicate id and keeps the first', async () => {
    const index = { worlds: [{ id: 'dusun', levels: ['08-only-the-ripe-one.json', '08-copy.json'] }] };
    const text8 = readLevelText('08-only-the-ripe-one.json');
    const loaded = await loadLevels(makeSource({
      'index.json': JSON.stringify(index),
      '08-only-the-ripe-one.json': text8,
      '08-copy.json': text8
    }));
    expect(loaded.errors).toHaveLength(1);
    expect(loaded.errors[0]).toMatch(/08-copy\.json: duplicate id 8/);
    expect(loaded.levels.map((l) => l.id)).toEqual([8]);
    expect(loaded.worlds).toEqual([{ id: 'dusun', levelIds: [8] }]);
  });

  it('returns empty worlds and levels with one error when index.json is missing', async () => {
    const loaded = await loadLevels(makeSource({}));
    expect(loaded.worlds).toEqual([]);
    expect(loaded.levels).toEqual([]);
    expect(loaded.errors).toHaveLength(1);
    expect(loaded.errors[0]).toMatch(/^index\.json/);
  });

  it('does not throw when index.json is unparsable', async () => {
    const loaded = await loadLevels(makeSource({ 'index.json': '{' }));
    expect(loaded.worlds).toEqual([]);
    expect(loaded.levels).toEqual([]);
    expect(loaded.errors).toHaveLength(1);
    expect(loaded.errors[0]).toMatch(/^index\.json: /);
  });

  it('getLevel finds a level by id and returns undefined otherwise', async () => {
    const loaded = await loadLevels();
    expect(getLevel(loaded, 16).title.en).toBe('Hari Pasar');
    expect(getLevel(loaded, 99)).toBeUndefined();
  });
});

describe('validateLevel', () => {
  const valid = () => readLevel('08-only-the-ripe-one.json');

  it('returns no problems for a valid real level', () => {
    expect(validateLevel(valid(), '08-only-the-ripe-one.json')).toEqual([]);
  });

  it('reports a missing required field', () => {
    for (const field of REQUIRED_FIELDS) {
      const level = valid();
      delete level[field];
      const problems = validateLevel(level, 'x.json');
      expect(problems).toContain(`x.json: missing field "${field}"`);
    }
  });

  it('rejects an out-of-range id and an unknown world', () => {
    const badId = valid();
    badId.id = 0;
    expect(validateLevel(badId, 'x.json').join('\n')).toMatch(/"id"/);
    const badWorld = valid();
    badWorld.world = 'moon';
    expect(validateLevel(badWorld, 'x.json').join('\n')).toMatch(/"world"/);
  });

  it('rejects hints that are not exactly 3 entries', () => {
    const level = valid();
    level.hints = level.hints.slice(0, 2);
    expect(validateLevel(level, 'x.json').join('\n')).toMatch(/"hints" must be an array of 3/);
  });

  it('rejects fewer than 2 wrong samples', () => {
    const level = valid();
    level.wrongSamples = level.wrongSamples.slice(0, 1);
    expect(validateLevel(level, 'x.json').join('\n')).toMatch(/"wrongSamples"/);
  });

  it('rejects a non-positive lineTarget and a non-array api', () => {
    const level = valid();
    level.lineTarget = 0;
    level.api = 'print';
    const text = validateLevel(level, 'x.json').join('\n');
    expect(text).toMatch(/"lineTarget" must be a positive number/);
    expect(text).toMatch(/"api" must be an array of strings/);
  });

  it('rejects duplicate scenario ids and an empty checks list', () => {
    const level = valid();
    level.scenarios[1].id = level.scenarios[0].id;
    level.checks = [];
    const text = validateLevel(level, 'x.json').join('\n');
    expect(text).toMatch(/duplicate scenario id "ripe"/);
    expect(text).toMatch(/"checks" must be a non-empty array/);
  });

  it('rejects a title without an ms translation', () => {
    const level = valid();
    delete level.title.ms;
    expect(validateLevel(level, 'x.json').join('\n')).toMatch(/"title\.ms" must be a string/);
  });

  it('rejects a non-object level', () => {
    expect(validateLevel(null, 'x.json')).toEqual(['x.json: level must be a JSON object']);
  });
});

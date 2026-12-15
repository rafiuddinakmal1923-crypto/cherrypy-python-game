// Every level file, run through the real robo.py and harness in Pyodide-in-Node
// and graded by the real checker (SDD §14). Same assertions as
// tools/verify_levels.py: solution passes with Passed + Short code, the bonus
// solution earns the bonus, each wrong sample fails with its expectFail, and the
// starter code does not pass.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';
import { prepare, runScenarios } from '../../src/runner/core.js';
import { evaluate, grade } from '../../src/checker/checker.js';

const dir = new URL('../../levels/', import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
const index = readJson('index.json');
const levels = index.worlds
  .flatMap((w) => w.levels)
  .map(readJson)
  .sort((a, b) => a.id - b.id);

let py;
beforeAll(async () => {
  py = await loadPyodide();
  prepare(py);
});

const run = (level, code) =>
  runScenarios(py, { code, api: level.api, scenarios: level.scenarios });

it('index lists all 16 levels', () => {
  expect(levels.map((l) => l.id)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
});

for (const level of levels) {
  describe(`level ${level.id}: ${level.title.en}`, () => {
    it('solution passes with Passed and Short code', () => {
      const g = grade(level, level.solution, run(level, level.solution));
      expect(g.feedback).toMatchObject({ passed: true, reason: null });
      expect(g.passed).toBe(true);
      expect(g.short).toBe(true);
    });

    it('bonus solution earns the bonus', () => {
      const g = grade(level, level.bonusSolution, run(level, level.bonusSolution));
      expect(g.feedback.reason).toBeNull();
      expect(g.passed).toBe(true);
      expect(g.bonus).toBe(true);
    });

    it('starter code does not pass', () => {
      const g = grade(level, level.starterCode, run(level, level.starterCode));
      expect(g.passed).toBe(false);
      expect(g.bonus).toBe(false);
    });

    level.wrongSamples.forEach((sample, i) => {
      it(`wrong sample ${i + 1} fails with ${sample.expectFail}`, () => {
        const f = evaluate(level, run(level, sample.code), sample.code, level.checks);
        expect(f.passed).toBe(false);
        expect(f.reason).toBe(sample.expectFail);
      });
    });

    it('every check reason has a message', () => {
      for (const c of [...level.checks, ...level.bonus.checks]) {
        expect(level.reasons[c.reason]?.en, c.reason).toBeTruthy();
      }
    });
  });
}

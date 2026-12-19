// Correct programs that are written differently from the level's solution must still pass
// (review cycle 4: level 11 range spellings, level 16 more customers than durian).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';
import { prepare, runScenarios } from '../../src/runner/core.js';
import { evaluate } from '../../src/checker/checker.js';

const level = (file) => JSON.parse(readFileSync(new URL(`../../levels/${file}`, import.meta.url), 'utf8'));
let py;
beforeAll(async () => {
  py = await loadPyodide();
  prepare(py);
});
const verdict = (lv, code) =>
  evaluate(lv, runScenarios(py, { code, api: lv.api, scenarios: lv.scenarios }), code, lv.checks);

describe('level 11 accepts every correct way to loop 5 times', () => {
  const lv = level('11-walk-the-row.json');
  const body = '    move()\n    water()\n';
  const ok = {
    'range(0, 5)': `for i in range(0, 5):\n${body}`,
    'range(1, 6)': `for i in range(1, 6):\n${body}`,
    'range(n)': `n = 5\nfor i in range(n):\n${body}`,
    'a list': `for i in [1, 2, 3, 4, 5]:\n${body}`,
    'a comment about range(4)': `# not range(4)\nfor i in range(5):\n${body}`,
  };
  for (const [name, code] of Object.entries(ok)) {
    it(`passes with ${name}`, () => expect(verdict(lv, code).reason).toBeNull());
  }
  it('a range(5) only in a comment does not hide range(4)', () => {
    expect(verdict(lv, `# use range(5)\nfor i in range(4):\n${body}`).reason).toBe('range_count');
  });
  it('water outside the loop is a water problem, not a range problem', () => {
    expect(verdict(lv, 'for i in range(5):\n    move()\nwater()\n').reason).toBe('water_all');
  });
});

describe('level 16', () => {
  const lv = level('16-hari-pasar.json');
  const part1 = 'durian = 0\nfor i in range(10):\n    move()\n    if is_ripe():\n        pick()\n        durian = durian + 1\ntakings = 0\n';
  const sell = '        serve("durian", 1)\n        durian = durian - 1\n        takings = takings + 15\n';
  it('more customers than durian, guarded by durian > 0, passes', () => {
    const code = `${part1}for i in range(12):\n    money = next_customer()\n    if money >= 15 and durian > 0:\n${sell}`;
    expect(verdict(lv, code).reason).toBeNull();
  });
  it('money > 15 still fails with missed_sale, and so does money >= 16', () => {
    for (const test of ['money > 15', 'money >= 16']) {
      const code = `${part1}while durian > 0:\n    money = next_customer()\n    if ${test}:\n${sell}`;
      expect(verdict(lv, code).reason).toBe('missed_sale');
    }
  });
});

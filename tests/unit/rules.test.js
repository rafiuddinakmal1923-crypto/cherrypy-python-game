import { describe, it, expect } from 'vitest';
import { RULES, checkOne, codeLines, stripComments } from '../../src/checker/rules.js';

/** Hand-built run result with defaults. */
function res(over = {}) {
  return {
    scenario: 's',
    ok: true,
    stdout: '',
    actions: [],
    vars: {},
    varTypes: {},
    finalState: { robot: { x: 0 }, trees: [], basket: [], tank: 0, queue: [], lastMoney: null },
    error: null,
    durationMs: 1,
    ...over,
  };
}
const pick = (ok) => ({ t: 'pick', x: 0, ok });
const t = (rule, c, r, code = '') => checkOne({ rule, ...c }, r, code);

describe('codeLines', () => {
  it('counts only non-blank, non-comment lines', () => {
    expect(codeLines('a = 1\n\n# note\nprint(a)\n')).toBe(2);
  });
  it('ignores indented comments and whitespace-only lines', () => {
    expect(codeLines('if x:\n    # inside\n   \n    y = 1')).toBe(2);
  });
  it('handles CRLF', () => {
    expect(codeLines('a = 1\r\n\r\n# c\r\nb = 2\r\n')).toBe(2);
  });
  it('empty code is zero', () => {
    expect(codeLines('')).toBe(0);
  });
  it('a code line with a trailing comment still counts', () => {
    expect(codeLines('a = 1  # one')).toBe(1);
  });
});

describe('checkOne', () => {
  it('throws on an unknown rule', () => {
    expect(() => checkOne({ rule: 'nope' }, res(), '')).toThrow('Unknown check rule: nope');
  });
  it('does not treat Object.prototype names as rules', () => {
    expect(() => checkOne({ rule: 'toString' }, res(), '')).toThrow(/Unknown check rule/);
  });
  it('exposes every documented rule', () => {
    expect(Object.keys(RULES).sort()).toEqual(
      [
        'action_count', 'all_ripe_picked', 'changes_equal', 'code_contains', 'code_lines_max', 'code_not_contains',
        'no_bad_picks', 'no_bad_sales', 'range_iterations', 'serve_item', 'no_missed_sales', 'picked_count', 'robot_at', 'state_equals',
        'stdout_contains', 'stdout_equals', 'stdout_not_empty', 'var_equals', 'var_type',
      ].sort(),
    );
  });
});

describe('stdout_contains', () => {
  it('passes and fails on substring', () => {
    expect(t('stdout_contains', { text: 'Not yet' }, res({ stdout: 'Not yet!\n' }))).toBe(true);
    expect(t('stdout_contains', { text: 'Not yet' }, res({ stdout: 'Wait\n' }))).toBe(false);
  });
  it('is case sensitive unless ignoreCase', () => {
    const r = res({ stdout: 'NOT YET' });
    expect(t('stdout_contains', { text: 'Not yet' }, r)).toBe(false);
    expect(t('stdout_contains', { text: 'Not yet', ignoreCase: true }, r)).toBe(true);
  });
  it('missing stdout counts as empty', () => {
    expect(t('stdout_contains', { text: 'x' }, res({ stdout: undefined }))).toBe(false);
  });
});

describe('stdout_not_empty', () => {
  it('fails on empty or blank output, passes on any text', () => {
    expect(t('stdout_not_empty', {}, res({ stdout: '' }))).toBe(false);
    expect(t('stdout_not_empty', {}, res({ stdout: '\n' }))).toBe(false);
    expect(t('stdout_not_empty', {}, res({ stdout: 'x\n' }))).toBe(true);
    expect(t('stdout_not_empty', {}, res())).toBe(false);
  });
});

describe('stdout_equals', () => {
  it('ignores trailing whitespace on both sides', () => {
    expect(t('stdout_equals', { text: 'Hi' }, res({ stdout: 'Hi\n\n' }))).toBe(true);
    expect(t('stdout_equals', { text: 'Hi\n' }, res({ stdout: 'Hi' }))).toBe(true);
  });
  it('fails on any other difference', () => {
    expect(t('stdout_equals', { text: 'Hi' }, res({ stdout: 'Hi there' }))).toBe(false);
    expect(t('stdout_equals', { text: 'Hi' }, res({ stdout: ' Hi' }))).toBe(false);
  });
});

describe('var_equals', () => {
  it('fails when the variable is missing', () => {
    expect(t('var_equals', { name: 'a', value: 1 }, res())).toBe(false);
    expect(t('var_equals', { name: 'a', value: 1 }, res({ vars: undefined }))).toBe(false);
  });
  it('numbers compare within the default tolerance 0.001', () => {
    expect(t('var_equals', { name: 'p', value: 3.5 }, res({ vars: { p: 3.5004 } }))).toBe(true);
    expect(t('var_equals', { name: 'p', value: 3.5 }, res({ vars: { p: 3.502 } }))).toBe(false);
  });
  it('honours a custom tolerance', () => {
    const r = res({ vars: { p: 3.4 } });
    expect(t('var_equals', { name: 'p', value: 3.5, tolerance: 0.2 }, r)).toBe(true);
    expect(t('var_equals', { name: 'p', value: 3.5, tolerance: 0.05 }, r)).toBe(false);
  });
  it('a string never equals a number', () => {
    expect(t('var_equals', { name: 'a', value: 1 }, res({ vars: { a: '1' } }))).toBe(false);
  });
  it('bool vs number is strict in both directions', () => {
    expect(t('var_equals', { name: 'a', value: 1 }, res({ vars: { a: true } }))).toBe(false);
    expect(t('var_equals', { name: 'a', value: true }, res({ vars: { a: 1 } }))).toBe(false);
    expect(t('var_equals', { name: 'a', value: false }, res({ vars: { a: 0 } }))).toBe(false);
  });
  it('bool equals bool', () => {
    expect(t('var_equals', { name: 'a', value: true }, res({ vars: { a: true } }))).toBe(true);
    expect(t('var_equals', { name: 'a', value: true }, res({ vars: { a: false } }))).toBe(false);
  });
  it('strings are compared exactly by default', () => {
    expect(t('var_equals', { name: 's', value: 'Ali' }, res({ vars: { s: 'Ali' } }))).toBe(true);
    expect(t('var_equals', { name: 's', value: 'Ali' }, res({ vars: { s: 'ali' } }))).toBe(false);
    expect(t('var_equals', { name: 's', value: 'Ali' }, res({ vars: { s: ' Ali ' } }))).toBe(false);
  });
  it('ignoreCase trims and lowercases the variable', () => {
    const c = { name: 's', value: 'Teh Tarik', ignoreCase: true };
    expect(t('var_equals', c, res({ vars: { s: '  teh tarik ' } }))).toBe(true);
    expect(t('var_equals', c, res({ vars: { s: 'teh' } }))).toBe(false);
    expect(t('var_equals', c, res({ vars: { s: 5 } }))).toBe(false);
  });
});

describe('var_type', () => {
  it('uses varTypes so 3.0 is a float even though JSON shows 3', () => {
    const r = res({ vars: { a: 3 }, varTypes: { a: 'float' } });
    expect(t('var_type', { name: 'a', type: 'float' }, r)).toBe(true);
    expect(t('var_type', { name: 'a', type: 'int' }, r)).toBe(false);
  });
  it('distinguishes bool from int via varTypes', () => {
    const r = res({ vars: { a: true }, varTypes: { a: 'bool' } });
    expect(t('var_type', { name: 'a', type: 'bool' }, r)).toBe(true);
    expect(t('var_type', { name: 'a', type: 'int' }, r)).toBe(false);
  });
  it('falls back to inference when varTypes is missing', () => {
    const base = { varTypes: undefined };
    expect(t('var_type', { name: 'a', type: 'int' }, res({ ...base, vars: { a: 3 } }))).toBe(true);
    expect(t('var_type', { name: 'a', type: 'float' }, res({ ...base, vars: { a: 3.5 } }))).toBe(true);
    expect(t('var_type', { name: 'a', type: 'int' }, res({ ...base, vars: { a: 3.5 } }))).toBe(false);
    expect(t('var_type', { name: 'a', type: 'str' }, res({ ...base, vars: { a: 'x' } }))).toBe(true);
    expect(t('var_type', { name: 'a', type: 'bool' }, res({ ...base, vars: { a: false } }))).toBe(true);
    expect(t('var_type', { name: 'a', type: 'int' }, res({ ...base, vars: { a: true } }))).toBe(false);
  });
  it('fails when the variable is missing', () => {
    expect(t('var_type', { name: 'a', type: 'int' }, res())).toBe(false);
  });
});

describe('action_count', () => {
  const r = res({ actions: [{ t: 'water' }, { t: 'water' }, { t: 'move' }] });
  it('equals', () => {
    expect(t('action_count', { action: 'water', equals: 2 }, r)).toBe(true);
    expect(t('action_count', { action: 'water', equals: 3 }, r)).toBe(false);
    expect(t('action_count', { action: 'pick', equals: 0 }, r)).toBe(true);
  });
  it('min', () => {
    expect(t('action_count', { action: 'water', min: 2 }, r)).toBe(true);
    expect(t('action_count', { action: 'water', min: 3 }, r)).toBe(false);
  });
  it('max', () => {
    expect(t('action_count', { action: 'water', max: 2 }, r)).toBe(true);
    expect(t('action_count', { action: 'water', max: 1 }, r)).toBe(false);
  });
  it('min and max together form a range; no bounds passes', () => {
    expect(t('action_count', { action: 'water', min: 1, max: 2 }, r)).toBe(true);
    expect(t('action_count', { action: 'water', min: 3, max: 5 }, r)).toBe(false);
    expect(t('action_count', { action: 'water' }, r)).toBe(true);
  });
  it('equals wins over min/max like the reference', () => {
    expect(t('action_count', { action: 'water', equals: 2, min: 9 }, r)).toBe(true);
  });
  it('missing actions count as zero', () => {
    expect(t('action_count', { action: 'water', equals: 0 }, res({ actions: undefined }))).toBe(true);
  });
});

describe('picked_count', () => {
  it('counts only successful picks', () => {
    const r = res({ actions: [pick(true), pick(false), pick(true), { t: 'check' }] });
    expect(t('picked_count', { equals: 2 }, r)).toBe(true);
    expect(t('picked_count', { equals: 3 }, r)).toBe(false);
  });
  it('zero picks equals 0', () => {
    expect(t('picked_count', { equals: 0 }, res())).toBe(true);
  });
});

describe('no_bad_picks', () => {
  it('passes with only good or no picks', () => {
    expect(t('no_bad_picks', {}, res({ actions: [pick(true)] }))).toBe(true);
    expect(t('no_bad_picks', {}, res())).toBe(true);
  });
  it('fails on any failed pick', () => {
    expect(t('no_bad_picks', {}, res({ actions: [pick(true), pick(false)] }))).toBe(false);
  });
});

describe('all_ripe_picked', () => {
  const fs = (trees) => ({ robot: { x: 0 }, trees });
  it('passes when every ripe tree is picked', () => {
    const trees = [
      { state: 'ripe', picked: true },
      { state: 'raw', picked: false },
      { state: 'rotten', picked: false },
    ];
    expect(t('all_ripe_picked', {}, res({ finalState: fs(trees) }))).toBe(true);
  });
  it('fails when a ripe tree is left', () => {
    const trees = [{ state: 'ripe', picked: true }, { state: 'ripe', picked: false }];
    expect(t('all_ripe_picked', {}, res({ finalState: fs(trees) }))).toBe(false);
  });
  it('no trees is vacuously true, also with a null finalState', () => {
    expect(t('all_ripe_picked', {}, res({ finalState: fs([]) }))).toBe(true);
    expect(t('all_ripe_picked', {}, res({ finalState: null }))).toBe(true);
  });
});

describe('robot_at', () => {
  it('compares the final x', () => {
    expect(t('robot_at', { x: 3 }, res({ finalState: { robot: { x: 3 } } }))).toBe(true);
    expect(t('robot_at', { x: 2 }, res({ finalState: { robot: { x: 3 } } }))).toBe(false);
  });
  it('x = 0 works', () => {
    expect(t('robot_at', { x: 0 }, res())).toBe(true);
  });
  it('is false without a finalState', () => {
    expect(t('robot_at', { x: 0 }, res({ finalState: null }))).toBe(false);
  });
});

describe('state_equals', () => {
  const finalState = { robot: { x: 2 }, basket: [0, 1, 2], tank: 1.5, trees: [{ state: 'ripe' }], queue: [] };
  it('reads nested values and array length', () => {
    expect(t('state_equals', { path: 'basket.length', value: 3 }, res({ finalState }))).toBe(true);
    expect(t('state_equals', { path: 'basket.length', value: 2 }, res({ finalState }))).toBe(false);
    expect(t('state_equals', { path: 'robot.x', value: 2 }, res({ finalState }))).toBe(true);
    expect(t('state_equals', { path: 'queue.length', value: 0 }, res({ finalState }))).toBe(true);
  });
  it('numbers compare within 0.001', () => {
    expect(t('state_equals', { path: 'tank', value: 1.5004 }, res({ finalState }))).toBe(true);
    expect(t('state_equals', { path: 'tank', value: 1.6 }, res({ finalState }))).toBe(false);
  });
  it('deep-equals arrays and objects', () => {
    expect(t('state_equals', { path: 'basket', value: [0, 1, 2] }, res({ finalState }))).toBe(true);
    expect(t('state_equals', { path: 'basket', value: [0, 1] }, res({ finalState }))).toBe(false);
    expect(t('state_equals', { path: 'robot', value: { x: 2 } }, res({ finalState }))).toBe(true);
    expect(t('state_equals', { path: 'trees.0.state', value: 'ripe' }, res({ finalState }))).toBe(true);
  });
  it('a missing path is false', () => {
    expect(t('state_equals', { path: 'nothing', value: 1 }, res({ finalState }))).toBe(false);
    expect(t('state_equals', { path: 'robot.y', value: 0 }, res({ finalState }))).toBe(false);
    expect(t('state_equals', { path: 'tank.length', value: 0 }, res({ finalState }))).toBe(false);
  });
  it('null finalState is false', () => {
    expect(t('state_equals', { path: 'tank', value: 0 }, res({ finalState: null }))).toBe(false);
  });
});

describe('code_contains', () => {
  it('tests the regex against the code', () => {
    expect(t('code_contains', { pattern: '\\bif\\b' }, res(), 'if x:\n  pass')).toBe(true);
    expect(t('code_contains', { pattern: '\\bif\\b' }, res(), 'diff = 1')).toBe(false);
  });
  it('can match across lines and is case sensitive', () => {
    expect(t('code_contains', { pattern: 'for .* in range' }, res(), 'for i in range(3):')).toBe(true);
    expect(t('code_contains', { pattern: 'while' }, res(), 'While True:')).toBe(false);
  });
});

describe('code_contains ignores comments', () => {
  it('a pattern that only appears in a comment does not count', () => {
    expect(t('code_contains', { pattern: 'range\\(\\s*5\\s*\\)' }, res(), '# use range(5)\nrange(4)')).toBe(false);
    expect(t('code_contains', { pattern: 'range\\(5\\)' }, res(), 'for i in range(5):  # five')).toBe(true);
  });
  it('keeps a # inside quotes', () => {
    expect(stripComments('print("a # b")  # note')).toBe('print("a # b")  ');
    expect(stripComments("x = '#'\n# all comment\ny = 1")).toBe("x = '#'\n\ny = 1");
  });
  it('code_not_contains is the opposite and honours flags', () => {
    const bare = { pattern: '^\\s*count\\s*[-+]\\s*\\d+\\s*$', flags: 'm' };
    expect(t('code_not_contains', bare, res(), 'if x:\n    count + 1\n')).toBe(false);
    expect(t('code_not_contains', bare, res(), 'count = count + 1\n')).toBe(true);
    expect(t('code_not_contains', bare, res(), '# count + 1\n')).toBe(true);
  });
});

describe('range_iterations', () => {
  const water = (n) => res({ actions: Array.from({ length: n }, () => ({ t: 'water' })) });
  const c = { action: 'water', equals: 5 };
  it('passes when the run did the action the right number of times, whatever the loop looks like', () => {
    for (const code of ['for i in range(0, 5):', 'for i in range(1, 6):', 'n = 5\nfor i in range(n):', 'for i in [1,2,3,4,5]:']) {
      expect(t('range_iterations', c, water(5), code)).toBe(true);
    }
  });
  it('fails only for a literal range of the wrong length when the count is wrong', () => {
    expect(t('range_iterations', c, water(4), 'for i in range(4):')).toBe(false);
    expect(t('range_iterations', c, water(4), 'for i in range(1, 5):')).toBe(false);
    expect(t('range_iterations', c, water(10), 'for i in range(10, 0, -1):')).toBe(false);
    expect(t('range_iterations', c, water(5), 'for i in range(10, 0, -2):')).toBe(true);
  });
  it('passes (leaves it to the next check) when the loop length is right or unknown', () => {
    expect(t('range_iterations', c, water(1), 'for i in range(5):\n    move()\nwater()')).toBe(true);
    expect(t('range_iterations', c, water(3), 'n = 3\nfor i in range(n):')).toBe(true);
  });
  it('a range in a comment is ignored', () => {
    expect(t('range_iterations', c, water(4), '# range(5)\nfor i in range(4):')).toBe(false);
  });
});

describe('serve_item', () => {
  const serve = (item) => res({ actions: [{ t: 'serve', item, qty: 1, ok: true }] });
  it('passes for the right word (any case) and when nothing was served', () => {
    expect(t('serve_item', { item: 'durian' }, serve('durian'))).toBe(true);
    expect(t('serve_item', { item: 'durian' }, serve('Durian'))).toBe(true);
    expect(t('serve_item', { item: 'durian' }, res())).toBe(true);
  });
  it('fails for a number or another item', () => {
    expect(t('serve_item', { item: 'durian' }, serve(4))).toBe(false);
    expect(t('serve_item', { item: 'durian' }, serve('teh tarik'))).toBe(false);
  });
});

describe('code_lines_max', () => {
  it('passes at the limit and fails above it', () => {
    expect(t('code_lines_max', { max: 2 }, res(), 'a = 1\nb = 2\n# c\n')).toBe(true);
    expect(t('code_lines_max', { max: 1 }, res(), 'a = 1\nb = 2\n')).toBe(false);
  });
});

describe('changes_equal', () => {
  const ch = (...amounts) => res({ actions: amounts.map((amount) => ({ t: 'change', amount })) });
  it('matches in order', () => {
    expect(t('changes_equal', { values: [2, 1.5] }, ch(2, 1.5))).toBe(true);
    expect(t('changes_equal', { values: [2, 1.5] }, ch(1.5, 2))).toBe(false);
  });
  it('fails on a length mismatch', () => {
    expect(t('changes_equal', { values: [2, 1.5] }, ch(2))).toBe(false);
    expect(t('changes_equal', { values: [2] }, ch(2, 2))).toBe(false);
  });
  it('empty on both sides passes', () => {
    expect(t('changes_equal', { values: [] }, res())).toBe(true);
  });
  it('tolerance is below 0.001', () => {
    expect(t('changes_equal', { values: [1.5] }, ch(1.5005))).toBe(true);
    expect(t('changes_equal', { values: [1.5] }, ch(1.502))).toBe(false);
  });
  it('ignores non-change actions and rejects non-number amounts', () => {
    const r = res({ actions: [{ t: 'serve', ok: true }, { t: 'change', amount: 2 }] });
    expect(t('changes_equal', { values: [2] }, r)).toBe(true);
    expect(t('changes_equal', { values: [2] }, ch('2'))).toBe(false);
    expect(t('changes_equal', { values: [2] }, ch(null))).toBe(false);
  });
});

describe('no_missed_sales', () => {
  const cust = (money) => ({ t: 'customer', money });
  const sale = { t: 'serve', ok: true };
  // Robo starts each run with five picked durian unless a test says otherwise.
  const stocked = Array.from({ length: 5 }, () => ({ t: 'pick', ok: true }));
  const m = (actions, stock = stocked) => t('no_missed_sales', { price: 15 }, res({ actions: [...stock, ...actions] }));
  it('passes when every customer who can pay is served', () => {
    expect(m([cust(20), sale, cust(10), cust(15), sale])).toBe(true);
    expect(m([])).toBe(true);
  });
  it('fails when a customer with exactly the price is not served before the next one', () => {
    expect(m([cust(20), sale, cust(15), cust(30), sale])).toBe(false);
  });
  it('fails when the last customer who could pay is never served', () => {
    expect(m([cust(15)])).toBe(false);
  });
  it('a serve that was not ok does not count', () => {
    expect(m([cust(15), { t: 'serve', ok: false }, cust(5)])).toBe(false);
  });
  describe('stock', () => {
    const pick = { t: 'pick', ok: true };
    it('does not flag customers who arrive after the last durian was sold', () => {
      expect(m([cust(20), sale, cust(15), sale, cust(30), cust(15), cust(40)], [pick, pick])).toBe(true);
    });
    it('still flags a missed sale while there is stock', () => {
      expect(m([cust(20), sale, cust(15), cust(30), sale], [pick, pick])).toBe(false);
    });
    it('a failed pick adds no stock', () => {
      expect(m([cust(20)], [{ t: 'pick', ok: false }])).toBe(true);
    });
  });
});

describe('no_bad_sales', () => {
  it('passes when every serve is ok or there are none', () => {
    expect(t('no_bad_sales', {}, res({ actions: [{ t: 'serve', ok: true }] }))).toBe(true);
    expect(t('no_bad_sales', {}, res())).toBe(true);
  });
  it('fails when any serve was not ok', () => {
    expect(t('no_bad_sales', {}, res({ actions: [{ t: 'serve', ok: true }, { t: 'serve', ok: false }] }))).toBe(false);
  });
  it('only serve actions count', () => {
    expect(t('no_bad_sales', {}, res({ actions: [{ t: 'pick', ok: false }] }))).toBe(true);
  });
});

describe('defensive handling of a bare result', () => {
  const bare = { scenario: 's' };
  const cases = [
    ['stdout_contains', { text: 'a' }],
    ['stdout_equals', { text: '' }],
    ['stdout_not_empty', {}],
    ['var_equals', { name: 'a', value: 1 }],
    ['var_type', { name: 'a', type: 'int' }],
    ['action_count', { action: 'pick', equals: 0 }],
    ['picked_count', { equals: 0 }],
    ['no_bad_picks', {}],
    ['all_ripe_picked', {}],
    ['robot_at', { x: 0 }],
    ['state_equals', { path: 'tank', value: 0 }],
    ['changes_equal', { values: [] }],
    ['no_bad_sales', {}],
  ];
  it.each(cases)('%s does not throw', (rule, c) => {
    expect(() => checkOne({ rule, ...c }, bare, '')).not.toThrow();
    expect(() => checkOne({ rule, ...c }, undefined, '')).not.toThrow();
  });
});

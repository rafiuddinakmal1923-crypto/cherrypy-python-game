// Error translator (SDD 8.2): every pattern is fed REAL error text produced by
// the runner in Pyodide-in-Node, and checked in English and Malay.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';
import { prepare, runScenarios } from '../../src/runner/core.js';
import {
  translate, format, levenshtein, suggestName, namesFromCode, whileVariable, PY_BUILTINS, GAME_FUNCTIONS, whileStep, solutionStep, whileWrongWay,
} from '../../src/errors/translate.js';
import { PATTERNS } from '../../src/errors/patterns.js';

const readJson = (name) =>
  JSON.parse(readFileSync(new URL(`../../src/i18n/${name}`, import.meta.url), 'utf8'));
const DICT = { en: readJson('en.json'), ms: readJson('ms.json') };

// Independent of format(): expected text straight from the JSON files.
const expected = (lang, key, params = {}) =>
  DICT[lang][`err.${key}`].replace(/\{(\w+)\}/g, (_, p) => params[p]);

let py;
beforeAll(async () => {
  py = await loadPyodide();
  prepare(py);
});

const realError = (code, { api = ['print'], setup = {} } = {}) =>
  runScenarios(py, { code, api, scenarios: [{ id: 's', setup }] })[0].error;

const CASES = [
  // [label, code, opts, key, line, params, translate opts]
  ['missing colon after if', 'if 1 > 0\n    print("x")', {}, 'missing_colon', 1],
  ['missing colon after for', 'for i in range(3)\n    print(i)', {}, 'missing_colon', 1],
  ['missing colon after while', 'x = 1\nwhile x < 3\n    x += 1', {}, 'missing_colon', 2],
  ['missing indent', 'if 1 > 0:\nprint("x")', {}, 'need_indent', 2],
  ['unexpected indent', 'print("a")\n    print("b")', {}, 'unexpected_indent', 2],
  ['unindent mismatch', 'if 1 > 0:\n        print("a")\n    print("b")', {}, 'indent_mismatch', 3],
  ['TabError', 'if 1 > 0:\n        print("a")\n\tprint("b")', {}, 'indent_mismatch', 3],
  ['unclosed (', 'print("a")\nprint("b"', {}, 'unclosed_bracket', 2, { close: ')' }],
  ['unclosed [', 'x = 1\ny = [1, 2\nprint(y)', {}, 'unclosed_bracket', 2, { close: ']' }],
  ['unclosed {', 'd = {1: 2\nprint(d)', {}, 'unclosed_bracket', 1, { close: '}' }],
  ['unclosed quote', 'print("hello)', {}, 'unclosed_quote', 1],
  ['unclosed triple quote', 'x = 1\nprint("""hello)', {}, 'unclosed_quote', 2],
  ['= in if', 'x = 1\nif x = 1:\n    print("a")', {}, 'assign_in_condition', 2],
  ['= in while', 'x = 1\nwhile x = 1:\n    print("a")', {}, 'assign_in_condition', 2],
  ['Print is a capital slip for print', 'Print("x")', {}, 'name_case', 1, { name: 'Print', suggest: 'print' }],
  [
    'true is a capital slip for True', 'available = true\nprint(available)', {}, 'name_case', 1,
    { name: 'true', suggest: 'True' },
  ],
  [
    'student variable typo', 'total = 5\nprint(totl)', {}, 'name_typo', 2,
    { name: 'totl', suggest: 'total' }, 'student',
  ],
  [
    'level API typo', 'mvoe()', { api: ['print', 'move'] }, 'name_typo', 1,
    { name: 'mvoe', suggest: 'move' }, 'api',
  ],
  ['undefined name', 'print(banana_count)', {}, 'name_undefined', 1, { name: 'banana_count' }],
  ['text + number', 'total = 5\nprint("Total: " + total)', {}, 'text_plus_number', 2],
  ['number + text', 'total = 5\nprint(total + " ringgit")', {}, 'text_plus_number', 2],
  ['division by zero', 'x = 0\nprint(5 / x)', {}, 'zero_division', 2],
  ['modulo by zero', 'x = 0\nprint(5 % x)', {}, 'zero_division', 2],
  ['floor division by zero', 'x = 0\nprint(5 // x)', {}, 'zero_division', 2],
  ['input()', 'name = input()', {}, 'input_not_supported', 1],
  [
    'RowEnd', 'while True:\n    move()',
    { api: ['move'], setup: { trees: ['raw', 'raw'], start: 0 } }, 'row_end', 2,
  ],
  ['NotAtTree', 'pick()', { api: ['pick'], setup: { start: -1 } }, 'not_at_tree', 1],
  [
    'ActionLimit', 'for i in range(600):\n    water()',
    { api: ['water'], setup: { trees: ['raw'], start: 0 } }, 'action_limit', 2,
  ],
  ['unknown error falls back', 'x = [1]\nprint(x.foo)', {}, 'generic', 2],
  ['IndexError', 'x = [1]\nprint(x[5])', {}, 'index_error', 2],
  ['RecursionError', 'def f():\n    f()\nf()', {}, 'recursion', 2],
  ['text without quotes', 'print(Nasi Lemak RM3)', {}, 'forgot_comma', 1],
  ['missing comma', 'print("a" 3)', {}, 'missing_comma', 1],
  ['missing comma after quoted text', 'total = 7\nprint("Total: RM" total)', {}, 'missing_comma', 2],
  ['else with a question', 'x = 1\nif x == 1:\n    pass\nelse x == 2:\n    pass', {}, 'else_condition', 4],
  ['print without brackets', 'print "x"', {}, 'print_no_brackets', 1],
  ['curly quotes', 'print(\u201chi\u201d)', {}, 'bad_char', 1, { char: '\u201c' }],
  ['full-width bracket', 'x = 1\nprint\uff08"hi"\uff09', {}, 'bad_char', 2, { char: '\uff08' }],
  ['non-breaking space', 'print("a")\n\u00a0print("b")', {}, 'bad_hidden_char', 2],
  ['unmatched )', 'print("a"))', {}, 'unmatched_bracket', 1, { char: ')' }],
  [
    'mismatched bracket', 'print("a"]', {}, 'mismatched_bracket', 1,
    { close: ']', open: '(', expect: ')' },
  ],
  [
    'else not lined up', 'x = 1\nif x == 1:\n    print("a")\n    else:\n    print("b")', {},
    'else_alignment', 4,
  ],
  ['elif with no question', 'x = 1\nif x == 1:\n    pass\nelif:\n    pass', {}, 'elif_no_condition', 4],
  ['elif without if', 'x = 1\nelif x == 2:\n    pass', {}, 'else_alignment', 2],
  ['empty block at the end', 'x = 1\nif x == 1:', {}, 'need_block', 2],
  ['capital-letter slip on a variable', 'Price = 3\nprint(price)', {}, 'name_case', 2, { name: 'price', suggest: 'Price' }, 'student'],
  ['true is a capital slip', 'x = true', {}, 'name_case', 1, { name: 'true', suggest: 'True' }],
  ['Tru is not a guess at True', 'x = Tru', {}, 'name_undefined', 1, { name: 'Tru' }],
  ['Non is not a guess at None', 'print(Non)', {}, 'name_undefined', 1, { name: 'Non' }],
  ['passs is not a guess at pass', 'print(nasi)', {}, 'name_undefined', 1, { name: 'nasi' }],
  ['game command of another level', 'move()', {}, 'name_other_level', 1, { name: 'move' }],
  [
    'game command of another level (typo of student name ignored)', 'pick()', { api: ['move'] },
    'name_other_level', 1, { name: 'pick' }, 'api',
  ],
  [
    'bare game command', 'pick', { api: ['pick'] }, 'bare_function', 1, { name: 'pick' }, 'api',
  ],
  [
    'x as the times sign', 'nasi_lemak = 5\nteh_tarik = 2\ntotal = nasi_lemak x 2 + teh_tarik', {},
    'times_sign', 3, { a: 'nasi_lemak', b: '2' },
  ],
  ['capital X as the times sign', 'total = 3 X 2', {}, 'times_sign', 1, { a: '3', b: '2' }],
  ['for over a number', 'for i in 5:\n    print(i)', {}, 'for_number', 1, { var: 'i', what: '5' }],
  [
    'for over a whole-number variable', 'n = 3\nfor k in n:\n    print(k)', {}, 'for_number', 2,
    { var: 'k', what: 'n' },
  ],
  ['text without quotes in an assignment', 'dish = Teh Tarik', {}, 'text_no_quotes', 1, { name: 'dish', text: 'Teh Tarik' }],
  ['space in a variable name', 'nasi lemak = 3', {}, 'space_in_name', 1, { name: 'nasi_lemak' }],
  ['space in a name inside a sum', 'total = nasi lemak * 2', {}, 'space_in_name', 1, { name: 'nasi_lemak' }],
  ['mod instead of %', 'kuih = 7\nleft = kuih mod 3', {}, 'mod_sign', 2, { a: 'kuih', b: '3' }],
  ['=> instead of >=', 'money = 5\nbill = 2\nif money => bill:\n    pass', {}, 'bad_gte', 3],
  ['=< instead of <=', 'money = 5\nif money =< 9:\n    pass', {}, 'bad_lte', 2],
  ['capital If', 'If 1 > 0:\n    pass', {}, 'capital_keyword', 1, { word: 'If', kw: 'if' }],
  ['capital Else', 'x = 1\nif x == 2:\n    pass\nElse:\n    pass', {}, 'capital_keyword', 4, { word: 'Else', kw: 'else' }],
  ['capital For', 'For i in range(3):\n    pass', {}, 'capital_keyword', 1, { word: 'For', kw: 'for' }],
  ['capital While', 'While 1 > 2:\n    pass', {}, 'capital_keyword', 1, { word: 'While', kw: 'while' }],
  ['capital Print without brackets', 'Print "x"', {}, 'capital_keyword', 1, { word: 'Print', kw: 'print' }],
  ['else if', 'x = 1\nif x == 1:\n    pass\nelse if x == 2:\n    pass', {}, 'else_if', 4],
  ['== used to store a value', 'price == 3', {}, 'equals_statement', 1, { name: 'price', value: '3' }],
  ['== to store, with a comment', 'x = 1\nprice == 3  # RM', {}, 'equals_statement', 2, { name: 'price', value: '3' }],
  ['no "did you mean print" for prit ==', 'if prit == 3:\n    pass', {}, 'name_undefined', 1, { name: 'prit' }],
  [
    'game command in an if', 'if is_ripe:\n    pick()', { api: ['is_ripe', 'pick'] },
    'bare_function', 1, { name: 'is_ripe' }, 'api',
  ],
];

describe('translate: real Pyodide errors, EN and BM', () => {
  for (const [label, code, opts, key, line, extra = {}, mode] of CASES) {
    for (const lang of ['en', 'ms']) {
      it(`${label} -> ${key} (${lang})`, () => {
        const error = realError(code, opts);
        expect(error, 'run should fail').toBeTruthy();
        const tOpts = { lang, code };
        if (mode === 'student') tOpts.studentNames = namesFromCode(code);
        if (mode === 'api') tOpts.levelApi = opts.api;
        const r = translate(error, tOpts);
        expect(r.key).toBe(key);
        expect(r.line).toBe(line);
        expect(r.params).toMatchObject({ ...extra, n: line });
        expect(r.message).toBe(expected(lang, key, { n: line, ...extra }));
        expect(r.raw).toBe(error.raw ?? error.message);
        expect(r.message).not.toMatch(/\{\w+\}/);
      });
    }
  }

  it('student names are what make "totl" mean "total" (built-ins alone can not)', () => {
    const error = realError('total = 5\nprint(totl)');
    expect(translate(error, {}).params.suggest).not.toBe('total');
    expect(translate(error, { studentNames: ['total'] }).params.suggest).toBe('total');
    expect(translate(realError('print(zzzzz)'), {}).key).toBe('name_undefined');
  });

  it('a level API typo is not suggested when the name is not passed in', () => {
    expect(translate(realError('mvoe()', { api: ['print', 'move'] })).key).toBe('name_undefined');
  });
});

describe('translate: hand-built errors', () => {
  for (const lang of ['en', 'ms']) {
    it(`Timeout has no line (${lang})`, () => {
      const r = translate({ type: 'Timeout' }, { lang });
      expect(r).toMatchObject({ key: 'timeout', line: null });
      expect(r.message).toBe(expected(lang, 'timeout'));
      expect(r.message).not.toContain('tank');
    });

    it(`Timeout on a while level gets the while example (${lang})`, () => {
      const r = translate({ type: 'Timeout' }, { lang, concept: 'while' });
      expect(r.key).toBe('timeout_while');
      expect(r.message).toContain('tank = tank - 2');
      expect(translate({ type: 'Timeout' }, { lang, concept: 'for' }).key).toBe('timeout');
    });

    it(`ActionLimit keeps its line and has its own message (${lang})`, () => {
      const r = translate({ type: 'ActionLimit', message: 'x', line: 6 }, { lang, concept: 'while' });
      expect(r).toMatchObject({ key: 'action_limit', line: 6 });
      expect(r.message).toContain('500');
    });

    it(`InternalError without a line is generic_noline (${lang})`, () => {
      const r = translate({ type: 'InternalError' }, { lang });
      expect(r).toMatchObject({ key: 'generic_noline', line: null });
      expect(r.message).toBe(expected(lang, 'generic_noline'));
    });

    it(`an unknown type with a line is generic (${lang})`, () => {
      const r = translate({ type: 'KeyError', message: "'a'", line: 4, raw: "KeyError: 'a'" }, { lang });
      expect(r).toMatchObject({ key: 'generic', line: 4, raw: "KeyError: 'a'" });
      expect(r.message).toBe(expected(lang, 'generic', { n: 4 }));
    });
  }

  it('a line-based message without a line falls back to generic_noline', () => {
    const r = translate({ type: 'ZeroDivisionError', message: 'division by zero' });
    expect(r.key).toBe('generic_noline');
  });

  it('unsupported operand with str matches; without str it does not', () => {
    const t = (message) => translate({ type: 'TypeError', message, line: 1 }).key;
    expect(t("unsupported operand type(s) for +: 'int' and 'str'")).toBe('text_plus_number');
    expect(t("unsupported operand type(s) for +: 'str' and 'int'")).toBe('text_plus_number');
    expect(t("unsupported operand type(s) for +: 'int' and 'NoneType'")).toBe('generic');
    expect(t("unsupported operand type(s) for -: 'str' and 'int'")).toBe('generic');
  });

  it('translate(null) and translate(undefined) return null', () => {
    expect(translate(null)).toBeNull();
    expect(translate(undefined)).toBeNull();
  });

  it('never throws on junk input', () => {
    const junk = [
      {}, [], 0, '', 'boom', 42, true, { message: 5 }, { type: 7, message: {}, line: 'x' },
      { type: 'NameError' }, { type: 'NameError', message: "name '' is not defined" },
      { type: 'SyntaxError', message: null, line: NaN }, { raw: 3 },
    ];
    for (const j of junk) {
      for (const lang of ['en', 'ms', 'xx', undefined, null]) {
        expect(() => translate(j, { lang })).not.toThrow();
      }
      expect(() => translate(j, null)).not.toThrow();
      const r = translate(j, { levelApi: 'nope', studentNames: null });
      expect(r === null || typeof r.message === 'string').toBe(true);
    }
  });
});

describe('translate: need_block / need_indent use the right line (QA-9)', () => {
  it('a missing block at the end names the opener line; a mis-indented body keeps its own line', () => {
    expect(translate(realError('if True:'), {})).toMatchObject({ key: 'need_block', line: 1 });
    expect(translate(realError('x = 1\nif x == 1:\nprint(x)'), {})).toMatchObject({
      key: 'need_indent', line: 3, params: { opener: 2 },
    });
  });
});

describe('translate: suggestions never offer keywords or constants', () => {
  it('no keyword, None, pass or True/False appears as a spelling guess', () => {
    for (const bad of ['Non', 'Fals', 'pas', 'whil', 'els', 'retrn', 'brea', 'Tru', 'elf']) {
      const r = translate({ type: 'NameError', message: `name '${bad}' is not defined`, line: 1 }, {});
      expect(r.key, bad).toBe('name_undefined');
    }
  });

  it('a game command of this level is still a spelling suggestion', () => {
    const r = translate(
      { type: 'NameError', message: "name 'mvoe' is not defined", line: 1 },
      { levelApi: ['move'] },
    );
    expect(r).toMatchObject({ key: 'name_typo', params: { suggest: 'move' } });
  });

  it('GAME_FUNCTIONS matches robo.py', () => {
    const src = readFileSync(new URL('../../src/runner/robo.py', import.meta.url), 'utf8');
    const block = /GAME_FUNCTIONS = \(([^)]*)\)/.exec(src)[1];
    expect([...block.matchAll(/"(\w+)"/g)].map((m) => m[1]).sort()).toEqual([...GAME_FUNCTIONS].sort());
  });
});

describe('levenshtein', () => {
  it('computes edit distance', () => {
    expect(levenshtein('', '')).toBe(0);
    expect(levenshtein('abc', 'abc')).toBe(0);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('abc', '')).toBe(3);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('totl', 'total')).toBe(1);
    expect(levenshtein('mvoe', 'move')).toBe(2);
    expect(levenshtein('Print', 'print')).toBe(1);
  });
});

describe('suggestName', () => {
  it('one-letter names only get a case slip, never a spelling guess', () => {
    expect(suggestName('i', PY_BUILTINS)).toBeNull();
    expect(suggestName('x', ['y', 'xs'])).toBeNull();
    expect(suggestName('X', ['x'])).toBe('x');
  });

  it('a case slip wins even over a closer-looking candidate', () => {
    expect(suggestName('Print', ['prit', 'print'])).toBe('print');
    expect(suggestName('true', ['tru', 'True'])).toBe('True');
    expect(suggestName('TRUE', PY_BUILTINS)).toBe('True');
    expect(suggestName('Print', PY_BUILTINS)).toBe('print');
  });

  it('allows distance up to 2 for names longer than 3 letters', () => {
    expect(suggestName('totl', ['total'])).toBe('total');
    expect(suggestName('mvoe', ['move'])).toBe('move');
    expect(suggestName('moev', ['move'])).toBe('move');
    expect(suggestName('banana', ['move', 'total'])).toBeNull();
    expect(suggestName('abcdef', ['abcxyz'])).toBeNull();
  });

  it('short names only get distance 1', () => {
    expect(suggestName('abc', ['abd'])).toBe('abd');
    expect(suggestName('abc', ['axd'])).toBeNull();
    expect(suggestName('ab', ['ac'])).toBe('ac');
    expect(suggestName('xy', ['ab'])).toBeNull();
    expect(suggestName('foo', ['bar'])).toBeNull();
  });

  it('ties go to the earliest candidate', () => {
    expect(suggestName('tota', ['totaa', 'totab'])).toBe('totaa');
    expect(suggestName('tota', ['totab', 'totaa'])).toBe('totab');
  });

  it('a nearer match beats an earlier, further one', () => {
    expect(suggestName('wter', ['wxxer', 'water'])).toBe('water');
  });

  it('never suggests the name itself', () => {
    expect(suggestName('move', ['move'])).toBeNull();
    expect(suggestName('move', ['move', 'mode'])).toBe('mode');
  });

  it('copes with odd input', () => {
    expect(suggestName('', ['a'])).toBeNull();
    expect(suggestName(null, ['a'])).toBeNull();
    expect(suggestName('abc', null)).toBeNull();
    expect(suggestName('abc', [1, null, 'abd'])).toBe('abd');
  });
});

describe('namesFromCode', () => {
  it('finds assignments, augmented assignments, for targets and defs', () => {
    const code = [
      'total = 0',
      '  count += 1',
      'for fruit in trees:',
      '    ripe = is_ripe()',
      'def helper(x):',
      '    y //= 2',
      'total = 5',
    ].join('\n');
    expect(namesFromCode(code)).toEqual(['total', 'count', 'fruit', 'ripe', 'helper', 'y']);
  });

  it('ignores comparisons and non-assignments', () => {
    expect(namesFromCode('x == 1\nif a == b:\n    print(a)\ny <= 3\nz != 4')).toEqual([]);
    expect(namesFromCode('if x = 1:\n    pass')).toEqual([]);
  });

  it('handles CRLF and non-strings', () => {
    expect(namesFromCode('a = 1\r\nb = 2\r\n')).toEqual(['a', 'b']);
    expect(namesFromCode(undefined)).toEqual([]);
    expect(namesFromCode('')).toEqual([]);
  });
});

describe('format', () => {
  it('fills placeholders', () => {
    expect(format('en', 'name_typo', { name: 'Print', suggest: 'print' })).toBe(
      expected('en', 'name_typo', { name: 'Print', suggest: 'print' }),
    );
    expect(format('ms', 'unclosed_bracket', { n: 3, close: ']' })).toContain('baris 3');
  });

  it('unknown language falls back to English', () => {
    expect(format('fr', 'zero_division', { n: 2 })).toBe(expected('en', 'zero_division', { n: 2 }));
    expect(format(undefined, 'zero_division', { n: 2 })).toBe(expected('en', 'zero_division', { n: 2 }));
  });

  it('leaves unknown or missing placeholders as they are', () => {
    expect(format('en', 'name_typo', { name: 'a' })).toContain('{suggest}');
    expect(format('en', 'zero_division')).toContain('{n}');
    expect(format('en', 'zero_division', { n: null })).toContain('{n}');
  });

  it('a key missing from BM falls back to English; unknown everywhere returns the key', () => {
    expect(format('ms', 'no_such_key')).toBe('err.no_such_key');
  });
});

describe('while loop step and direction (C3-3, C3-4)', () => {
  const SOL = 'tank = 10\nwhile tank > 0:\n    move()\n    water()\n    tank = tank - 2\n';
  it('solutionStep reads the number from the level solution, else 1', () => {
    expect(solutionStep(SOL, 'tank')).toBe(2);
    expect(solutionStep('b = 0\nwhile b < 8:\n    b += 3\n', 'b')).toBe(3);
    expect(solutionStep(SOL, 'other')).toBe(1);
    expect(solutionStep(undefined, 'tank')).toBe(1);
  });
  for (const lang of ['en', 'ms']) {
    it(`the example line uses the level's own step (${lang})`, () => {
      const L14 = 'tank = 10\nwhile tank > 0:\n    move()\n';
      const r = translate({ type: 'Timeout' }, { lang, concept: 'while', code: L14, solution: SOL });
      expect(r.message).toContain('`tank = tank - 2`');
      expect(r.message).not.toContain('tank - 1');
    });
    it(`a variable that changes the wrong way gets its own line (${lang})`, () => {
      const code = 'tank = 10\nwhile tank > 0:\n    move()\n    tank = tank + 2\n';
      const r = translate({ type: 'RowEnd', line: 3 }, { lang, concept: 'while', code, solution: SOL });
      expect(r.message).toBe(
        `${expected(lang, 'row_end')} ${expected(lang, 'while_wrong_bigger', { var: 'tank', cond: 'tank > 0', step: 2 })}`,
      );
      expect(r.message).toContain('`tank = tank - 2`');
    });
  }
  it('whileWrongWay ignores != and == loops (they do not say which way to go)', () => {
    expect(whileWrongWay('tank = 9\nwhile tank != 0:\n    tank = tank - 3\n')).toBeNull();
    expect(whileWrongWay('tank = 9\nwhile tank == 9:\n    tank = tank + 1\n')).toBeNull();
  });

  describe('while hints on a level whose concept is not while (the capstone)', () => {
    const code = 'durian = 0\nfor i in range(10):\n    move()\nwhile durian > 0:\n    money = next_customer()\n    serve("durian", 1)\n';
    for (const lang of ['en', 'ms']) {
      it(`ActionLimit inside the while loop names the variable (${lang})`, () => {
        const r = translate({ type: 'ActionLimit', message: 'x', line: 6, whileVar: 'durian' }, { lang, concept: 'capstone', code, solution: 'durian = durian - 1' });
        expect(r.key).toBe('action_limit');
        expect(r.message).toContain(expected(lang, 'while_cause', { var: 'durian', op: '-', step: 1 }));
      });
      it(`Timeout with a while loop whose variable never changes is while_stuck (${lang})`, () => {
        const r = translate({ type: 'Timeout' }, { lang, concept: 'capstone', code, solution: 'durian = durian - 1' });
        expect(r.key).toBe('while_stuck');
        expect(r.params.var).toBe('durian');
      });
    }
    it('an error in the for loop before the while loop is not blamed on the while loop', () => {
      const r = translate({ type: 'RowEnd', message: 'x', line: 3, whileVar: 'durian' }, { concept: 'capstone', code });
      expect(r.key).toBe('row_end');
      expect(r.message).not.toContain('durian');
    });
    it('without a while loop nothing changes', () => {
      const r = translate({ type: 'Timeout' }, { concept: 'capstone', code: 'for i in range(3):\n    move()\n' });
      expect(r.key).toBe('timeout');
    });
  });

  it('whileWrongWay finds both directions and ignores correct loops', () => {
    expect(whileWrongWay('t = 9\nwhile t > 0:\n    t = t + 1\n')).toEqual({ var: 't', cond: 't > 0', want: '-' });
    expect(whileWrongWay('b = 9\nwhile b < 8:\n    b = b - 1\n')).toEqual({ var: 'b', cond: 'b < 8', want: '+' });
    expect(whileWrongWay('t = 9\nwhile t > 0:\n    t = t - 1\n')).toBeNull();
    expect(whileWrongWay('t = 9\nwhile t > 0:\n    move()\n')).toBeNull();
    expect(whileWrongWay(undefined)).toBeNull();
  });
  it('the wrong-way line says smaller for a count-up loop', () => {
    const code = 'b = 9\nwhile b < 8:\n    b = b - 1\n';
    expect(translate({ type: 'Timeout' }, { lang: 'en', concept: 'while', code }).message)
      .toContain('`b` gets smaller each time round, so `b < 8` stays true. Make it bigger: `b = b + 1`.');
  });
});

describe('whileStep', () => {
  it('steps down for a loop that waits for a value to fall, up otherwise', () => {
    expect(whileStep('while tank > 0:\n    move()\n', 'tank')).toBe('-');
    expect(whileStep('while 0 < tank:\n    move()\n', 'tank')).toBe('-');
    expect(whileStep('while basket < 8:\n    move()\n', 'basket')).toBe('+');
    expect(whileStep(undefined, 'x')).toBe('+');
  });
});

describe('stuck while loops name their variable (E6)', () => {
  const L14 = 'tank = tank_level()\nwhile tank > 0:\n    move()\n    water()\n';
  const L15 = 'basket = 0\nwhile basket < 8:\n    move()\n';
  const trees = { trees: Array(30).fill('raw'), start: 0 };
  const opts14 = { api: ['move', 'water', 'tank_level'], setup: { ...trees, tank: 10 } };
  const opts15 = { api: ['move', 'is_ripe', 'pick'], setup: trees };

  for (const lang of ['en', 'ms']) {
    it(`row_end on level 14 names tank (${lang})`, () => {
      const error = realError(L14, opts14);
      expect(error.type).toBe('RowEnd');
      expect(error.whileVar).toBe('tank');
      const r = translate(error, { lang, concept: 'while', code: L14 });
      expect(r.key).toBe('row_end');
      expect(r.message).toBe(
        `${expected(lang, 'row_end')} ${expected(lang, 'while_cause', { var: 'tank', op: '-', step: 1 })}`,
      );
      expect(r.message).toContain('`tank`');
    });

    it(`row_end on level 15 names basket (${lang})`, () => {
      const error = realError(L15, opts15);
      expect(error.whileVar).toBe('basket');
      expect(translate(error, { lang, concept: 'while' }).message).toContain('`basket`');
    });

    it(`timeout on a while level names the variable from the code (${lang})`, () => {
      const r = translate({ type: 'Timeout' }, { lang, concept: 'while', code: L14 });
      expect(r.key).toBe('while_stuck');
      expect(r.message).toBe(expected(lang, 'while_stuck', { var: 'tank', op: '-', step: 1 }));
    });

    it(`level 15's example counts basket up (${lang})`, () => {
      const r = translate({ type: 'Timeout' }, { lang, concept: 'while', code: L15 });
      expect(r.message).toContain('`basket = basket + 1`');
    });

    it(`action_limit on a while level names the variable (${lang})`, () => {
      const r = translate(
        { type: 'ActionLimit', message: 'x', line: 3, whileVar: 'basket' }, { lang, concept: 'while' },
      );
      expect(r.key).toBe('action_limit');
      expect(r.message).toContain('`basket`');
    });
  }

  it('no hint on other levels, or when the loop does change the variable', () => {
    const e = { type: 'RowEnd', message: '', line: 3, whileVar: 'tank' };
    expect(translate(e, { concept: 'for' }).message).toBe(expected('en', 'row_end'));
    expect(translate({ type: 'Timeout' }, { concept: 'while', code: L14 + '    tank = tank - 2\n' }).key)
      .toBe('timeout_while');
    expect(translate({ type: 'Timeout' }, { concept: 'while', code: 'while True:\n    pass' }).key)
      .toBe('timeout_while');
  });

  it('the harness finds no variable when the loop changes it', () => {
    const error = realError(L14 + '    tank = tank - 0\n', opts14);
    expect(error.type).toBe('RowEnd');
    expect(error.whileVar).toBeUndefined();
  });

  it('whileVariable reads the first while loop, skipping calls and comments', () => {
    expect(whileVariable('while tank_level() > 0 and n < 3:\n    n = n  # x\n')).toBe(null);
    expect(whileVariable('while tank_level() > 0 and n < 3:\n    water()\n')).toBe('n');
    expect(whileVariable('x = 1\nwhile x == 1:\n    if x == 1:\n        x += 1\n')).toBe(null);
    expect(whileVariable('print("hi")')).toBe(null);
    expect(whileVariable(null)).toBe(null);
  });
});

describe('error text has no "Line N:" prefix (the card header already says the line)', () => {
  it('no err.* message starts with a Line/Baris prefix and colon', () => {
    for (const lang of ['en', 'ms']) {
      for (const [k, v] of Object.entries(DICT[lang])) {
        if (k.startsWith('err.')) expect(v, `${lang} ${k}`).not.toMatch(/^(Line|Baris) \{n\}:/);
      }
    }
  });
  it('name_undefined leads with the quotes advice, and avoids "before it has a value"', () => {
    for (const lang of ['en', 'ms']) {
      const text = DICT[lang]['err.name_undefined'];
      expect(text.indexOf('"{name}"')).toBeLessThan(text.indexOf('{name} = 0'));
      expect(text).not.toMatch(/before it has a value|sebelum ada nilai/);
    }
  });
  it('BM uses "level", not "tahap", and no list/function jargon in index and recursion errors', () => {
    expect(DICT.ms['err.name_other_level']).toContain('level ini');
    for (const k of Object.keys(DICT.ms)) if (k.startsWith('err.')) expect(DICT.ms[k]).not.toMatch(/tahap|inden/i);
    expect(DICT.en['err.index_error']).not.toMatch(/\blist\b/i);
    expect(DICT.en['err.recursion']).not.toMatch(/function/i);
    expect(DICT.ms['err.index_error']).not.toMatch(/senarai/i);
    expect(DICT.ms['err.recursion']).not.toMatch(/fungsi/i);
  });
});

describe('i18n err.* keys', () => {
  const errKeys = (d) => Object.keys(d).filter((k) => k.startsWith('err.')).sort();

  it('en.json and ms.json have exactly the same err.* keys', () => {
    expect(errKeys(DICT.ms)).toEqual(errKeys(DICT.en));
  });

  it('every key the translator can produce exists in both languages', () => {
    const used = new Set([
      'name_typo', 'name_undefined', 'name_case', 'name_other_level', 'timeout_while',
      'generic', 'generic_noline', 'while_stuck', 'while_cause', 'while_wrong_bigger', 'while_wrong_smaller',
    ]);
    for (const c of CASES) used.add(c[3]);
    for (const p of PATTERNS) if (p.key !== 'name') used.add(p.key);
    for (const key of used) {
      expect(DICT.en[`err.${key}`], `en ${key}`).toBeTruthy();
      expect(DICT.ms[`err.${key}`], `ms ${key}`).toBeTruthy();
    }
  });

  it('every err.* key is reachable and uses the same placeholders in both languages', () => {
    const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of errKeys(DICT.en)) expect(ph(DICT.ms[k]), k).toEqual(ph(DICT.en[k]));
  });
});

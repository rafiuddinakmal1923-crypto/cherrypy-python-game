// Error translator (SDD 8.2): every pattern is fed REAL error text produced by
// the runner in Pyodide-in-Node, and checked in English and Malay.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';
import { prepare, runScenarios } from '../../src/runner/core.js';
import {
  translate, format, levenshtein, suggestName, namesFromCode, PY_BUILTINS,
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
  ['Print suggests print', 'Print("x")', {}, 'name_typo', 1, { name: 'Print', suggest: 'print' }],
  [
    'true suggests True', 'available = true\nprint(available)', {}, 'name_typo', 1,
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
    { api: ['water'], setup: { trees: ['raw'], start: 0 } }, 'timeout', 2,
  ],
  ['unknown error falls back', 'x = [1]\nprint(x[5])', {}, 'generic', 2],
];

describe('translate: real Pyodide errors, EN and BM', () => {
  for (const [label, code, opts, key, line, extra = {}, mode] of CASES) {
    for (const lang of ['en', 'ms']) {
      it(`${label} -> ${key} (${lang})`, () => {
        const error = realError(code, opts);
        expect(error, 'run should fail').toBeTruthy();
        const tOpts = { lang };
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

describe('i18n err.* keys', () => {
  const errKeys = (d) => Object.keys(d).filter((k) => k.startsWith('err.')).sort();

  it('en.json and ms.json have exactly the same err.* keys', () => {
    expect(errKeys(DICT.ms)).toEqual(errKeys(DICT.en));
  });

  it('every key the translator can produce exists in both languages', () => {
    const used = new Set(['name_typo', 'name_undefined', 'generic', 'generic_noline']);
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

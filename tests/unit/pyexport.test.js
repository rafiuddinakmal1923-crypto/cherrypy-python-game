// "Download code (.py)" export (src/report/pyexport.js): helpers, plus AC-07 —
// the exported file runs in Pyodide and in a real `python`.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadPyodide } from 'pyodide';
import { loadLevels } from '../../src/levels/loader.js';
import { buildPy, toPyLiteral, commentOut, pyFileName, exportCode } from '../../src/report/pyexport.js';

const student = { name: 'Aiman bin Ali', school: 'MRSM Taiping', class: '4 Amanah' };
const ALL_IDS = [...Array(16)].map((_, i) => i + 1);

let levels;
let py;

beforeAll(async () => {
  const loaded = await loadLevels();
  expect(loaded.errors).toEqual([]);
  levels = loaded.levels;
  py = await loadPyodide();
});

/** Progress with the given code per level id. */
function progressWith(codeById) {
  const lv = {};
  for (const [id, code] of Object.entries(codeById)) lv[id] = { code };
  return { levels: lv };
}

function solutions() {
  return Object.fromEntries(levels.map((l) => [l.id, l.solution]));
}

/** Run text in a fresh Pyodide namespace; returns what it printed. */
function runInPyodide(text) {
  const lines = [];
  py.setStdout({ batched: (s) => lines.push(s) });
  const ns = py.globals.get('dict')();
  try {
    py.runPython(text, { globals: ns });
  } finally {
    ns.destroy();
    py.setStdout();
  }
  return lines.join('\n');
}

function build(codeById, okIds, extra = {}) {
  return buildPy({
    student,
    levels,
    progress: progressWith(codeById),
    okIds,
    dateText: '19 Dec 2026',
    fileName: pyFileName(student),
    ...extra
  });
}

describe('toPyLiteral', () => {
  it('writes nested objects and arrays', () => {
    expect(toPyLiteral({ trees: ['ripe', 'raw'], start: -1, customers: [10, 20, 7.5] }))
      .toBe('{"trees": ["ripe", "raw"], "start": -1, "customers": [10, 20, 7.5]}');
    expect(toPyLiteral({})).toBe('{}');
    expect(toPyLiteral([])).toBe('[]');
    expect(toPyLiteral({ a: { b: [{ c: 1 }] } })).toBe('{"a": {"b": [{"c": 1}]}}');
  });

  it('maps true, false and null', () => {
    expect(toPyLiteral([true, false, null])).toBe('[True, False, None]');
    expect(toPyLiteral(undefined)).toBe('None');
    expect(toPyLiteral(Infinity)).toBe('None');
  });

  it('keeps floats', () => {
    expect(toPyLiteral(7.5)).toBe('7.5');
    expect(toPyLiteral(0)).toBe('0');
  });

  it('escapes quotes, backslashes and newlines', () => {
    expect(toPyLiteral('say "hi"')).toBe('"say \\"hi\\""');
    expect(toPyLiteral('a\\b')).toBe('"a\\\\b"');
    expect(toPyLiteral('x\ny\r\tz')).toBe('"x\\ny\\r\\tz"');
    expect(toPyLiteral('\u0001')).toBe('"\\x01"');
    expect(toPyLiteral("it's")).toBe('"it\'s"');
  });

  it('round-trips through real Python', () => {
    const value = { s: 'q"\\\n\t\u2028é', n: [1, 2.5, -3], t: true, f: false, z: null };
    const got = py.runPython(`import json\njson.dumps(${toPyLiteral(value)}, sort_keys=True)`);
    expect(JSON.parse(got)).toEqual(value);
  });
});

describe('commentOut', () => {
  it('prefixes every line and turns blank lines into #', () => {
    expect(commentOut('a = 1\n\nif a:\n    pass\n')).toBe('# a = 1\n#\n# if a:\n#     pass');
  });
  it('handles CRLF and an empty string', () => {
    expect(commentOut('x\r\ny')).toBe('# x\n# y');
    expect(commentOut('')).toBe('#');
  });
});

describe('pyFileName', () => {
  it('cleans spaces, accents and slashes', () => {
    expect(pyFileName({ name: 'Aiman bin Ali', class: '4 Amanah' })).toBe('CherryPy_Aiman_bin_Ali_4_Amanah.py');
    expect(pyFileName({ name: 'Nur Aisyah Zahra\u00e9', class: '5/Bijak' })).toBe('CherryPy_Nur_Aisyah_Zahra_5Bijak.py');
    expect(pyFileName({ name: '..\\..\\evil', class: 'A  B' })).toBe('CherryPy_evil_A_B.py');
  });
  it('falls back when empty', () => {
    expect(pyFileName({ name: '', class: '   ' })).toBe('CherryPy_Student_Class.py');
    expect(pyFileName(undefined)).toBe('CherryPy_Student_Class.py');
    expect(pyFileName({ name: '///', class: '\u00e9\u00e9' })).toBe('CherryPy_Student_Class.py');
  });
});

describe('buildPy layout', () => {
  it('leaves out the developer docstring of robo.py (C5-8)', () => {
    const text = build(solutions(), ALL_IDS);
    expect(text).not.toMatch(/SDD|LEVELS\.md|Pyodide/);
    expect(text).toContain('MAX_ACTIONS = 500');
  });

  it('has a header, level comment headers, LF endings and a final newline', () => {
    const text = build(solutions(), ALL_IDS);
    expect(text.startsWith('# CherryPy Intro to Python - Robo Pak Abu\n# Student: Aiman bin Ali, MRSM Taiping, 4 Amanah\n# Exported: 19 Dec 2026\n')).toBe(true);
    expect(text).toContain('# Run it with:  python CherryPy_Aiman_bin_Ali_4_Amanah.py');
    expect(text).toContain('# ===== Level 8: Only the ripe one (if) =====');
    expect(text).toContain('# ===== Level 7: Lunch rush (checkpoint) =====');
    expect(text).toContain('# ===== Level 16: Hari Pasar (capstone) =====');
    expect(text).toContain('_start_level({"trees": ["ripe"], "start": 0}, ["is_ripe", "pick"])');
    expect(text).not.toContain('\r');
    expect(text.endsWith('\n')).toBe(true);
    expect(text.endsWith('\n\n')).toBe(false);
  });

  it('lists levels in id order and marks unopened ones', () => {
    const text = build({ 1: 'print("hi")\n', 3: 'x = 1\n' }, [1, 3]);
    expect(text).toContain('# Level 2: not started yet');
    expect(text).toContain('# Level 9: not started yet');
    expect(text.indexOf('# ===== Level 1:')).toBeLessThan(text.indexOf('# ===== Level 3:'));
    expect(text).not.toContain('# ===== Level 2:');
  });

  it('treats blank code as not started', () => {
    expect(build({ 1: '  \n\n' }, [1])).toContain('# Level 1: not started yet');
  });

  it('keeps every line before the game world as a comment, even for odd student text', () => {
    const text = buildPy({
      student: { name: 'Ali\nimport os\r\nos.system("x")', school: 'S\u2028print(1)', class: '4\u0000A' },
      levels,
      progress: progressWith({}),
      okIds: [],
      dateText: '1 Jan\nprint(2)',
      fileName: 'a\nb.py'
    });
    const head = text.slice(0, text.indexOf("# ===== Robo's game world"));
    expect(head.split('\n').filter((l) => l !== '').every((l) => l.startsWith('#'))).toBe(true);
    const world = text.indexOf("# ===== Robo's game world");
    expect(world).toBeGreaterThan(0);
  });

  it('treats a missing okIds as "all broken" (everything commented)', () => {
    const text = build({ 8: 'if is_ripe():\n    pick()\n' }, undefined);
    expect(text).toContain('# if is_ripe():');
    expect(text).not.toContain('_start_level({"trees"');
  });
});

describe('AC-07: the exported file runs', () => {
  let text;
  beforeAll(() => {
    text = build(solutions(), ALL_IDS);
  });

  it('runs in Pyodide with no error and prints the game output', () => {
    const out = runInPyodide(text);
    expect(out).toContain('Nasi Lemak RM3');
    expect(out).toContain('Tank empty!');
  });

  it('runs in real Python 3 with exit code 0 and empty stderr', (ctx) => {
    const probe = spawnSync('python', ['-c', 'import sys; print(sys.version)'], { encoding: 'utf8' });
    if (probe.error || probe.status !== 0) {
      console.warn('python not found: skipping the real-python run of the exported file');
      ctx.skip();
      return;
    }
    const dir = mkdtempSync(join(tmpdir(), 'pyexport-'));
    try {
      const file = join(dir, pyFileName(student));
      writeFileSync(file, text, 'utf8');
      const res = spawnSync('python', [file], { encoding: 'utf8', timeout: 20000, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
      expect(res.error).toBeUndefined();
      expect(res.stderr).toBe('');
      expect(res.status).toBe(0);
      expect(res.stdout).toContain('Nasi Lemak RM3');
      expect(res.stdout).toContain('Tank empty!');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('broken code stays as comments', () => {
  it('still runs when level 8 has a syntax error and is not in okIds', () => {
    const code = solutions();
    code[8] = 'if is_ripe()\n    pick()\n';
    const okIds = ALL_IDS.filter((id) => id !== 8);
    const text = build(code, okIds);
    expect(text).toContain('# if is_ripe()');
    expect(text).toContain('# This code still has a problem in the game, so it is kept as comments.');
    expect(text).not.toMatch(/^if is_ripe\(\)$/m);
    expect(() => runInPyodide(text)).not.toThrow();
  });

  it('comments out an endless loop', () => {
    const text = build({ 1: 'print("hello")\n', 2: 'while True:\n    pass\n' }, [1]);
    expect(text).toContain('# while True:\n#     pass');
    expect(text).not.toMatch(/^while True:$/m);
    expect(runInPyodide(text)).toContain('hello');
  });

  it('a level in okIds is live code', () => {
    const text = build({ 1: 'print("hello")\n' }, [1]);
    expect(text).toMatch(/^print\("hello"\)$/m);
    expect(text).not.toContain('kept as comments');
  });
});

describe('exportCode: the code that passed wins (QA2-2)', () => {
  it('uses passedCode for a passed level', () => {
    expect(exportCode({ status: 'passed', code: 'while True: pass', passedCode: 'print("ok")' })).toBe('print("ok")');
  });
  it('falls back to the current code without passedCode, or when not passed', () => {
    expect(exportCode({ status: 'passed', code: 'print(1)' })).toBe('print(1)');
    expect(exportCode({ status: 'passed', code: 'print(1)', passedCode: '  ' })).toBe('print(1)');
    expect(exportCode({ status: 'started', code: 'print(2)', passedCode: 'print(1)' })).toBe('print(2)');
    expect(exportCode(undefined)).toBe('');
  });
  it('buildPy writes the passed code, not the half-finished edit', () => {
    const progress = { levels: { 1: { status: 'passed', code: 'print(undefined_name)\n', passedCode: 'print("hello")\n' } } };
    const text = buildPy({ student, levels, progress, okIds: [1], dateText: 'x', fileName: 'a.py' });
    expect(text).toMatch(/^print\("hello"\)$/m);
    expect(text).not.toContain('undefined_name');
  });
});

// Stage 3 environment checks. Real unit and level tests arrive in Stage 4 (SDD §14).
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { loadPyodide } from 'pyodide';

const json = (p) => JSON.parse(readFileSync(p, 'utf8'));

describe('environment', () => {
  it('runs Python with Pyodide in Node', async () => {
    const py = await loadPyodide();
    let out = '';
    py.setStdout({ batched: (s) => { out += s; } });
    py.runPython('total = 2 * 3.00 + 1.50\nprint(total)');
    expect(out.trim()).toBe('7.5');
  });

  it('reports a missing colon as a SyntaxError on line 1', async () => {
    const py = await loadPyodide();
    expect(() => py.runPython('if True\n    pass', { filename: 'main.py' })).toThrow(/expected ':'/);
  });

  it('copied Pyodide into public/pyodide', () => {
    const files = readdirSync('public/pyodide');
    expect(files).toContain('pyodide.mjs');
    expect(files.some((f) => f.endsWith('.wasm'))).toBe(true);
  });

  it('level files and config are valid JSON with required fields', () => {
    const cfg = json('public/config.json');
    expect(cfg.runTimeoutMs).toBe(5000);
    const index = json('levels/index.json');
    for (const w of index.worlds) for (const f of w.levels) {
      const lv = json(`levels/${f}`);
      for (const k of ['id', 'world', 'concept', 'title', 'task', 'starterCode', 'scenarios', 'checks', 'hints', 'solution', 'wrongSamples']) {
        expect(lv, `${f} missing ${k}`).toHaveProperty(k);
      }
      expect(lv.hints).toHaveLength(3);
    }
  });
});

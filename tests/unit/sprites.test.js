import { describe, it, expect } from 'vitest';
import { SPRITES, DEFAULT_PALETTE, readPalette, drawFruit, drawSignboard, drawCustomer, drawSpeech, formatMoney } from '../../src/game/sprites.js';

const METHODS = [
  'save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'arc', 'ellipse', 'quadraticCurveTo',
  'bezierCurveTo', 'closePath', 'fill', 'stroke', 'fillRect', 'strokeRect', 'rect', 'roundRect',
  'fillText', 'translate', 'rotate', 'scale', 'setLineDash', 'clip',
];

function fakeCtx() {
  const calls = [];
  const texts = [];
  const fills = [];
  const ctx = {
    calls, texts, fills,
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    globalAlpha: 1, lineCap: '', lineJoin: '',
    measureText: (s) => ({ width: String(s).length * 7 }),
  };
  for (const m of METHODS) {
    ctx[m] = (...args) => {
      calls.push(m);
      if (m === 'fillText') texts.push(args[0]);
    };
  }
  let fs = '';
  Object.defineProperty(ctx, 'fillStyle', {
    get: () => fs,
    set: (v) => { fs = v; fills.push(v); },
  });
  return ctx;
}

const REALISTIC = {
  drawSky: [300, 160, {}],
  drawGround: [120, 300, 160, {}],
  drawGate: [40, 120, { label: 'Dusun' }],
  drawTree: [100, 120, { size: 1, watered: 1 }],
  drawFruit: [100, 60, { state: 'rotten', size: 1.2 }],
  drawStateLabel: [100, 150, { state: 'raw', text: 'raw' }],
  drawRobo: [50, 120, { pose: 'water', size: 1, facing: -1, t: 0.4 }],
  drawBasket: [200, 120, { count: 8 }],
  drawCompost: [250, 120, { count: 2 }],
  drawSplash: [100, 60, { t: 0.5 }],
  drawClock: [100, 40, { t: 0.3 }],
  drawLookIcon: [100, 40, { result: 'ripe' }],
  drawBadMark: [100, 40, {}],
  drawTank: [40, 40, { level: 3, max: 5 }],
  drawStall: [150, 200, { width: 220, height: 120 }],
  drawSignboard: [150, 20, { lines: ['a', 'b', 'c', 'd'], width: 200 }],
  drawMenuBoard: [150, 20, { items: [{ name: 'a', text: '5' }], width: 200, title: 'Menu' }],
  drawCustomer: [100, 200, { money: 7.5, variant: 2, t: 0.2 }],
  drawCoins: [100, 100, { amount: 12 }],
  drawPlate: [100, 100, { item: 'nasi lemak' }],
  drawSpeech: [100, 100, { text: 'Please give me one nasi lemak and a very long extra order today', maxWidth: 140 }],
};

const DEFAULT_ARGS = {
  drawSky: [300, 160],
  drawGround: [120, 300, 160],
};

function run(name, args) {
  const ctx = fakeCtx();
  SPRITES[name](ctx, ...args);
  return ctx;
}

describe('sprites', () => {
  it('exposes the expected sprite names', () => {
    expect(Object.keys(SPRITES).sort()).toEqual(Object.keys(REALISTIC).sort());
  });

  for (const name of Object.keys(SPRITES)) {
    describe(name, () => {
      it('runs with default options', () => {
        const args = DEFAULT_ARGS[name] ?? [50, 100];
        expect(() => run(name, args)).not.toThrow();
      });

      it('runs with realistic options, balanced save/restore, and draws something', () => {
        const ctx = run(name, REALISTIC[name]);
        const saves = ctx.calls.filter((c) => c === 'save').length;
        const restores = ctx.calls.filter((c) => c === 'restore').length;
        expect(saves).toBeGreaterThan(0);
        expect(saves).toBe(restores);
        expect(ctx.calls.some((c) => ['fill', 'stroke', 'fillText', 'fillRect'].includes(c))).toBe(true);
      });

      it('uses colours from an overridden palette', () => {
        const palette = Object.fromEntries(Object.keys(DEFAULT_PALETTE).map((k) => [k, '#010203']));
        const args = [...REALISTIC[name]];
        args[args.length - 1] = { ...args[args.length - 1], palette };
        const ctx = run(name, args);
        expect(ctx.fills).toContain('#010203');
      });
    });
  }

  it('draws ripe, raw and rotten fruit with different path-call sequences', () => {
    const seq = (state) => run('drawFruit', [10, 10, { state }]).calls.join(',');
    const [a, b, c] = [seq('ripe'), seq('raw'), seq('rotten')];
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
    expect(b).not.toBe(c);
    expect(drawFruit).toBe(SPRITES.drawFruit);
  });

  it('draws each signboard line, or the empty text when there are none', () => {
    const full = fakeCtx();
    drawSignboard(full, 100, 10, { lines: ['print(1)', 'print(2)'], emptyText: 'nothing' });
    expect(full.texts).toEqual(['print(1)', 'print(2)']);
    const empty = fakeCtx();
    drawSignboard(empty, 100, 10, { lines: [], emptyText: 'nothing yet' });
    expect(empty.texts).toEqual(['nothing yet']);
  });

  it('draws RM7.50 for a customer holding 7.5 and RM10 for 10', () => {
    const a = fakeCtx();
    drawCustomer(a, 50, 100, { money: 7.5 });
    expect(a.texts).toContain('RM7.50');
    const b = fakeCtx();
    drawCustomer(b, 50, 100, { money: 10 });
    expect(b.texts).toContain('RM10');
    const c = fakeCtx();
    drawCustomer(c, 50, 100, {});
    expect(c.texts).toEqual([]);
    expect(formatMoney(7.5)).toBe('RM7.50');
  });

  it('wraps speech to at most 2 lines with an ellipsis', () => {
    const ctx = fakeCtx();
    drawSpeech(ctx, 50, 100, { text: 'one two three four five six seven eight nine ten eleven twelve', maxWidth: 100 });
    expect(ctx.texts.length).toBeLessThanOrEqual(2);
    expect(ctx.texts.at(-1).endsWith('…')).toBe(true);
    const short = fakeCtx();
    drawSpeech(short, 50, 100, { text: 'hi' });
    expect(short.texts).toEqual(['hi']);
  });

  it('readPalette returns DEFAULT_PALETTE values without getComputedStyle', () => {
    expect(typeof getComputedStyle).not.toBe('function');
    const p = readPalette({});
    expect(p).toEqual(DEFAULT_PALETTE);
    expect(p.ripe).toBe(DEFAULT_PALETTE.ripe);
  });

  it('readPalette picks up CSS custom properties when available', () => {
    globalThis.getComputedStyle = () => ({
      getPropertyValue: (n) => (n === '--color-robo' ? ' #123456 ' : ''),
    });
    try {
      const p = readPalette({});
      expect(p.robo).toBe('#123456');
      expect(p.leaf).toBe(DEFAULT_PALETTE.leaf);
    } finally {
      delete globalThis.getComputedStyle;
    }
  });

  it('uses the palette override as fillStyle', () => {
    const ctx = fakeCtx();
    drawFruit(ctx, 0, 0, { state: 'ripe', palette: { ...DEFAULT_PALETTE, ripe: '#ABCDEF' } });
    expect(ctx.fills).toContain('#ABCDEF');
  });
});

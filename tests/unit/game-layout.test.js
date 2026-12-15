// Pure layout helpers and scene drawing of the game renderer (src/game/dusun.js,
// gerai.js, renderer.js, anim.js). Drawing is smoke-tested on a fake 2D context.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import en from '../../src/i18n/en.json';
import ms from '../../src/i18n/ms.json';
import {
  dusunLayout, dusunFlags, treeX, treeScale, roboXAt, tankLevel, fitLabels, drawDusun, DUSUN_GROUND_Y, LABEL_Y,
} from '../../src/game/dusun.js';
import {
  geraiFlags, geraiLayout, queueX, counterCustomer, queueShown, drawGerai, MENU_ROWS,
} from '../../src/game/gerai.js';
import {
  stepDuration, advance, endPose, firstStallEvent, readoutText, sceneLabel, buildScene, phaseAt,
} from '../../src/game/renderer.js';
import { SCENE_W, SCENE_H, SHAKE_MS, ease, lerp, part, shakeOffset, arcPoint } from '../../src/game/anim.js';
import { initialWorld, replay, stepMs } from '../../src/game/model.js';
import { SIZES, DEFAULT_PALETTE } from '../../src/game/sprites.js';

const LEVEL_DIR = fileURLToPath(new URL('../../levels/', import.meta.url));
const LEVELS = readdirSync(LEVEL_DIR)
  .filter((f) => /^\d\d-.*\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(LEVEL_DIR, f), 'utf8')))
  .sort((a, b) => a.id - b.id);

const tr = (dict) => (key, params) => {
  const raw = dict[key] ?? key;
  return params ? raw.replace(/\{(\w+)\}/g, (m, k) => (params[k] == null ? m : String(params[k]))) : raw;
};
const tEn = tr(en);
const tMs = tr(ms);

const METHODS = [
  'save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'arc', 'ellipse', 'quadraticCurveTo',
  'bezierCurveTo', 'closePath', 'fill', 'stroke', 'fillRect', 'strokeRect', 'rect', 'roundRect',
  'fillText', 'translate', 'rotate', 'scale', 'setLineDash', 'clip', 'clearRect', 'setTransform',
];

/** Fake 2D context that records calls and checks save/restore balance. */
function fakeCtx() {
  const calls = [];
  const texts = [];
  let depth = 0;
  const ctx = {
    calls,
    texts,
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    globalAlpha: 1, lineCap: '', lineJoin: '',
    measureText: (s) => ({ width: String(s).length * 7 }),
    get depth() { return depth; },
  };
  for (const m of METHODS) {
    ctx[m] = (...args) => {
      calls.push(m);
      if (m === 'save') depth += 1;
      if (m === 'restore') depth -= 1;
      if (m === 'fillText') texts.push(String(args[0]));
      for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${m} got ${a}`);
    };
  }
  return ctx;
}

const DONE = (world, extra = {}) => ({
  before: world, after: world, event: null, p: 1, reduced: false, done: true, pose: 'happy', shake: 0, badEvent: null, ...extra,
});

describe('anim helpers', () => {
  it('lerp, ease and part', () => {
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    expect(ease(2)).toBe(1);
    expect(part(0.3, 0, 0.6)).toBeCloseTo(0.5);
    expect(part(0.9, 0, 0.6)).toBe(1);
    expect(part(0.1, 0.6, 1)).toBe(0);
  });
  it('shake is a few px and dies away after SHAKE_MS', () => {
    for (let ms = 0; ms < SHAKE_MS; ms += 17) expect(Math.abs(shakeOffset(ms))).toBeLessThanOrEqual(4);
    expect(shakeOffset(SHAKE_MS)).toBe(0);
    expect(shakeOffset(5000)).toBe(0);
    expect(shakeOffset(-1)).toBe(0);
    expect(Math.max(...[30, 60, 90, 120].map((m) => Math.abs(shakeOffset(m))))).toBeGreaterThan(1);
  });
  it('arcPoint starts and ends on the given points and rises in the middle', () => {
    expect(arcPoint(0, 100, 100, 100, 0)).toEqual({ x: 0, y: 100 });
    const end = arcPoint(0, 100, 100, 100, 1);
    expect(end.x).toBe(100);
    expect(end.y).toBeCloseTo(100);
    expect(arcPoint(0, 100, 100, 100, 0.5, 30).y).toBeCloseTo(70);
  });
});

describe('dusun layout', () => {
  const variants = [
    { gate: false, basket: true },
    { gate: true, basket: true, compost: true },
    { gate: true, tank: true },
    { gate: true },
  ];
  for (const n of [1, 6, 10, 15]) {
    for (const flags of variants) {
      it(`n = ${n}, ${JSON.stringify(flags)}: trees inside the canvas, no overlap`, () => {
        const L = dusunLayout({ n, ...flags });
        expect(L.trees).toHaveLength(n);
        const half = (SIZES.tree.w / 2) * L.scale;
        for (const t of L.trees) {
          expect(t.x - half).toBeGreaterThanOrEqual(0);
          expect(t.x + half).toBeLessThanOrEqual(SCENE_W);
        }
        for (let i = 1; i < n; i++) {
          expect(L.trees[i].x - L.trees[i - 1].x).toBeGreaterThanOrEqual(SIZES.tree.w * L.scale);
        }
        // Tallest point of a tree stays in the canvas.
        expect(DUSUN_GROUND_Y - SIZES.tree.h * L.scale).toBeGreaterThan(0);
        // Gate left of tree 1, zones right of the last tree, all inside.
        if (flags.gate) {
          expect(L.gate.x + 50 * L.gate.scale).toBeLessThanOrEqual(L.trees[0].x - half + 1);
          expect(L.gate.x - 50 * L.gate.scale).toBeGreaterThanOrEqual(0);
          expect(roboXAt(L, -1)).toBe(L.gate.x);
        }
        let prev = L.trees[n - 1].x;
        for (const z of [L.basket, L.compost, L.tank].filter(Boolean)) {
          expect(z.x).toBeGreaterThan(prev);
          expect(z.x + z.w / 2).toBeLessThanOrEqual(SCENE_W);
          prev = z.x;
        }
        expect(L.left).toBeGreaterThanOrEqual(0);
        expect(L.right).toBeLessThanOrEqual(SCENE_W + 1e-9);
      });
    }
  }
  it('1 to 3 trees keep a comfortable size and are centred', () => {
    for (const n of [1, 2, 3]) {
      const L = dusunLayout({ n });
      expect(L.scale).toBeGreaterThanOrEqual(0.9);
      expect((L.left + L.right) / 2).toBeCloseTo(SCENE_W / 2);
    }
  });
  it('trees get smaller as the row gets longer', () => {
    const z = { gate: true, basket: true, compost: true };
    expect(treeScale(1, z)).toBeGreaterThanOrEqual(treeScale(6, z));
    expect(treeScale(6, z)).toBeGreaterThan(treeScale(10, z));
    expect(treeScale(10, z)).toBeGreaterThan(treeScale(15, z));
    expect(treeScale(15, { gate: true, basket: true })).toBeGreaterThan(0.3);
  });
  it('treeX is evenly spaced and matches the layout', () => {
    const xs = [0, 1, 2, 3, 4, 5].map((i) => treeX(i, 6));
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    for (const g of gaps) expect(g).toBeCloseTo(gaps[0]);
    expect(treeX(9, 6)).toBeUndefined();
  });
  it('Robo stands left of its tree trunk', () => {
    const L = dusunLayout({ n: 6, gate: true, basket: true });
    for (let i = 0; i < 6; i++) expect(roboXAt(L, i)).toBeLessThan(L.trees[i].x);
  });
  it('labels sit in the ground strip', () => {
    expect(LABEL_Y).toBeGreaterThan(DUSUN_GROUND_Y);
    expect(LABEL_Y).toBeLessThan(SCENE_H);
  });
  it('flags come from the level api and setup', () => {
    expect(dusunFlags({ api: ['move', 'pick', 'throw'] }, { start: -1 })).toEqual({ gate: true, basket: true, compost: true, tank: false, water: false });
    expect(dusunFlags({ api: ['move', 'water', 'tank_level'] }, { start: -1, tank: 10 })).toEqual({ gate: true, basket: false, compost: false, tank: true, water: true });
    expect(dusunFlags({ api: ['pick'] }, { start: 0 }).gate).toBe(false);
  });
  it('tank level drops 2 litres per water and never goes below 0', () => {
    const setup = { trees: ['raw', 'raw', 'raw', 'raw', 'raw', 'raw'], start: -1, tank: 6 };
    const actions = [];
    for (let i = 0; i < 5; i++) actions.push({ t: 'move', x: i }, { t: 'water', x: i });
    const { frames } = replay(setup, actions);
    expect(tankLevel(frames[0], setup)).toBe(6);
    expect(tankLevel(frames[4], setup)).toBe(2);
    expect(tankLevel(frames[frames.length - 1], setup)).toBe(0);
    expect(tankLevel(frames[0], { trees: [] })).toBeNull();
  });
  it('fitLabels keeps words when all fit, else icons only for the whole row', () => {
    const ctx = fakeCtx();
    expect(fitLabels(ctx, ['ripe', 'raw'], 80).words).toBe(true);
    expect(fitLabels(ctx, ['ripe', 'mentah'], 50).words).toBe(false);
    expect(fitLabels(ctx, ['ripe', 'raw'], 40).words).toBe(false);
    expect(ctx.depth).toBe(0);
  });
});

describe('gerai layout', () => {
  it('flags: sign for level 1, menu for 2-6, customers for 6-7, pasar for 16', () => {
    const byId = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
    const f = (id, i = 0) => geraiFlags(byId[id], byId[id].scenarios[i].setup, byId[id].world === 'pasar' ? 'pasar' : 'gerai');
    expect(f(1)).toMatchObject({ sign: true, menu: false, queue: false });
    for (const id of [2, 3, 4, 5]) expect(f(id)).toMatchObject({ sign: false, menu: true, queue: false });
    expect(f(6)).toMatchObject({ sign: false, menu: true, queue: true });
    expect(f(7)).toMatchObject({ sign: false, menu: false, queue: true });
    expect(f(16)).toMatchObject({ sign: false, menu: false, queue: true, pasar: true });
  });
  it('queue positions run right from the counter and stay clear of the menu board', () => {
    for (const flags of [{ menu: true }, {}, { pasar: true }]) {
      const L = geraiLayout(flags);
      expect(queueX(L, -1)).toBe(L.counterSpot);
      expect(L.counterSpot).toBeGreaterThan(L.stall.x + L.stall.w / 2);
      expect(L.maxWaiting).toBeGreaterThanOrEqual(1);
      for (let k = 0; k < L.maxWaiting; k++) {
        expect(queueX(L, k)).toBeGreaterThan(queueX(L, k - 1));
        expect(queueX(L, k) - queueX(L, k - 1)).toBeGreaterThanOrEqual(SIZES.customer.w);
        const reach = queueX(L, k) + 46;
        if (L.menu) expect(reach).toBeLessThan(L.menu.x - L.menu.w / 2);
        else expect(reach).toBeLessThanOrEqual(SCENE_W);
      }
    }
  });
  it('sign layout centres the stall with the sign above it', () => {
    const L = geraiLayout({ sign: true });
    expect(L.stall.x).toBe(SCENE_W / 2);
    expect(L.sign.y + 76).toBeLessThanOrEqual(L.groundY - L.stall.h);
    expect(L.menu).toBeNull();
  });
  it('menu board fits in the canvas with MENU_ROWS rows', () => {
    const L = geraiLayout({ menu: true });
    expect(MENU_ROWS).toBeGreaterThanOrEqual(7);
    expect(L.menu.y + 34 + 20 * MENU_ROWS + 8).toBeLessThanOrEqual(SCENE_H);
    expect(L.menu.x + L.menu.w / 2).toBeLessThanOrEqual(SCENE_W);
    expect(L.menu.x - L.menu.w / 2).toBeGreaterThan(L.stall.x + L.stall.w / 2);
  });
  it('queueShown sums up a long queue as +n', () => {
    expect(queueShown(3, 5)).toEqual({ shown: 3, more: 0 });
    expect(queueShown(12, 5)).toEqual({ shown: 4, more: 8 });
    expect(queueShown(2, 1)).toEqual({ shown: 0, more: 2 });
  });
  it('the customer at the counter leaves after the change', () => {
    const setup = { customers: [10, 20] };
    const { frames } = replay(setup, [{ t: 'customer', money: 10 }, { t: 'change', amount: 2.5 }, { t: 'customer', money: 20 }]);
    expect(counterCustomer(frames[0], setup)).toBeNull();
    expect(counterCustomer(frames[1], setup)).toEqual({ money: 10, ordinal: 0 });
    expect(counterCustomer(frames[2], setup)).toBeNull();
    expect(counterCustomer(frames[3], setup)).toEqual({ money: 20, ordinal: 1 });
    // An empty queue gives money 0: nobody is drawn.
    const empty = replay({ customers: [] }, [{ t: 'customer', money: 0 }]).frames[1];
    expect(counterCustomer(empty, { customers: [] })).toBeNull();
    // At the pasar there is no change: the customer stays until the next one.
    const pas = replay(setup, [{ t: 'customer', money: 10 }, { t: 'serve', item: 'durian', qty: 1, ok: false }]).frames[2];
    expect(counterCustomer(pas, setup, true)).toEqual({ money: 10, ordinal: 0 });
  });
});

describe('replay timeline', () => {
  it('stepDuration: a bad action lasts long enough to shake, except with reduced motion', () => {
    expect(stepDuration({ bad: false }, 150, false)).toBe(150);
    expect(stepDuration({ bad: true }, 150, false)).toBe(SHAKE_MS);
    expect(stepDuration({ bad: true }, 150, true)).toBe(150);
    expect(stepDuration({ bad: true }, 600, false)).toBe(600);
  });
  it('advance moves through steps and stops at the end', () => {
    const d = () => 300;
    expect(advance({ index: 0, elapsed: 0 }, 100, 3, d)).toEqual({ index: 0, elapsed: 100 });
    expect(advance({ index: 0, elapsed: 250 }, 100, 3, d)).toEqual({ index: 1, elapsed: 50 });
    expect(advance({ index: 0, elapsed: 0 }, 700, 3, d)).toEqual({ index: 2, elapsed: 100 });
    expect(advance({ index: 2, elapsed: 200 }, 200, 3, d)).toEqual({ index: 3, elapsed: 0 });
    expect(advance({ index: 0, elapsed: 0 }, 0, 0, d)).toEqual({ index: 0, elapsed: 0 });
    expect(advance({ index: 1, elapsed: 10 }, -50, 3, d)).toEqual({ index: 1, elapsed: 10 });
  });
  it('pacing follows stepMs (1x 300, 2x 150, 75 for long runs)', () => {
    expect(stepMs({ speed: 1, count: 5 })).toBe(300);
    expect(stepMs({ speed: 2, count: 5 })).toBe(150);
    expect(stepMs({ speed: 1, count: 41 })).toBe(75);
  });
  it('endPose', () => {
    expect(endPose({ passed: true })).toBe('happy');
    expect(endPose({ passed: true, bad: true })).toBe('confused');
    expect(endPose({ error: true })).toBe('confused');
    expect(endPose({ passed: false })).toBe('idle');
  });
  it('firstStallEvent and phaseAt split the Hari Pasar run', () => {
    const events = [{ t: 'move' }, { t: 'pick' }, { t: 'customer' }, { t: 'serve' }];
    expect(firstStallEvent(events)).toBe(2);
    expect(firstStallEvent([{ t: 'move' }])).toBe(-1);
    const scene = { kind: 'pasar', split: 2 };
    expect(phaseAt(scene, 0)).toBe('row');
    expect(phaseAt(scene, 1)).toBe('row');
    expect(phaseAt(scene, 2)).toBe('stall');
    expect(phaseAt(scene, 4)).toBe('stall');
    expect(phaseAt({ kind: 'pasar', split: -1 }, 9)).toBe('row');
    expect(phaseAt({ kind: 'dusun' }, 3)).toBe('row');
    expect(phaseAt({ kind: 'gerai' }, 0)).toBe('stall');
  });
});

describe('readout and accessible summary', () => {
  const lvl12 = LEVELS.find((l) => l.id === 12);
  const setup12 = lvl12.scenarios[0].setup;
  const run12 = [
    { t: 'move', x: 0 }, { t: 'check', x: 0, result: 'ripe' }, { t: 'pick', x: 0, ok: true },
    { t: 'move', x: 1 }, { t: 'move', x: 2 }, { t: 'pick', x: 2, ok: true },
  ];
  it('dusun: basket readout and "Robo is at tree 3 of 6"', () => {
    const scene = buildScene(lvl12, lvl12.scenarios[0], { actions: run12, stdout: '' });
    const world = scene.frames[scene.frames.length - 1];
    const info = { phase: 'row', world, dusun: scene.dusun, setup: setup12 };
    expect(readoutText(info, tEn)).toBe('Basket: 2');
    expect(readoutText(info, tMs)).toBe('Bakul: 2');
    const label = sceneLabel(info, tEn);
    expect(label).toContain('Robo is at tree 3 of 6.');
    expect(label).toContain('Basket: 2.');
    expect(label).toContain('Compost bin: 0.');
    expect(label).toContain('Trees: picked, raw, picked, rotten, raw, ripe.');
    expect(sceneLabel(info, tMs)).toContain('Robo di pokok 3 daripada 6.');
  });
  it('dusun: at the gate before a run', () => {
    const world = initialWorld(setup12);
    expect(sceneLabel({ phase: 'row', world, dusun: dusunFlags(lvl12, setup12) }, tEn)).toMatch(/^Robo is at the gate\./);
  });
  it('level 14: watered readout and the tank', () => {
    const l14 = LEVELS.find((l) => l.id === 14);
    const s = l14.scenarios[1];
    const actions = [];
    for (let i = 0; i < 3; i++) actions.push({ t: 'move', x: i }, { t: 'water', x: i });
    const scene = buildScene(l14, s, { actions, stdout: 'Tank empty!\n', vars: { tank: 0 }, varTypes: { tank: 'int' } });
    expect(scene.finalTank).toBe(0);
    const world = scene.frames[scene.frames.length - 1];
    const info = { phase: 'row', world, dusun: scene.dusun, setup: s.setup, tank: 0 };
    expect(readoutText(info, tEn)).toBe('Watered: 3');
    expect(sceneLabel(info, tEn)).toContain('Water tank: 0 of 6 litres.');
  });
  it('gerai: customers readout, change and speech', () => {
    const l7 = LEVELS.find((l) => l.id === 7);
    const s = l7.scenarios[0];
    const actions = [{ t: 'customer', money: 10 }, { t: 'change', amount: 2.5 }];
    const scene = buildScene(l7, s, { actions, stdout: 'Done\n' });
    const world = scene.frames[scene.frames.length - 1];
    const info = { phase: 'stall', world, gerai: scene.gerai, setup: s.setup, speech: scene.speech };
    expect(readoutText(info, tEn)).toBe('Customers: 1');
    const label = sceneLabel(info, tEn);
    expect(label).toContain('Customers helped: 1.');
    expect(label).toContain('Customers waiting: 2.');
    expect(label).toContain('Change given: RM2.50.');
    expect(label).toContain('Robo says: Done.');
  });
  it('gerai level 1: sign text or blank sign', () => {
    const l1 = LEVELS.find((l) => l.id === 1);
    const s = l1.scenarios[0];
    const blank = buildScene(l1, s, null);
    const world = blank.frames[0];
    expect(sceneLabel({ phase: 'stall', world, gerai: blank.gerai, signLines: blank.signLines }, tEn)).toContain('The sign is blank.');
    const run = buildScene(l1, s, { actions: [], stdout: 'Nasi Lemak RM3\n' });
    expect(run.signLines).toEqual(['Nasi Lemak RM3']);
    expect(sceneLabel({ phase: 'stall', world, gerai: run.gerai, signLines: run.signLines }, tMs)).toContain('Papan tanda tertulis: Nasi Lemak RM3.');
    expect(readoutText({ phase: 'stall', world, gerai: run.gerai }, tEn)).toBe('');
  });
  it('a bad action is mentioned and Robo ends confused', () => {
    const l8 = LEVELS.find((l) => l.id === 8);
    const scene = buildScene(l8, l8.scenarios[1], { actions: [{ t: 'pick', x: 0, ok: false }], stdout: '' }, { passed: false });
    expect(scene.bad).toBe(true);
    expect(scene.pose).toBe('confused');
    const world = scene.frames[scene.frames.length - 1];
    expect(sceneLabel({ phase: 'row', world, dusun: scene.dusun, bad: true }, tEn)).toContain('Robo got confused here.');
  });
});

describe('drawing smoke tests (fake context)', () => {
  const sc = (scene, getText = tEn) => ({
    palette: DEFAULT_PALETTE,
    getText,
    setup: scene.setup,
    finalTank: scene.finalTank,
    flags: scene.gerai,
    signLines: scene.signLines,
    menu: scene.menu,
    speech: scene.speech,
  });

  /** Plausible action log for a scenario, from its setup. */
  function fakeRun(level, setup) {
    const api = level.api ?? [];
    const actions = [];
    const trees = setup.trees ?? [];
    let x = setup.start ?? 0;
    for (let i = 0; i < trees.length; i++) {
      if (api.includes('move') && (x < 0 || i > 0)) {
        actions.push({ t: 'move', x: i });
        x = i;
      }
      if (api.includes('check') || api.includes('is_ripe')) actions.push({ t: 'check', x: i, result: trees[i] });
      if (api.includes('water')) actions.push({ t: 'water', x: i });
      if (api.includes('wait')) actions.push({ t: 'wait', x: i });
      if (trees[i] === 'ripe' && api.includes('pick')) actions.push({ t: 'pick', x: i, ok: true });
      if (trees[i] === 'rotten' && api.includes('throw')) actions.push({ t: 'throw', x: i, ok: true });
    }
    for (const money of setup.customers ?? []) {
      if (api.includes('next_customer')) actions.push({ t: 'customer', money });
      if (api.includes('serve')) actions.push({ t: 'serve', item: 'durian', qty: 1, ok: money >= 15 });
      if (api.includes('give_change')) actions.push({ t: 'change', amount: money - 7.5 });
    }
    return actions;
  }

  function drawAll(scene, getText) {
    const ctx = fakeCtx();
    const views = [];
    views.push(DONE(scene.frames[0], { done: false, pose: 'idle' }));
    scene.events.forEach((event, i) => {
      for (const p of [0, 0.3, 0.7, 1]) {
        views.push({
          index: i, before: scene.frames[i], after: scene.frames[i + 1], event, p, reduced: false, done: false,
          pose: 'idle', shake: event.bad ? 3 : 0, badEvent: event.bad ? event : null,
        });
      }
      views.push({
        index: i, before: scene.frames[i], after: scene.frames[i + 1], event, p: 1, reduced: true, done: false,
        pose: 'idle', shake: 0, badEvent: event.bad ? event : null,
      });
    });
    views.push(DONE(scene.frames[scene.frames.length - 1], {
      index: scene.events.length, pose: scene.pose, badEvent: scene.stopAt != null ? scene.events[scene.stopAt] : null,
    }));
    for (const view of views) {
      const phase = phaseAt(scene, view.index ?? 0);
      if (phase === 'row') drawDusun(ctx, scene.dusunLayout, view, sc(scene, getText));
      else drawGerai(ctx, scene.geraiLayout, view, sc(scene, getText));
      expect(ctx.depth).toBe(0);
    }
    return ctx;
  }

  for (const level of LEVELS) {
    level.scenarios.forEach((s) => {
      it(`level ${level.id} · ${s.id}: initial world and a replay draw without throwing`, () => {
        const initial = buildScene(level, s, null);
        expect(initial.kind).toBe(level.world);
        drawAll(initial, tEn);
        const actions = fakeRun(level, s.setup ?? {});
        const scene = buildScene(level, s, {
          actions, stdout: 'Nasi Lemak RM3\nOpen now!\n', vars: { price: 3, dish: 'Teh Tarik', tank: 0 },
          varTypes: { price: 'int', dish: 'str', tank: 'int' },
        });
        const ctx = drawAll(scene, tMs);
        expect(ctx.calls.length).toBeGreaterThan(50);
      });
    });
  }

  it('dusun scene shows the translated state labels', () => {
    const l12 = LEVELS.find((l) => l.id === 12);
    const scene = buildScene(l12, l12.scenarios[0], null);
    const ctx = drawAll(scene, tEn);
    expect(ctx.texts).toContain('✓ ripe');
    expect(ctx.texts).toContain('◔ raw');
    expect(ctx.texts).toContain('✕ rotten');
    const ctxMs = drawAll(scene, tMs);
    expect(ctxMs.texts).toContain('✓ masak');
  });
  it('level 1 signboard shows the printed line, or the blank text', () => {
    const l1 = LEVELS.find((l) => l.id === 1);
    expect(drawAll(buildScene(l1, l1.scenarios[0], null), tEn).texts).toContain('The sign is blank');
    expect(drawAll(buildScene(l1, l1.scenarios[0], { actions: [], stdout: 'Nasi Lemak RM3\n' }), tEn).texts).toContain('Nasi Lemak RM3');
  });
  it('menu board shows the variables (level 2)', () => {
    const l2 = LEVELS.find((l) => l.id === 2);
    const scene = buildScene(l2, l2.scenarios[0], {
      actions: [], stdout: '3\n20\n', vars: { price: 3, stock: 20 }, varTypes: { price: 'int', stock: 'int' },
    });
    const texts = drawAll(scene, tEn).texts;
    expect(texts).toContain('Menu board');
    expect(texts).toContain('price = 3');
    expect(texts).toContain('stock = 20');
  });
  it('a long menu keeps the newest variables (level 5 change)', () => {
    const l5 = LEVELS.find((l) => l.id === 5);
    const names = ['kuih', 'per_box', 'boxes', 'left', 'paid', 'bill', 'change', 'extra'];
    const vars = Object.fromEntries(names.map((n, i) => [n, i]));
    const varTypes = Object.fromEntries(names.map((n) => [n, 'int']));
    const scene = buildScene(l5, l5.scenarios[0], { actions: [], stdout: '', vars, varTypes });
    expect(scene.menu.map((m) => m.name)).toEqual(names.slice(-MENU_ROWS));
  });
  it('level 7 customers hold their money', () => {
    const l7 = LEVELS.find((l) => l.id === 7);
    const texts = drawAll(buildScene(l7, l7.scenarios[0], null), tEn).texts;
    for (const m of ['RM10', 'RM20', 'RM7.50']) expect(texts).toContain(m);
  });
  it('level 7 change coins show the amount handed over', () => {
    const l7 = LEVELS.find((l) => l.id === 7);
    const scene = buildScene(l7, l7.scenarios[0], { actions: [{ t: 'customer', money: 10 }, { t: 'change', amount: 2.5 }], stdout: '' });
    for (const reduced of [false, true]) {
      const ctx = fakeCtx();
      drawGerai(ctx, scene.geraiLayout, {
        index: 1, before: scene.frames[1], after: scene.frames[2], event: scene.events[1], p: 0.5, reduced,
        done: false, pose: 'idle', shake: 0, badEvent: null,
      }, sc(scene));
      expect(ctx.texts).toContain('RM2.50');
    }
  });
  it('Hari Pasar sums up a long queue as +n', () => {
    const l16 = LEVELS.find((l) => l.id === 16);
    const texts = drawAll(buildScene(l16, l16.scenarios[0], { actions: [{ t: 'customer', money: 20 }], stdout: '' }), tEn).texts;
    expect(texts.some((s) => /^\+\d+$/.test(s))).toBe(true);
  });
});

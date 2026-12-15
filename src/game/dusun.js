// Dusun (durian orchard) scene: layout and drawing (docs/UI.md §5, SDD §5.3).
// Also draws the tree row of the Hari Pasar capstone. All art comes from
// sprites.js; this module only decides where things go and which pose or
// state to draw. Layout helpers are pure so they can be unit tested.
import {
  drawSky, drawGround, drawGate, drawTree, drawFruit, drawStateLabel, drawRobo, drawBasket,
  drawCompost, drawSplash, drawClock, drawLookIcon, drawBadMark, drawTank, SIZES, FONT_UI,
} from './sprites.js';
import {
  SCENE_W, SCENE_H, clamp, lerp, ease, part, scaled, withAlpha, arcPoint,
} from './anim.js';

/** Ground line of the orchard and the y of the tree-state labels under it. */
export const DUSUN_GROUND_Y = 168;
export const LABEL_Y = 186;
/** Litres one water() uses (levels/14: "each tree needs 2 litres"). */
export const LITRES_PER_WATER = 2;

const PAD = 10;
/** Widths of the zones beside the tree row. */
export const ZONES = Object.freeze({ gate: 84, gateNarrow: 64, basket: 64, compost: 58, tank: 50 });
const MAX_SPACING = 150;
const MAX_TREE_SCALE = 0.95;
const MIN_TREE_SCALE = 0.3;
const LABEL_FONTS = [
  FONT_UI, // 700 13px
  '700 11px Nunito, "Segoe UI", system-ui, sans-serif',
  '700 10px Nunito, "Segoe UI", system-ui, sans-serif',
];

/**
 * What the orchard shows for a level and scenario.
 * @param {{ api?: string[] }} level
 * @param {{ start?: number, tank?: number }} setup
 * @returns {{ gate: boolean, basket: boolean, compost: boolean, tank: boolean, water: boolean }}
 */
export function dusunFlags(level, setup) {
  const api = Array.isArray(level?.api) ? level.api : [];
  return {
    gate: (setup?.start ?? 0) < 0,
    basket: api.includes('pick'),
    compost: api.includes('throw'),
    tank: setup?.tank != null,
    water: api.includes('water'),
  };
}

/**
 * Positions of everything in the orchard. Trees are evenly spaced; up to 3
 * trees keep a comfortable spacing and the whole row is centred. The gate
 * (when Robo starts at -1) is left of tree 1; basket, compost bin and tank
 * stand right of the last tree.
 * @param {{ n?: number, gate?: boolean, basket?: boolean, compost?: boolean, tank?: boolean, width?: number }} [opts]
 * @returns {object} layout
 */
export function dusunLayout({ n = 1, gate = false, basket = false, compost = false, tank = false, width = SCENE_W } = {}) {
  const count = Math.max(1, Math.floor(Number(n)) || 1);
  const gateW = gate ? (count > 8 ? ZONES.gateNarrow : ZONES.gate) : 0;
  const zones = (basket ? ZONES.basket : 0) + (compost ? ZONES.compost : 0) + (tank ? ZONES.tank : 0);
  const avail = width - 2 * PAD - gateW - zones;
  const spacing = Math.min(MAX_SPACING, avail / count);
  const total = gateW + spacing * count + zones;
  const left = (width - total) / 2;
  const scale = clamp((spacing * 0.9) / SIZES.tree.w, MIN_TREE_SCALE, MAX_TREE_SCALE);
  const roboScale = clamp(scale * 1.05, 0.5, 0.95);
  const roboOffset = Math.min(40, spacing * 0.32);
  const trees = [];
  for (let i = 0; i < count; i++) {
    const x = left + gateW + spacing * (i + 0.5);
    trees.push({ x, roboX: x - roboOffset });
  }
  let cursor = left + gateW + spacing * count;
  const zone = (on, w) => {
    if (!on) return null;
    const z = { x: cursor + w / 2, w };
    cursor += w;
    return z;
  };
  const basketZ = zone(basket, ZONES.basket);
  const compostZ = zone(compost, ZONES.compost);
  const tankZ = zone(tank, ZONES.tank);
  return {
    width,
    height: SCENE_H,
    groundY: DUSUN_GROUND_Y,
    labelY: LABEL_Y,
    spacing,
    scale,
    roboScale,
    fruitSize: Math.max(0.55, scale),
    left,
    right: left + total,
    gate: gate ? { x: left + gateW / 2, scale: (gateW - 6) / 100 } : null,
    trees,
    basket: basketZ,
    compost: compostZ,
    tank: tankZ,
  };
}

/**
 * Tree size for a row of n trees (1 = full size, 84 x 138 px).
 * @param {number} n
 * @param {object} [opts] same flags as dusunLayout
 * @returns {number}
 */
export function treeScale(n, opts = {}) {
  return dusunLayout({ ...opts, n }).scale;
}

/**
 * Trunk centre x of tree i (0-based) in a row of n.
 * @param {number} i
 * @param {number} n
 * @param {number} [width]
 * @param {object} [opts] same flags as dusunLayout
 * @returns {number|undefined}
 */
export function treeX(i, n, width = SCENE_W, opts = {}) {
  return dusunLayout({ ...opts, n, width }).trees[i]?.x;
}

/** Where Robo stands for tree index x (-1 = at the gate). */
export function roboXAt(L, x) {
  if (x < 0 || !L.trees[x]) return L.gate ? L.gate.x : (L.trees[0]?.roboX ?? PAD) - L.spacing * 0.5;
  return L.trees[x].roboX;
}

/** Centre of the fruit on tree i. */
export function fruitPos(L, i) {
  const t = L.trees[i];
  return { x: t.x + 18 * L.scale, y: L.groundY + SIZES.tree.fruitDy * L.scale };
}

/**
 * Litres left in the tank: setup.tank minus 2 per water() so far (robo.py
 * never lowers it; the student keeps their own `tank` variable).
 * @param {{ trees: {watered: number}[] }} world
 * @param {{ tank?: number }} setup
 * @returns {number|null}
 */
export function tankLevel(world, setup) {
  if (setup?.tank == null) return null;
  const used = world.trees.reduce((s, t) => s + (t.watered || 0), 0) * LITRES_PER_WATER;
  return Math.max(0, Number(setup.tank) - used);
}

/** Total water() actions in a world. */
export function waterings(world) {
  return world.trees.reduce((s, t) => s + (t.watered || 0), 0);
}

/**
 * One label style for the whole row: the largest font at which every word
 * fits under its tree (icon + word), else icons only.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string[]} words one per tree
 * @param {number} room px available per tree
 * @returns {{ words: boolean, font: string }}
 */
export function fitLabels(ctx, words, room) {
  ctx.save();
  try {
    for (const font of LABEL_FONTS) {
      ctx.font = font;
      if (words.every((w) => ctx.measureText(`✓ ${w}`).width <= room)) return { words: true, font };
    }
    return { words: false, font: LABEL_FONTS[0] };
  } finally {
    ctx.restore();
  }
}

/**
 * Draw the orchard for one moment of the replay.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} L from dusunLayout
 * @param {object} view see renderer.js (before, after, event, p, reduced, done, pose, shake, badEvent)
 * @param {{ palette: object, getText: (k: string, p?: object) => string, setup: object, finalTank?: (number|null) }} sc
 */
export function drawDusun(ctx, L, view, sc) {
  const palette = sc.palette;
  const o = { palette };
  const ev = view.event;
  const p = view.reduced ? 1 : view.p;
  const e = ease(p);
  const moving = ev && !view.reduced && p < 1;
  // While picked fruit or thrown fruit is in the air, the tree and basket still
  // show the world before the action; once it lands, the world after it.
  const flying = moving && (ev.t === 'pick' || ev.t === 'throw') && !ev.bad && ev.x != null;
  const w = flying ? view.before : view.after;

  drawSky(ctx, L.width, L.height, o);
  drawGround(ctx, L.groundY, L.width, L.height, o);
  if (L.gate) {
    scaled(ctx, L.gate.x, L.groundY, L.gate.scale, () => drawGate(ctx, 0, 0, { ...o, label: sc.getText('world.dusun') }));
  }

  // Trees, fruit and what Robo has seen.
  w.trees.forEach((tree, i) => {
    const pos = L.trees[i];
    if (!pos) return;
    drawTree(ctx, pos.x, L.groundY, { ...o, size: L.scale, watered: Math.min(1.5, tree.watered * 0.6) });
    const hidden = flying && ev.x === i;
    if (!tree.picked && !tree.thrown && !hidden) {
      const f = fruitPos(L, i);
      drawFruit(ctx, f.x, f.y, { ...o, state: tree.state, size: L.fruitSize });
    }
  });
  w.trees.forEach((tree, i) => {
    if (tree.seen == null || !L.trees[i]) return;
    const fresh = ev && ev.t === 'check' && ev.x === i;
    const s = clamp(L.scale * 1.15, 0.6, 1);
    const top = L.groundY + (SIZES.tree.canopyDy - SIZES.tree.canopyR) * L.scale;
    withAlpha(ctx, fresh && !view.reduced ? part(p, 0, 0.4) : 1, () => {
      scaled(ctx, L.trees[i].x - 10 * L.scale, Math.max(15 * s, top + 4), s, () => drawLookIcon(ctx, 0, 0, { ...o, result: tree.seen }));
    });
  });

  // Tree-state labels: the real state, so the student can see it (Figma frame 3).
  const words = w.trees.map((tree) => sc.getText(`game.state.${tree.state}`));
  const fit = fitLabels(ctx, words, L.spacing - 4);
  w.trees.forEach((tree, i) => {
    const pos = L.trees[i];
    if (!pos) return;
    withAlpha(ctx, tree.picked || tree.thrown ? 0.55 : 1, () => {
      drawStateLabel(ctx, pos.x, L.labelY, { ...o, state: tree.state, text: fit.words ? words[i] : '', font: fit.font });
    });
  });

  if (L.basket) drawBasket(ctx, L.basket.x, L.groundY, { ...o, count: w.basket });
  if (L.compost) drawCompost(ctx, L.compost.x, L.groundY, { ...o, count: w.compost });
  if (L.tank) {
    let level = tankLevel(w, sc.setup);
    if (view.done && sc.finalTank != null) level = sc.finalTank;
    drawTank(ctx, L.tank.x, L.groundY - 25, { ...o, level, max: Number(sc.setup.tank) || 0 });
  }

  // Robo.
  let rx = roboXAt(L, w.x);
  let pose = 'idle';
  let rt = 0;
  if (ev) {
    if (ev.bad) pose = 'confused';
    else if (ev.t === 'move') {
      if (moving) {
        rx = lerp(roboXAt(L, ev.from), roboXAt(L, ev.x ?? w.x), e);
        pose = 'walk';
        rt = p * 2;
      }
    } else if (ev.t === 'check') pose = 'look';
    else if (ev.t === 'pick' || ev.t === 'throw') pose = 'pick';
    else if (ev.t === 'water') {
      pose = 'water';
      rt = p;
    }
  } else if (view.done) {
    pose = view.pose;
    rt = 0.25;
  }
  rx += view.shake || 0;
  drawRobo(ctx, rx, L.groundY, { ...o, pose, size: L.roboScale, t: rt });

  // Short-lived effects of the current action.
  if (ev && !ev.bad && ev.x != null && L.trees[ev.x]) {
    const tx = L.trees[ev.x].x;
    if (ev.t === 'water') {
      drawSplash(ctx, tx, L.groundY - 62 * L.scale, { ...o, t: view.reduced ? 0.25 : p });
    } else if (flying) {
      const from = fruitPos(L, ev.x);
      const bin = ev.t === 'pick' ? L.basket : L.compost;
      const to = bin ? { x: bin.x, y: L.groundY - 30 } : { x: rx, y: L.groundY - 40 };
      const pt = arcPoint(from.x, from.y, to.x, to.y, e, 30);
      const tree = view.before.trees[ev.x];
      drawFruit(ctx, pt.x, pt.y, { ...o, state: tree?.state ?? 'ripe', size: lerp(L.fruitSize, 0.6, e) });
    }
  }
  if (ev && ev.t === 'wait' && !ev.bad) {
    const top = L.groundY - SIZES.robo.h * L.roboScale;
    drawClock(ctx, rx, Math.max(16, top - 16), { ...o, t: view.reduced ? 0.25 : p });
  }

  // The bad mark stays once Robo got confused.
  const bad = view.badEvent;
  if (bad) {
    let bx = rx + 18 * L.roboScale;
    let by = L.groundY - (SIZES.robo.h + 6) * L.roboScale;
    if (bad.x != null && L.trees[bad.x]) {
      // Beside the fruit (up and right), so its shape stays visible.
      const f = fruitPos(L, bad.x);
      const k = Math.max(0.6, L.fruitSize);
      bx = f.x + 15 * k + (view.shake || 0);
      by = f.y - 15 * k;
    }
    drawBadMark(ctx, bx, Math.max(13, by), o);
  }
}

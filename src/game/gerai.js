// Gerai (nasi lemak stall) scene: layout and drawing (docs/UI.md §5, SDD §5.3).
// Also draws the selling part of the Hari Pasar capstone. All art comes from
// sprites.js; this module decides where things go. Layout helpers are pure.
import {
  drawSky, drawGround, drawStall, drawSignboard, drawMenuBoard, drawRobo, drawCustomer,
  drawCoins, drawPlate, drawSpeech, drawBasket, drawBadMark, FONT_UI,
} from './sprites.js';
import { SCENE_W, SCENE_H, lerp, ease, part, scaled, withAlpha, arcPoint } from './anim.js';

export const GERAI_GROUND_Y = 188;
const QUEUE_GAP = 56;
/** Width a customer with a banknote takes right of their centre. */
const NOTE_REACH = 46;
const MAX_PLATES = 2;
/** Rows that fit on the menu board (6 + 34 + 20 * 7 + 8 = 188 px). */
export const MENU_ROWS = 7;
/** Bigger text on the level 1 signboard: it is the whole point of that level. */
const FONT_SIGN = '700 15px "JetBrains Mono", Consolas, "Courier New", monospace';

/**
 * What the stall shows for a level and scenario. Data-driven: a menu board when
 * the level checks variables, customers when the scenario has some, and the
 * signboard (printed lines) when there is neither (level 1).
 * @param {{ api?: string[], checks?: {rule: string}[] }} level
 * @param {{ customers?: number[] }} setup
 * @param {'gerai'|'pasar'} kind
 * @returns {{ sign: boolean, menu: boolean, queue: boolean, pasar: boolean }}
 */
export function geraiFlags(level, setup, kind = 'gerai') {
  const pasar = kind === 'pasar';
  const customers = Array.isArray(setup?.customers) ? setup.customers : [];
  const varRules = (level?.checks ?? []).some((c) => /^var_/.test(String(c?.rule)));
  const menu = !pasar && varRules;
  return {
    sign: !pasar && !menu && customers.length === 0,
    menu,
    queue: pasar || customers.length > 0,
    pasar,
  };
}

/**
 * Positions for the stall scene.
 * @param {{ sign?: boolean, menu?: boolean, pasar?: boolean }} flags
 * @param {number} [width]
 * @returns {object} layout
 */
export function geraiLayout(flags = {}, width = SCENE_W) {
  const groundY = GERAI_GROUND_Y;
  const stall = flags.sign ? { x: width / 2, w: 240, h: 104 } : { x: 175, w: 230, h: 110 };
  const counterTop = groundY - Math.min(46, stall.h * 0.4);
  const sign = flags.sign ? { x: stall.x, y: 2, w: 260 } : null;
  const menu = flags.menu ? { x: width - 112, y: 6, w: 196 } : null;
  const robo = { x: flags.pasar ? stall.x - 15 : stall.x, feetY: groundY - 16 };
  const counterSpot = stall.x + stall.w / 2 + 32;
  const firstWait = counterSpot + QUEUE_GAP;
  const rightLimit = menu ? menu.x - menu.w / 2 - 8 : width - 8;
  const maxWaiting = Math.max(0, Math.floor((rightLimit - NOTE_REACH - firstWait) / QUEUE_GAP) + 1);
  return {
    width,
    height: SCENE_H,
    groundY,
    stall,
    counterTop,
    sign,
    menu,
    robo,
    counterSpot,
    queueGap: QUEUE_GAP,
    maxWaiting,
    basket: flags.pasar ? { x: stall.x - 72 } : null,
    plates: flags.pasar ? [stall.x + 34, stall.x + 80].slice(0, MAX_PLATES) : [],
  };
}

/**
 * x of a customer: k = -1 at the counter, k = 0.. waiting in the queue.
 * @param {object} L from geraiLayout
 * @param {number} k
 * @returns {number}
 */
export function queueX(L, k) {
  return k < 0 ? L.counterSpot : L.counterSpot + L.queueGap * (k + 1);
}

/**
 * The customer standing at the counter, or null. Nobody is there before the
 * first next_customer(), after next_customer() found an empty queue, or (at
 * the gerai) after Robo handed over the change.
 * @param {object} world
 * @param {{ customers?: number[] }} setup
 * @param {boolean} [pasar]
 * @returns {{ money: number, ordinal: number }|null}
 */
export function counterCustomer(world, setup, pasar = false) {
  const total = Array.isArray(setup?.customers) ? setup.customers.length : 0;
  const ordinal = world.customersSeen - 1;
  if (ordinal < 0 || ordinal >= total || world.customer == null) return null;
  if (!pasar && world.changeGiven.length >= world.customersSeen) return null;
  return { money: world.customer, ordinal };
}

/**
 * How many waiting customers to draw, and how many are summed up as "+n".
 * @param {number} waiting
 * @param {number} max
 * @returns {{ shown: number, more: number }}
 */
export function queueShown(waiting, max) {
  if (waiting <= max) return { shown: waiting, more: 0 };
  const shown = Math.max(0, max - 1);
  return { shown, more: waiting - shown };
}

function drawMore(ctx, x, y, n, palette) {
  ctx.save();
  ctx.font = FONT_UI;
  ctx.fillStyle = palette.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`+${n}`, x, y);
  ctx.restore();
}

/**
 * Draw the stall for one moment of the replay.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} L from geraiLayout
 * @param {object} view see renderer.js
 * @param {{ palette: object, getText: Function, setup: object, flags: object, signLines: string[], menu: {name: string, text: string}[], speech: string }} sc
 */
export function drawGerai(ctx, L, view, sc) {
  const palette = sc.palette;
  const o = { palette };
  const { flags } = sc;
  const ev = view.event;
  const p = view.reduced ? 1 : view.p;
  const e = ease(p);
  const moving = ev && !view.reduced && p < 1;
  const w = view.after;

  drawSky(ctx, L.width, L.height, o);
  drawGround(ctx, L.groundY, L.width, L.height, o);
  if (L.sign) {
    drawSignboard(ctx, L.sign.x, L.sign.y, {
      ...o, lines: sc.signLines, width: L.sign.w, emptyText: sc.getText('game.signBlank'), font: FONT_SIGN,
    });
  }
  drawStall(ctx, L.stall.x, L.groundY, { ...o, width: L.stall.w, height: L.stall.h });

  // Robo stands behind the counter: drawn over the awning, cut off at the counter top.
  let pose = 'idle';
  if (ev) {
    if (ev.bad) pose = 'confused';
    else if (ev.t === 'serve' || ev.t === 'change') pose = 'pick';
  } else if (view.done) pose = view.pose;
  const rx = L.robo.x + (view.shake || 0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, L.width, L.counterTop);
  ctx.clip();
  drawRobo(ctx, rx, L.robo.feetY, { ...o, pose, t: 0.25 });
  ctx.restore();

  // Things on the counter (Hari Pasar): basket of durian and served plates.
  if (L.basket) {
    const sold = w.served.filter((s) => s.ok).length;
    drawBasket(ctx, L.basket.x, L.counterTop, { ...o, count: Math.max(0, w.basket - sold) });
  }
  const plates = w.served.slice(-L.plates.length);
  const newest = ev && ev.t === 'serve' ? plates.length - 1 : -1;
  plates.forEach((s, i) => {
    const x = L.plates[i];
    const grow = i === newest && moving ? e : 1;
    withAlpha(ctx, grow, () => scaled(ctx, x, L.counterTop, 0.6 + 0.4 * grow, () => drawPlate(ctx, 0, 0, { ...o, item: s.item })));
  });

  if (L.menu) {
    drawMenuBoard(ctx, L.menu.x, L.menu.y, { ...o, items: sc.menu, width: L.menu.w, title: sc.getText('game.menuTitle') });
  }

  // Customers: the queue, then the one at the counter.
  if (flags.queue) {
    const queue = w.queue;
    const { shown, more } = queueShown(queue.length, L.maxWaiting);
    const arriving = ev && ev.t === 'customer' && moving;
    for (let k = shown - 1; k >= 0; k--) {
      const x = arriving ? lerp(queueX(L, k + 1), queueX(L, k), e) : queueX(L, k);
      drawCustomer(ctx, x, L.groundY, { ...o, money: queue[k], variant: w.customersSeen + k, t: arriving ? p : 0 });
    }
    if (more > 0) drawMore(ctx, queueX(L, shown), L.groundY - 30, more, palette);

    // GameEvent has no amount: the change just given is the last one in the world.
    const changeAmount = w.changeGiven[w.changeGiven.length - 1] ?? 0;
    const here = counterCustomer(w, sc.setup, flags.pasar);
    const before = counterCustomer(view.before, sc.setup, flags.pasar);
    if (arriving && before) {
      withAlpha(ctx, 1 - e, () => drawCustomer(ctx, L.counterSpot, L.groundY, { ...o, money: before.money, variant: before.ordinal }));
    }
    if (ev && ev.t === 'change' && moving && before) {
      // Coins travel to the customer, who then walks off with them.
      const leave = part(p, 0.75, 1);
      withAlpha(ctx, 1 - leave, () => {
        drawCustomer(ctx, L.counterSpot + leave * 24, L.groundY, { ...o, money: null, variant: before.ordinal, t: leave });
      });
      const hop = ease(part(p, 0, 0.45));
      const pt = arcPoint(rx + 22, L.counterTop - 2, L.counterSpot + 18, L.groundY - 30, hop, 24);
      withAlpha(ctx, 1 - leave, () => drawCoins(ctx, pt.x + leave * 24, pt.y, { ...o, amount: changeAmount }));
    } else if (here) {
      const x = arriving ? lerp(queueX(L, 0), L.counterSpot, e) : L.counterSpot;
      drawCustomer(ctx, x, L.groundY, { ...o, money: here.money, variant: here.ordinal, t: arriving ? p : 0 });
    }
    if (ev && ev.t === 'change' && view.reduced) {
      drawCoins(ctx, L.counterSpot + 18, L.groundY - 30, { ...o, amount: changeAmount });
    }
  }

  // At the end Robo says the last printed line (not when the signboard shows it).
  if (view.done && sc.speech && !L.sign) {
    drawSpeech(ctx, L.robo.x + 22, L.robo.feetY - 60, { ...o, text: sc.speech, maxWidth: 160 });
  }

  const bad = view.badEvent;
  if (bad) {
    let bx = rx + 20;
    let by = L.robo.feetY - 84;
    if (bad.t === 'serve' && plates.length > 0) {
      bx = L.plates[plates.length - 1] + (view.shake || 0);
      by = L.counterTop - 22;
    }
    drawBadMark(ctx, bx, Math.max(13, by), o);
  }
}

// Small pure helpers shared by the game scenes and the renderer (docs/UI.md §5).
// No DOM, no timers: everything here can be unit tested in Node.

/** Logical canvas size; the renderer scales it to the card width. */
export const SCENE_W = 660;
export const SCENE_H = 203;

/** How long the shake after a bad action lasts (ms). */
export const SHAKE_MS = 420;

/** Clamp v into [lo, hi]. */
export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/** Linear interpolation from a to b at p (0..1). */
export function lerp(a, b, p) {
  return a + (b - a) * p;
}

/**
 * Ease in-out (quadratic) for tweens.
 * @param {number} p 0..1
 * @returns {number} 0..1
 */
export function ease(p) {
  const x = clamp(p, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
}

/**
 * Progress of a sub-part [from, to] of a step, as 0..1.
 * @param {number} p progress of the whole step (0..1)
 * @param {number} from
 * @param {number} to
 * @returns {number}
 */
export function part(p, from, to) {
  if (to <= from) return p >= to ? 1 : 0;
  return clamp((p - from) / (to - from), 0, 1);
}

/**
 * Horizontal shake offset after a bad action: a few px, dying away.
 * @param {number} elapsedMs time since the bad action started
 * @param {number} [amp] pixels
 * @returns {number} 0 once SHAKE_MS has passed
 */
export function shakeOffset(elapsedMs, amp = 4) {
  if (!(elapsedMs >= 0) || elapsedMs >= SHAKE_MS) return 0;
  const k = elapsedMs / SHAKE_MS;
  return Math.sin(k * Math.PI * 6) * amp * (1 - k);
}

/**
 * Draw `fn` with the origin moved to (x, y) and scaled by s, so a sprite drawn
 * at (0, 0) lands at (x, y) at that size.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} s
 * @param {() => void} fn
 */
export function scaled(ctx, x, y, s, fn) {
  ctx.save();
  ctx.translate(x, y);
  if (s !== 1) ctx.scale(s, s);
  fn();
  ctx.restore();
}

/**
 * Draw `fn` with a global alpha (multiplied with the current one).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} alpha 0..1
 * @param {() => void} fn
 */
export function withAlpha(ctx, alpha, fn) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = (ctx.globalAlpha ?? 1) * Math.min(1, alpha);
  fn();
  ctx.restore();
}

/**
 * Point on a hop from (x1, y1) to (x2, y2) that rises `lift` px at the middle.
 * @returns {{x: number, y: number}}
 */
export function arcPoint(x1, y1, x2, y2, p, lift = 36) {
  return { x: lerp(x1, x2, p), y: lerp(y1, y2, p) - Math.sin(Math.PI * clamp(p, 0, 1)) * lift };
}

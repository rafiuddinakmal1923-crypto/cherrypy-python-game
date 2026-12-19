/**
 * Placeholder sprite library for the game canvas (SDD §17, DB-01 to DB-04).
 *
 * Every sprite is `(ctx, x, y, opts = {})`, draws in logical canvas pixels,
 * wraps its drawing in save()/restore(), and takes colours from
 * `opts.palette ?? DEFAULT_PALETTE`. Nothing here reads the DOM except
 * `readPalette`, which the renderer calls once. To swap in real art later,
 * replace the function behind a name in SPRITES; callers do not change.
 *
 * Anchors (at size 1):
 *   drawTree     x = trunk centre, y = ground line. 84 wide, 138 tall. Canopy centre (x, y-96), r 42.
 *   drawFruit    x, y = centre. ripe r 11 (spikes to 15), raw 18x22, rotten 22x19.
 *   drawRobo     x = centre, y = feet. about 44 wide, 78 tall (antenna tip).
 *   drawBasket   x = centre, y = ground. 48 wide, 28 tall (fruit rise above).
 *   drawCompost  x = centre, y = ground. 44 wide, 36 tall.
 *   drawStall    x = centre, y = ground. default 220 x 120.
 *   drawSignboard / drawMenuBoard  x = centre, y = TOP edge.
 *   drawCustomer x = centre, y = feet. about 40 wide, 64 tall.
 *   drawSpeech   x, y = tip of the pointer (bottom-left); bubble rises up and right.
 *   everything else: x, y = centre (plate/coins: bottom centre).
 */

export const DEFAULT_PALETTE = Object.freeze({
  // Scene colours picked to match the approved mockup (tokens.css has no scene colours).
  sky: '#E6F1FA',
  grass: '#C9DDB4',
  ground: '#B2CB9A', // thin darker band on top of the grass strip
  trunk: '#8B5A3A',
  leaf: '#3E8E58',
  leafDark: '#2F7A48',
  ripe: '#F2B33D', // = --color-turmeric
  ripeEdge: '#B07A0C', // = --color-star
  raw: '#B4D77A',
  rawEdge: '#6E9A2E',
  // Text colours for state labels on the grass (WCAG 4.5:1, UI.md §7); the
  // fruit edges above are too light for 13 px text.
  ripeInk: '#7A5410', // = --color-turmeric-ink
  rawInk: '#48651E',
  rotten: '#7A4A2A',
  rottenEdge: '#3F2412',
  robo: '#2F6FB2', // --color-robo
  roboDark: '#1F4F86',
  roboFace: '#14304F',
  ink: '#1D2B22', // --color-ink
  muted: '#55645A', // --color-muted
  surface: '#FFFFFF', // --color-surface
  line: '#DCE5DD', // --color-line
  turmeric: '#F2B33D', // --color-turmeric
  pandan: '#1F7A4D', // --color-pandan
  alert: '#9A3412', // --color-alert-ink
  water: '#5BB5E8',
  coin: '#F2B33D',
  coinEdge: '#B07A0C', // --color-star
  stall: '#C98A4B',
  stallRoof: '#1F7A4D', // awning stripe, with surface
  board: '#1B231E', // --color-code-bg
  boardText: '#E6EDE8', // --color-code-text
  boardDim: '#85958C', // --color-code-dim: placeholder text on the board
  skin: '#E0A878',
  rice: '#FFFDF5',
  egg: '#FFFFFF',
  sambal: '#C0392B',
  tea: '#B5703B',
  compost: '#6B4B33',
});

/** Maps palette keys to the CSS tokens that carry the same colour. Others use --color-<kebab-key>. */
const TOKEN_FOR = {
  robo: '--color-robo',
  ink: '--color-ink',
  muted: '--color-muted',
  surface: '--color-surface',
  line: '--color-line',
  turmeric: '--color-turmeric',
  pandan: '--color-pandan',
  alert: '--color-alert-ink',
  coinEdge: '--color-star',
  board: '--color-code-bg',
  boardText: '--color-code-text',
  boardDim: '--color-code-dim',
  ripeInk: '--color-turmeric-ink',
};

/** Default fonts (canvas cannot use CSS var()). Families match tokens.css. */
export const FONT_UI = '700 13px Nunito, "Segoe UI", system-ui, sans-serif';
export const FONT_CODE = '400 13px "JetBrains Mono", Consolas, "Courier New", monospace';

/** Handy layout sizes at size 1 for the scene builder. */
export const SIZES = Object.freeze({
  tree: { w: 84, h: 138, canopyR: 42, canopyDy: -96, fruitDy: -100 },
  robo: { w: 44, h: 78 },
  basket: { w: 48, h: 28 },
  compost: { w: 44, h: 36 },
  stall: { w: 220, h: 120 },
  customer: { w: 40, h: 64 },
});

/**
 * Build a palette from the --color-* custom properties on an element.
 * Falls back to DEFAULT_PALETTE for anything missing, or entirely when
 * getComputedStyle does not exist (tests, workers).
 * @param {Element} [el]
 * @returns {Record<string,string>}
 */
export function readPalette(el) {
  if (typeof getComputedStyle !== 'function' || !el) return DEFAULT_PALETTE;
  let cs;
  try {
    cs = getComputedStyle(el);
  } catch {
    return DEFAULT_PALETTE;
  }
  const out = { ...DEFAULT_PALETTE };
  for (const key of Object.keys(DEFAULT_PALETTE)) {
    if (key === 'ground') continue; // --color-ground is the page background, not the strip
    const name = TOKEN_FOR[key] ?? `--color-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    const v = cs.getPropertyValue ? String(cs.getPropertyValue(name)).trim() : '';
    if (v) out[key] = v;
  }
  return out;
}

// ---------------------------------------------------------------- helpers

const TAU = Math.PI * 2;
const pal = (opts) => opts.palette ?? DEFAULT_PALETTE;

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function oval(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
}

/** Rounded rectangle path using only quadratic curves. */
function rrect(ctx, x, y, w, h, r = 4) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

function fillStroke(ctx, fill, stroke, lw = 2) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function line(ctx, x1, y1, x2, y2, color, lw = 2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function text(ctx, str, x, y, { font = FONT_UI, color, align = 'center', baseline = 'middle' } = {}) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

/** Move the origin to (x, y) and scale; draw in local coordinates. */
function local(ctx, x, y, scale, fn) {
  ctx.save();
  ctx.translate(x, y);
  if (scale !== 1) ctx.scale(scale, scale);
  fn();
  ctx.restore();
}

/** RM7.50 for 7.5, RM10 for 10. */
export function formatMoney(n) {
  const v = Number(n);
  return Number.isInteger(v) ? `RM${v}` : `RM${v.toFixed(2)}`;
}

/** Shorten a string to fit maxWidth, adding an ellipsis. */
function fitText(ctx, str, maxWidth) {
  const s = String(str);
  if (ctx.measureText(s).width <= maxWidth) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

/** Wrap text into at most maxLines lines; the last gets an ellipsis if text is cut. */
function wrapLines(ctx, str, maxWidth, maxLines) {
  const words = String(str).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  let i = 0;
  for (; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (ctx.measureText(next).width <= maxWidth || !cur) {
      cur = next;
    } else {
      if (lines.length === maxLines - 1) break;
      lines.push(cur);
      cur = words[i];
    }
  }
  const rest = words.slice(i).join(' ');
  if (i < words.length && cur && lines.length === maxLines - 1) {
    cur = fitText(ctx, `${cur} ${rest}`.trim(), maxWidth);
    if (!cur.endsWith('…')) cur = `${cur}…`;
  }
  if (cur) lines.push(fitText(ctx, cur, maxWidth));
  return lines.slice(0, maxLines);
}

// ---------------------------------------------------------------- Dusun

/** Sky background with two soft clouds. */
export function drawSky(ctx, w, h, opts = {}) {
  const p = pal(opts);
  ctx.save();
  ctx.fillStyle = p.sky;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = p.surface;
  oval(ctx, w * 0.2, h * 0.14, 34, 10);
  ctx.fill();
  oval(ctx, w * 0.74, h * 0.1, 28, 8);
  ctx.fill();
  ctx.restore();
}

/** Ground strip from y down to h. */
export function drawGround(ctx, y, w, h, opts = {}) {
  const p = pal(opts);
  ctx.save();
  ctx.fillStyle = p.grass;
  ctx.fillRect(0, y, w, Math.max(0, h - y));
  ctx.fillStyle = p.ground;
  ctx.fillRect(0, y, w, 3);
  ctx.restore();
}

/** Orchard gate: two posts and a beam with a small sign. x = centre, 90 wide, 72 tall. */
export function drawGate(ctx, x, groundY, opts = {}) {
  const p = pal(opts);
  ctx.save();
  ctx.fillStyle = p.trunk;
  ctx.fillRect(x - 45, groundY - 70, 9, 70);
  ctx.fillRect(x + 36, groundY - 70, 9, 70);
  rrect(ctx, x - 50, groundY - 76, 100, 10, 3);
  fillStroke(ctx, p.trunk, null);
  rrect(ctx, x - 26, groundY - 62, 52, 20, 4);
  fillStroke(ctx, p.surface, p.trunk, 2);
  if (opts.label) text(ctx, opts.label, x, groundY - 52, { color: p.ink, font: opts.font ?? FONT_UI });
  ctx.restore();
}

/**
 * Tree: trunk plus round canopy. `watered` 0..1+ darkens the canopy and adds drops.
 * x = trunk centre, groundY = ground line.
 */
export function drawTree(ctx, x, groundY, opts = {}) {
  const { size = 1, watered = 0 } = opts;
  const p = pal(opts);
  local(ctx, x, groundY, size, () => {
    rrect(ctx, -9, -72, 18, 72, 3);
    fillStroke(ctx, p.trunk, null);
    circle(ctx, 0, -96, 42);
    fillStroke(ctx, p.leaf, null);
    if (watered > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.3 + watered * 0.3);
      circle(ctx, 0, -96, 42);
      fillStroke(ctx, p.leafDark, null);
      ctx.restore();
      for (const dx of [-16, 0, 16]) {
        oval(ctx, dx, -52 + Math.abs(dx) / 4, 2.4, 3.6);
        fillStroke(ctx, p.water, null);
      }
    }
  });
}

/**
 * Durian by state. Shape differs as well as colour (NFR-13):
 * ripe = round with spikes, raw = smooth oval, rotten = squashed with crack and dots.
 */
export function drawFruit(ctx, x, y, opts = {}) {
  const { state = 'ripe', size = 1 } = opts;
  const p = pal(opts);
  local(ctx, x, y, size, () => {
    if (state === 'raw') {
      oval(ctx, 0, 0, 9, 11);
      fillStroke(ctx, p.raw, p.rawEdge, 2);
      line(ctx, 0, -11, 0, -15, p.rawEdge, 2); // stalk
    } else if (state === 'rotten') {
      // squashed, lumpy outline
      ctx.beginPath();
      ctx.moveTo(-11, 2);
      ctx.quadraticCurveTo(-12, -8, -3, -8);
      ctx.quadraticCurveTo(2, -10, 8, -6);
      ctx.quadraticCurveTo(13, -1, 10, 6);
      ctx.quadraticCurveTo(0, 11, -11, 2);
      ctx.closePath();
      fillStroke(ctx, p.rotten, p.rottenEdge, 2);
      // crack
      ctx.beginPath();
      ctx.moveTo(-6, -7);
      ctx.lineTo(-1, -1);
      ctx.lineTo(-4, 3);
      ctx.lineTo(1, 8);
      ctx.strokeStyle = p.rottenEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      // dots
      for (const [dx, dy] of [[5, -2], [7, 3], [3, 4]]) {
        circle(ctx, dx, dy, 1.3);
        fillStroke(ctx, p.rottenEdge, null);
      }
    } else {
      // ripe: spikes first, round body on top
      const spikes = 12;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * TAU;
        const ax = Math.cos(a);
        const ay = Math.sin(a);
        const px = -ay;
        const py = ax;
        ctx.beginPath();
        ctx.moveTo(ax * 9.5 + px * 2.6, ay * 9.5 + py * 2.6);
        ctx.lineTo(ax * 15, ay * 15);
        ctx.lineTo(ax * 9.5 - px * 2.6, ay * 9.5 - py * 2.6);
        ctx.closePath();
        fillStroke(ctx, p.ripeEdge, null);
      }
      circle(ctx, 0, 0, 11);
      fillStroke(ctx, p.ripe, p.ripeEdge, 2);
    }
  });
}

const STATE_ICON = { ripe: '✓', raw: '◔', rotten: '✕' };

/** Label centred under a tree: icon plus text. Colour follows the state. */
export function drawStateLabel(ctx, x, y, opts = {}) {
  const { state = 'ripe', text: str = '' } = opts;
  const p = pal(opts);
  const color = state === 'ripe' ? p.ripeInk : state === 'raw' ? p.rawInk : p.ink;
  ctx.save();
  text(ctx, `${STATE_ICON[state] ?? '·'} ${str}`.trim(), x, y, { font: opts.font ?? FONT_UI, color });
  ctx.restore();
}

/**
 * Robo, Pak Abu's helper. x = centre, groundY = feet.
 * pose: idle | walk | look | pick | water | happy | confused. t (0..1) drives walk bob and water tilt.
 */
export function drawRobo(ctx, x, groundY, opts = {}) {
  const { pose = 'idle', size = 1, facing = 1, t = 0 } = opts;
  const p = pal(opts);
  const f = facing < 0 ? -1 : 1;
  const swing = Math.sin(t * TAU);
  const bob = pose === 'walk' ? -Math.abs(swing) * 2.5 : pose === 'happy' ? -Math.abs(swing) * 3 : 0;
  local(ctx, x, groundY, size, () => {
    ctx.save();
    ctx.scale(f, 1);
    ctx.translate(0, bob);
    // legs and feet
    const lx = pose === 'walk' ? swing * 4 : 0;
    for (const [dx, dz] of [[-8, lx], [8, -lx]]) {
      rrect(ctx, dx - 5 + dz, -9, 10, 9, 3);
      fillStroke(ctx, p.roboDark, null);
    }
    // arms (behind body for the idle ones)
    const arm = (sx, ex, ey, color = p.roboDark) => line(ctx, sx, -32, ex, ey, color, 6);
    const hand = (hx, hy) => {
      circle(ctx, hx, hy, 3.6);
      fillStroke(ctx, p.roboDark, null);
    };
    // body
    rrect(ctx, -15, -42, 30, 33, 8);
    fillStroke(ctx, p.robo, null);
    rrect(ctx, -7, -34, 14, 9, 3); // chest panel
    fillStroke(ctx, p.roboDark, null);
    circle(ctx, 0, -29.5, 2);
    fillStroke(ctx, p.turmeric, null);
    // arms by pose
    if (pose === 'pick') {
      arm(-15, -21, -22);
      arm(15, 22, -58);
      hand(22, -60);
    } else if (pose === 'water') {
      arm(-15, -21, -22);
      arm(15, 27, -34);
      // watering can held out front, tilting with t
      ctx.save();
      ctx.translate(30, -36);
      ctx.rotate(0.15 + 0.5 * Math.min(1, Math.max(0, t)));
      rrect(ctx, -8, -7, 16, 13, 3);
      fillStroke(ctx, p.water, p.roboDark, 1.5);
      line(ctx, 8, -2, 15, -7, p.roboDark, 3); // spout
      ctx.restore();
    } else if (pose === 'happy') {
      arm(-15, -24, -60);
      arm(15, 24, -60);
      hand(-24, -62);
      hand(24, -62);
    } else if (pose === 'look') {
      arm(-15, -21, -22);
      arm(15, 12, -56); // hand over the brow
      hand(12, -57);
    } else if (pose === 'walk') {
      arm(-15, -19 - swing * 4, -20 + swing * 3);
      arm(15, 19 + swing * 4, -20 - swing * 3);
    } else {
      arm(-15, -21, -20);
      arm(15, 21, -20);
      if (pose === 'confused') line(ctx, 15, -32, 20, -44, p.roboDark, 6);
    }
    // head
    ctx.save();
    if (pose === 'confused') {
      ctx.translate(0, -42);
      ctx.rotate(-0.2);
      ctx.translate(0, 42);
    }
    line(ctx, 0, -64, 0, -72, p.roboDark, 2); // antenna
    const antennaY = pose === 'happy' ? -76 : -74;
    circle(ctx, pose === 'confused' ? 2 : 0, antennaY, 3.2);
    fillStroke(ctx, pose === 'happy' ? p.coin : p.turmeric, null);
    rrect(ctx, -14, -64, 28, 23, 9);
    fillStroke(ctx, p.robo, null);
    rrect(ctx, -10, -59, 20, 13, 6); // visor
    fillStroke(ctx, p.roboFace, null);
    if (pose === 'happy') {
      for (const ex of [-4.5, 4.5]) {
        ctx.beginPath();
        ctx.arc(ex, -52, 2.4, Math.PI, 0);
        ctx.strokeStyle = p.surface;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, -52, 3.6, 0.15, Math.PI - 0.15);
      ctx.strokeStyle = p.surface;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (pose === 'confused') {
      circle(ctx, -4.5, -53, 2.2);
      fillStroke(ctx, p.surface, null);
      circle(ctx, 4.5, -53, 3.2);
      fillStroke(ctx, p.surface, null);
      ctx.beginPath();
      ctx.moveTo(-4, -48.5);
      ctx.lineTo(-1.5, -49.8);
      ctx.lineTo(1.5, -48.5);
      ctx.lineTo(4, -49.8);
      ctx.strokeStyle = p.surface;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      const er = pose === 'look' ? 3.3 : 2.5;
      const eo = pose === 'look' || pose === 'walk' ? 1.5 : 0;
      circle(ctx, -4.5 + eo, -53, er);
      fillStroke(ctx, p.surface, null);
      circle(ctx, 4.5 + eo, -53, er);
      fillStroke(ctx, p.surface, null);
    }
    ctx.restore();
    ctx.restore();
    // badge (not mirrored)
    if (pose === 'confused') {
      circle(ctx, 14 * f, -80, 8);
      fillStroke(ctx, p.alert, p.surface, 1.5);
      text(ctx, '?', 14 * f, -79.5, { color: p.surface, font: '800 12px Nunito, "Segoe UI", sans-serif' });
    }
  });
}

/** Basket with up to 6 small fruit and a count badge when count > 0. x = centre, groundY = ground. */
export function drawBasket(ctx, x, groundY, opts = {}) {
  const { count = 0 } = opts;
  const p = pal(opts);
  ctx.save();
  const n = Math.min(6, Math.max(0, Math.floor(count)));
  for (let i = 0; i < n; i++) {
    const cx = x - 15 + (i % 3) * 15;
    const cy = groundY - 26 - Math.floor(i / 3) * 8;
    circle(ctx, cx, cy, 7);
    fillStroke(ctx, p.ripe, p.ripeEdge, 1.5);
  }
  ctx.beginPath();
  ctx.moveTo(x - 24, groundY - 24);
  ctx.lineTo(x + 24, groundY - 24);
  ctx.lineTo(x + 19, groundY);
  ctx.lineTo(x - 19, groundY);
  ctx.closePath();
  fillStroke(ctx, p.trunk, p.rottenEdge, 1.5);
  for (const dy of [-16, -8]) line(ctx, x - 22 + (-dy - 8) / 4, groundY + dy, x + 22 - (-dy - 8) / 4, groundY + dy, p.rottenEdge, 1);
  if (count > 0) {
    circle(ctx, x + 22, groundY - 28, 9);
    fillStroke(ctx, p.pandan, p.surface, 1.5);
    text(ctx, String(count), x + 22, groundY - 27.5, { color: p.surface, font: opts.font ?? FONT_UI });
  }
  ctx.restore();
}

/** Compost bin; count shown on a badge when > 0. x = centre, groundY = ground. */
export function drawCompost(ctx, x, groundY, opts = {}) {
  const { count = 0 } = opts;
  const p = pal(opts);
  ctx.save();
  rrect(ctx, x - 20, groundY - 28, 40, 28, 4);
  fillStroke(ctx, p.compost, p.rottenEdge, 1.5);
  rrect(ctx, x - 23, groundY - 36, 46, 9, 3);
  fillStroke(ctx, p.rotten, p.rottenEdge, 1.5);
  // little leaf mark so it reads as compost, not a basket
  oval(ctx, x, groundY - 14, 7, 3.5, -0.6);
  fillStroke(ctx, p.leaf, null);
  if (count > 0) {
    circle(ctx, x + 20, groundY - 34, 9);
    fillStroke(ctx, p.alert, p.surface, 1.5);
    text(ctx, String(count), x + 20, groundY - 33.5, { color: p.surface, font: opts.font ?? FONT_UI });
  }
  ctx.restore();
}

/** Water drops fanning out. t 0..1 animates (drops spread and fade). */
export function drawSplash(ctx, x, y, opts = {}) {
  const t = Math.min(1, Math.max(0, opts.t ?? 0));
  const p = pal(opts);
  ctx.save();
  ctx.globalAlpha = 1 - t * 0.8;
  const angles = [-2.4, -1.9, -1.57, -1.25, -0.75];
  for (const a of angles) {
    const d = 6 + t * 16;
    oval(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d + t * t * 10, 2.4, 3.4, a + Math.PI / 2);
    fillStroke(ctx, p.water, null);
  }
  ctx.restore();
}

/** Small clock face; the hand sweeps with t (0..1 = one full turn). Centre = (x, y), radius 14. */
export function drawClock(ctx, x, y, opts = {}) {
  const t = opts.t ?? 0;
  const p = pal(opts);
  ctx.save();
  circle(ctx, x, y, 14);
  fillStroke(ctx, p.surface, p.ink, 2.5);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    line(ctx, x + Math.cos(a) * 10, y + Math.sin(a) * 10, x + Math.cos(a) * 12, y + Math.sin(a) * 12, p.muted, 1.5);
  }
  const a = t * TAU - Math.PI / 2;
  line(ctx, x, y, x + Math.cos(a) * 10, y + Math.sin(a) * 10, p.alert, 2);
  circle(ctx, x, y, 1.8);
  fillStroke(ctx, p.ink, null);
  ctx.restore();
}

const LOOK_SYMBOL = { ripe: '✓', raw: '◔', rotten: '✕', empty: '·' };

/** Speech bubble with the look() result symbol. Centre = (x, y), about 30 x 26. */
export function drawLookIcon(ctx, x, y, opts = {}) {
  const { result = 'empty' } = opts;
  const p = pal(opts);
  ctx.save();
  rrect(ctx, x - 15, y - 13, 30, 22, 8);
  fillStroke(ctx, p.surface, p.ink, 2);
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 8);
  ctx.lineTo(x - 10, y + 15);
  ctx.lineTo(x, y + 8);
  ctx.closePath();
  fillStroke(ctx, p.surface, p.ink, 2);
  rrect(ctx, x - 7, y + 6, 10, 4, 0); // hide the seam under the bubble
  fillStroke(ctx, p.surface, null);
  const color = result === 'ripe' ? p.ripeInk : result === 'raw' ? p.rawInk : p.ink;
  text(ctx, LOOK_SYMBOL[result] ?? '·', x, y - 1.5, { color, font: opts.font ?? '800 16px Nunito, "Segoe UI", sans-serif' });
  ctx.restore();
}

/** Red cross in a circle marking a wrong action. Centre = (x, y), radius 12. */
export function drawBadMark(ctx, x, y, opts = {}) {
  const p = pal(opts);
  ctx.save();
  circle(ctx, x, y, 12);
  fillStroke(ctx, p.alert, p.surface, 2);
  line(ctx, x - 4.5, y - 4.5, x + 4.5, y + 4.5, p.surface, 3);
  line(ctx, x + 4.5, y - 4.5, x - 4.5, y + 4.5, p.surface, 3);
  ctx.restore();
}

/** Water tank gauge with number. Centre = (x, y), 30 x 42. Shows `level/max` when max is given. */
export function drawTank(ctx, x, y, opts = {}) {
  const { level = 0, max = 0 } = opts;
  const p = pal(opts);
  ctx.save();
  rrect(ctx, x - 15, y - 21, 30, 42, 6);
  fillStroke(ctx, p.surface, p.ink, 2);
  const frac = max > 0 ? Math.min(1, Math.max(0, level / max)) : level > 0 ? 1 : 0;
  if (frac > 0) {
    const h = 34 * frac;
    ctx.save();
    rrect(ctx, x - 15, y - 21, 30, 42, 6);
    ctx.clip();
    ctx.fillStyle = p.water;
    ctx.fillRect(x - 15, y + 17 - h, 30, h);
    ctx.restore();
  }
  text(ctx, max > 0 ? `${level}/${max}` : String(level), x, y - 1, { color: p.ink, font: opts.font ?? FONT_UI });
  ctx.restore();
}

// ---------------------------------------------------------------- Gerai

/** Stall: counter plus striped awning roof. x = centre, groundY = ground. Default 220 x 120. */
export function drawStall(ctx, x, groundY, opts = {}) {
  const { width = 220, height = 120 } = opts;
  const p = pal(opts);
  ctx.save();
  const left = x - width / 2;
  const awningH = Math.min(34, height * 0.3);
  const top = groundY - height;
  const counterH = Math.min(46, height * 0.4);
  // posts
  ctx.fillStyle = p.trunk;
  ctx.fillRect(left + 6, top + awningH, 7, height - awningH);
  ctx.fillRect(left + width - 13, top + awningH, 7, height - awningH);
  // counter
  rrect(ctx, left, groundY - counterH, width, counterH, 4);
  fillStroke(ctx, p.stall, p.trunk, 2);
  ctx.fillStyle = p.trunk;
  ctx.fillRect(left - 4, groundY - counterH - 4, width + 8, 6);
  // striped awning
  const stripes = Math.max(4, Math.round(width / 28));
  const sw = width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.beginPath();
    ctx.moveTo(left + i * sw, top);
    ctx.lineTo(left + (i + 1) * sw, top);
    ctx.lineTo(left + (i + 1) * sw + 2, top + awningH - 6);
    ctx.arc(left + (i + 0.5) * sw + 1, top + awningH - 6, sw / 2 + 1, 0, Math.PI);
    ctx.lineTo(left + i * sw - 2, top + awningH - 6);
    ctx.closePath();
    fillStroke(ctx, i % 2 ? p.surface : p.stallRoof, null);
  }
  ctx.restore();
}

/**
 * Signboard showing up to 3 lines of printed text. x = centre, y = TOP edge.
 * Height = 22 + 18 * 3 = 76 at default; width default 200.
 */
export function drawSignboard(ctx, x, y, opts = {}) {
  const { lines = [], width = 200, emptyText = '' } = opts;
  const p = pal(opts);
  const font = opts.font ?? FONT_CODE;
  ctx.save();
  const shown = lines.slice(0, 3);
  const h = 22 + 18 * 3;
  line(ctx, x - width / 3, y + h, x - width / 3, y + h + 8, p.trunk, 4);
  line(ctx, x + width / 3, y + h, x + width / 3, y + h + 8, p.trunk, 4);
  rrect(ctx, x - width / 2, y, width, h, 8);
  fillStroke(ctx, p.board, p.trunk, 3);
  ctx.font = font;
  if (shown.length === 0) {
    text(ctx, fitText(ctx, emptyText, width - 20), x, y + h / 2, { font, color: p.boardDim });
  } else {
    shown.forEach((ln, i) => {
      ctx.font = font;
      text(ctx, fitText(ctx, ln, width - 20), x - width / 2 + 12, y + 20 + i * 18, { font, color: p.boardText, align: 'left' });
    });
  }
  ctx.restore();
}

/**
 * Chalkboard menu listing `name = text` rows. x = centre, y = TOP edge.
 * Height = 34 + 20 * items.length + 8; width default 200.
 */
export function drawMenuBoard(ctx, x, y, opts = {}) {
  const { items = [], width = 200, title = '' } = opts;
  const p = pal(opts);
  const font = opts.font ?? FONT_CODE;
  ctx.save();
  const h = 34 + 20 * items.length + 8;
  rrect(ctx, x - width / 2, y, width, h, 8);
  fillStroke(ctx, p.board, p.trunk, 3);
  text(ctx, fitText(ctx, title, width - 20), x, y + 18, { font: opts.titleFont ?? FONT_UI, color: p.turmeric });
  line(ctx, x - width / 2 + 10, y + 30, x + width / 2 - 10, y + 30, p.muted, 1);
  items.forEach((it, i) => {
    ctx.font = font;
    text(ctx, fitText(ctx, `${it.name} = ${it.text}`, width - 20), x - width / 2 + 12, y + 44 + i * 20, { font, color: p.boardText, align: 'left' });
  });
  ctx.restore();
}

const SHIRTS = ['pandan', 'turmeric', 'robo', 'alert'];
const HAIR = ['#2B1B12', '#5A3A22', '#1D1D1D', '#7A4A2A'];
const SKIN = ['#E0A878', '#C68642', '#F1C27D', '#8D5524'];

/** Customer: simple person; holds a note showing RM money when money != null. x = centre, groundY = feet. */
export function drawCustomer(ctx, x, groundY, opts = {}) {
  const { money = null, variant = 0, t = 0 } = opts;
  const p = pal(opts);
  const v = ((Math.floor(variant) % 4) + 4) % 4;
  const bob = Math.sin(t * TAU) * 1.2;
  local(ctx, x, groundY, 1, () => {
    ctx.translate(0, bob);
    for (const dx of [-6, 6]) {
      rrect(ctx, dx - 4, -14, 8, 14, 3);
      fillStroke(ctx, p.ink, null);
    }
    rrect(ctx, -12, -42, 24, 30, 8);
    fillStroke(ctx, p[SHIRTS[v]], null);
    line(ctx, -12, -34, -17, -20, SKIN[v], 5);
    circle(ctx, 0, -52, 10);
    fillStroke(ctx, SKIN[v], null);
    ctx.beginPath();
    ctx.arc(0, -53, 10.5, Math.PI, TAU);
    ctx.closePath();
    fillStroke(ctx, HAIR[v], null);
    circle(ctx, -3.5, -51, 1.2);
    fillStroke(ctx, p.ink, null);
    circle(ctx, 3.5, -51, 1.2);
    fillStroke(ctx, p.ink, null);
    if (money != null) {
      line(ctx, 12, -34, 20, -42, SKIN[v], 5);
      rrect(ctx, 10, -64, 36, 18, 3);
      fillStroke(ctx, '#CFE8C8', p.pandan, 1.5); // banknote green
      text(ctx, formatMoney(money), 28, -54.5, { color: p.ink, font: opts.font ?? '800 11px Nunito, "Segoe UI", sans-serif' });
    } else {
      line(ctx, 12, -34, 17, -20, SKIN[v], 5);
    }
  });
}

/** Little coin stack plus RM label. x = centre, y = base of the stack. */
export function drawCoins(ctx, x, y, opts = {}) {
  const { amount = 0 } = opts;
  const p = pal(opts);
  ctx.save();
  const n = Math.max(1, Math.min(5, Math.ceil(Number(amount) / 5) || 1));
  for (let i = 0; i < n; i++) {
    oval(ctx, x, y - 3 - i * 4, 10, 4);
    fillStroke(ctx, p.coin, p.coinEdge, 1.5);
  }
  text(ctx, formatMoney(amount), x, y - 4 * n - 10, { color: p.ink, font: opts.font ?? FONT_UI });
  ctx.restore();
}

/** Plate with a simple food shape. x = centre, y = bottom of plate. About 48 wide. */
export function drawPlate(ctx, x, y, opts = {}) {
  const { item = '' } = opts;
  const p = pal(opts);
  ctx.save();
  if (item === 'teh tarik') {
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 26);
    ctx.lineTo(x + 9, y - 26);
    ctx.lineTo(x + 7, y - 2);
    ctx.lineTo(x - 7, y - 2);
    ctx.closePath();
    fillStroke(ctx, p.tea, p.rottenEdge, 1.5);
    ctx.fillStyle = p.surface;
    ctx.fillRect(x - 8.5, y - 30, 17, 4); // foam
    oval(ctx, x, y - 1, 20, 4);
    fillStroke(ctx, p.surface, p.line, 1.5);
    ctx.restore();
    return;
  }
  oval(ctx, x, y - 5, 24, 6);
  fillStroke(ctx, p.surface, p.line, 2);
  if (item === 'nasi lemak') {
    ctx.beginPath();
    ctx.arc(x, y - 6, 13, Math.PI, 0);
    ctx.closePath();
    fillStroke(ctx, p.rice, p.line, 1);
    oval(ctx, x + 12, y - 8, 6, 3.5);
    fillStroke(ctx, p.egg, p.line, 1);
    circle(ctx, x + 12, y - 8, 1.6);
    fillStroke(ctx, p.ripe, null);
    oval(ctx, x - 12, y - 8, 4.5, 2.6);
    fillStroke(ctx, p.sambal, null);
  } else if (item === 'durian') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const ax = Math.cos(a);
      const ay = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(x + ax * 7 - ay * 2, y - 14 + ay * 7 + ax * 2);
      ctx.lineTo(x + ax * 11, y - 14 + ay * 11);
      ctx.lineTo(x + ax * 7 + ay * 2, y - 14 + ay * 7 - ax * 2);
      ctx.closePath();
      fillStroke(ctx, p.ripeEdge, null);
    }
    circle(ctx, x, y - 14, 8);
    fillStroke(ctx, p.ripe, p.ripeEdge, 1.5);
  }
  ctx.restore();
}

/**
 * Speech bubble, text wrapped to 2 lines with ellipsis. (x, y) = pointer tip;
 * the bubble sits above and to the right of it.
 */
export function drawSpeech(ctx, x, y, opts = {}) {
  const { text: str = '', maxWidth = 160 } = opts;
  const p = pal(opts);
  const font = opts.font ?? FONT_UI;
  ctx.save();
  ctx.font = font;
  const lines = wrapLines(ctx, str, maxWidth, 2);
  const widest = Math.max(20, ...lines.map((l) => ctx.measureText(l).width));
  const w = widest + 20;
  const h = 12 + 17 * Math.max(1, lines.length);
  const bx = x - 8;
  const by = y - 10 - h;
  rrect(ctx, bx, by, w, h, 10);
  fillStroke(ctx, p.surface, p.ink, 2);
  ctx.beginPath();
  ctx.moveTo(bx + 6, by + h - 1);
  ctx.lineTo(x, y);
  ctx.lineTo(bx + 20, by + h - 1);
  ctx.closePath();
  fillStroke(ctx, p.surface, null);
  line(ctx, bx + 6, by + h, x, y, p.ink, 2);
  line(ctx, x, y, bx + 20, by + h, p.ink, 2);
  lines.forEach((l, i) => text(ctx, l, bx + 10, by + 6 + 17 * i + 8.5, { font, color: p.ink, align: 'left' }));
  ctx.restore();
}

/** Every sprite by name, so tests and a future art swap can enumerate them. */
export const SPRITES = {
  drawSky,
  drawGround,
  drawGate,
  drawTree,
  drawFruit,
  drawStateLabel,
  drawRobo,
  drawBasket,
  drawCompost,
  drawSplash,
  drawClock,
  drawLookIcon,
  drawBadMark,
  drawTank,
  drawStall,
  drawSignboard,
  drawMenuBoard,
  drawCustomer,
  drawCoins,
  drawPlate,
  drawSpeech,
};

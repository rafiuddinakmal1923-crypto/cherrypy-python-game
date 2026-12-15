// Pure, DOM-free game model for the canvas renderer (docs/UI.md §5, SDD §5.3, §7.5).
// It replays the action log of one scenario run and mirrors how src/runner/robo.py
// changes the world. Nothing here touches the DOM, canvas or timers.

/**
 * @typedef {{ state: string, picked: boolean, thrown: boolean, watered: number, seen: (string|null) }} TreeView
 * @typedef {object} World
 * @property {TreeView[]} trees
 * @property {number} x Robo's tree index (-1 = at the gate).
 * @property {number} basket Durians picked.
 * @property {number} compost Durians thrown away.
 * @property {(number|null)} tank Litres at the start (robo.py never decrements it).
 * @property {number[]} queue Customers still waiting (money each).
 * @property {(number|null)} customer Money of the customer at the counter.
 * @property {{ item: string, qty: number, ok: boolean }[]} served
 * @property {number[]} changeGiven
 * @property {number} customersSeen
 * @property {(number|null)} look Tree index Robo last checked.
 * @typedef {{ t: string, x: (number|null), ok: (boolean|null), bad: boolean, from: number }} GameEvent
 */

const MAX_BUBBLE_LINES = 3;
const BUBBLE_LINE_CHARS = 28;
const MENU_TEXT_CHARS = 18;
const MENU_TYPES = new Set(['int', 'float', 'str', 'bool']);

/**
 * Builds the world before any action runs.
 * @param {object} setup A scenario setup ({ trees, start, customers, tank }).
 * @returns {World}
 */
export function initialWorld(setup) {
  const s = setup ?? {};
  return {
    trees: (s.trees ?? []).map((state) => ({
      state,
      picked: false,
      thrown: false,
      watered: 0,
      seen: null,
    })),
    x: s.start ?? 0,
    basket: 0,
    compost: 0,
    tank: s.tank ?? null,
    queue: [...(s.customers ?? [])],
    customer: null,
    served: [],
    changeGiven: [],
    customersSeen: 0,
    look: null,
  };
}

function withTree(world, index, patch) {
  const trees = world.trees.slice();
  trees[index] = { ...trees[index], ...patch };
  return trees;
}

/**
 * Applies one logged action to a world without mutating it.
 * @param {World} world
 * @param {object} action One entry of a run's action log (key `t`).
 * @returns {{ world: World, event: GameEvent }}
 */
export function applyAction(world, action) {
  const t = action?.t;
  const hasTree = Number.isInteger(action?.x) && world.trees[action.x] !== undefined;
  const event = {
    t,
    x: hasTree ? action.x : null,
    ok: null,
    bad: false,
    from: world.x,
  };
  const next = { ...world };

  switch (t) {
    case 'move':
      next.x = action.x;
      event.x = action.x;
      break;
    case 'check':
      if (hasTree) {
        next.trees = withTree(world, action.x, { seen: action.result ?? null });
        next.look = action.x;
      }
      break;
    case 'pick':
      event.ok = Boolean(action.ok);
      if (event.ok && hasTree) {
        next.trees = withTree(world, action.x, { picked: true });
        next.basket = world.basket + 1;
      } else if (!event.ok) {
        event.bad = true;
      }
      break;
    case 'throw':
      event.ok = Boolean(action.ok);
      if (event.ok && hasTree) {
        next.trees = withTree(world, action.x, { thrown: true });
        next.compost = world.compost + 1;
      } else if (!event.ok) {
        event.bad = true;
      }
      break;
    case 'water':
      if (hasTree) {
        next.trees = withTree(world, action.x, { watered: world.trees[action.x].watered + 1 });
      }
      break;
    case 'wait':
      break;
    case 'customer':
      next.customer = action.money ?? 0;
      next.queue = world.queue.slice(1);
      next.customersSeen = world.customersSeen + 1;
      break;
    case 'serve':
      event.ok = Boolean(action.ok);
      event.bad = !event.ok;
      next.served = [
        ...world.served,
        { item: action.item, qty: action.qty ?? 1, ok: event.ok },
      ];
      break;
    case 'change':
      next.changeGiven = [...world.changeGiven, action.amount];
      break;
    default:
      break;
  }
  return { world: next, event };
}

/**
 * Replays an action log from the scenario setup, stopping after the first bad action.
 * `frames` has one more entry than `events`; the frame after a bad action equals the
 * frame before it, and later actions are not replayed.
 * @param {object} setup
 * @param {object[]} actions
 * @returns {{ frames: World[], events: GameEvent[], stopAt: (number|null) }}
 */
export function replay(setup, actions) {
  const frames = [initialWorld(setup)];
  const events = [];
  let stopAt = null;
  for (const action of actions ?? []) {
    const { world, event } = applyAction(frames[frames.length - 1], action);
    frames.push(world);
    events.push(event);
    if (event.bad) {
      stopAt = events.length - 1;
      break;
    }
  }
  return { frames, events, stopAt };
}

/**
 * Milliseconds each action takes to play.
 * @param {{ speed?: number, count?: number, reducedMotion?: boolean }} [options]
 * @returns {number} 300 at 1x, 150 at 2x, 75 when there are more than 40 actions.
 */
export function stepMs({ speed = 1, count = 0 } = {}) {
  if (count > 40) return 75;
  return speed >= 2 ? 150 : 300;
}

/**
 * Which scene to draw for a level.
 * @param {{ world: string }} level
 * @returns {'gerai'|'dusun'|'pasar'}
 */
export function sceneKind(level) {
  const w = level?.world;
  return w === 'dusun' || w === 'pasar' ? w : 'gerai';
}

function cut(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * The last printed lines for the signboard / speech bubble.
 * @param {string} stdout
 * @param {number} [max]
 * @returns {string[]}
 */
export function signLines(stdout, max = MAX_BUBBLE_LINES) {
  const lines = String(stdout ?? '').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines.slice(-max).map((l) => cut(l, BUBBLE_LINE_CHARS));
}

function floatText(n) {
  if (Number.isNaN(n)) return 'nan';
  if (!Number.isFinite(n)) return n > 0 ? 'inf' : '-inf';
  if (Number.isInteger(n) && Math.abs(n) < 1e16) return `${Object.is(n, -0) ? '-0' : n}.0`;
  return String(n).replace(/e([+-])(\d)$/, 'e$10$2');
}

/**
 * Shows a value the way Python would, for the menu board.
 * @param {*} value
 * @param {string} type Python type name from the run's varTypes.
 * @returns {string}
 */
export function formatPyValue(value, type) {
  if (type === 'str') return `"${value}"`;
  if (type === 'bool') return value ? 'True' : 'False';
  if (type === 'NoneType') return 'None';
  if (type === 'float' && typeof value === 'number') return floatText(value);
  return String(value);
}

/**
 * Items for the menu board: simple variables in assignment order.
 * @param {Record<string, *>} vars
 * @param {Record<string, string>} varTypes
 * @param {number} [max]
 * @returns {{ name: string, text: string }[]}
 */
export function menuItems(vars, varTypes, max = 6) {
  const items = [];
  for (const [name, value] of Object.entries(vars ?? {})) {
    const type = varTypes?.[name];
    if (!MENU_TYPES.has(type)) continue;
    items.push({ name, text: cut(formatPyValue(value, type), MENU_TEXT_CHARS) });
    if (items.length >= max) break;
  }
  return items;
}

/**
 * A language-neutral summary of the scene, for the renderer's accessible text.
 * @param {World} world
 * @param {string} kind From sceneKind().
 * @returns {object}
 */
export function sceneSummary(world, kind) {
  return {
    kind,
    x: world.x,
    trees: world.trees.map((t) => ({ state: t.state, picked: t.picked, thrown: t.thrown })),
    basket: world.basket,
    compost: world.compost,
    customers: world.customersSeen,
    served: world.served.filter((s) => s.ok).length,
    change: world.changeGiven.length,
  };
}

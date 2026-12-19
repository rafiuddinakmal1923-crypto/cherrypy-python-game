// Game view renderer (docs/UI.md §5, SDD §5.3, TASKS.md M6). Draws the
// scenario's world on a canvas and replays a run's action log with
// requestAnimationFrame: 300 ms per action at 1x, 150 ms at 2x, 75 ms for
// runs over 40 actions; a bad action shakes, gets the bad mark and stops the
// replay. prefers-reduced-motion jumps from step to step at the same pacing.
// Exported helpers above createGameView are pure (tested in Node).
import {
  initialWorld, replay as replayLog, stepMs, sceneKind, signLines, menuItems, sceneSummary,
} from './model.js';
import { readPalette, DEFAULT_PALETTE, formatMoney } from './sprites.js';
import { SCENE_W, SCENE_H, SHAKE_MS, clamp, shakeOffset } from './anim.js';
import { dusunFlags, dusunLayout, drawDusun, tankLevel, waterings } from './dusun.js';
import { geraiFlags, geraiLayout, drawGerai, MENU_ROWS } from './gerai.js';

const GERAI_ACTIONS = new Set(['customer', 'serve', 'change']);
/** Longest frame gap the replay counts: keeps pace on slow PCs, but a tab that
 *  was hidden resumes where it was instead of skipping to the end. */
const MAX_DT = 1000;

/**
 * How long one action plays.
 * @param {{ bad?: boolean }|null} event
 * @param {number} ms from stepMs()
 * @param {boolean} reduced
 * @returns {number}
 */
export function stepDuration(event, ms, reduced) {
  return event?.bad && !reduced ? Math.max(ms, SHAKE_MS) : ms;
}

/**
 * Move the replay position on by dt ms.
 * @param {{ index: number, elapsed: number }} pos
 * @param {number} dt
 * @param {number} count number of actions to play
 * @param {(i: number) => number} durationAt ms for action i
 * @returns {{ index: number, elapsed: number }} index === count when finished
 */
export function advance(pos, dt, count, durationAt) {
  let { index } = pos;
  let elapsed = pos.elapsed + Math.max(0, dt);
  while (index < count) {
    const d = Math.max(1, durationAt(index));
    if (elapsed < d) break;
    elapsed -= d;
    index += 1;
  }
  return { index, elapsed: index >= count ? 0 : elapsed };
}

/**
 * Robo's pose when the replay is over.
 * @param {{ bad?: boolean, error?: boolean, passed?: boolean }} r
 * @returns {'happy'|'confused'|'idle'}
 */
export function endPose({ bad = false, error = false, passed = false } = {}) {
  if (bad || error) return 'confused';
  return passed ? 'happy' : 'idle';
}

/**
 * Index of the first stall action in a Hari Pasar run (-1 when there is none).
 * @param {{ t: string }[]} events
 * @returns {number}
 */
export function firstStallEvent(events) {
  return (events ?? []).findIndex((ev) => GERAI_ACTIONS.has(ev?.t));
}

/**
 * The card readout: "Basket: n", "Watered: n", "Customers: n" or "Served: n".
 * @param {{ phase: 'row'|'stall', world: object, dusun?: object, gerai?: object, setup?: object }} info
 * @param {(k: string, p?: object) => string} t
 * @returns {string}
 */
export function readoutText(info, t) {
  const { world } = info;
  if (info.phase === 'row') {
    if (info.dusun?.basket) return t('game.basket', { n: world.basket });
    if (info.dusun?.water) return t('game.watered', { n: waterings(world) });
    return '';
  }
  if (info.gerai?.pasar) return t('game.served', { n: world.served.filter((s) => s.ok).length });
  if (info.gerai?.queue) {
    const total = info.setup?.customers?.length ?? 0;
    return t('game.customers', { n: Math.min(world.customersSeen, total) });
  }
  return '';
}

/**
 * Accessible summary of a scene, e.g. "Robo is at tree 3 of 6. Basket: 2."
 * @param {object} info { phase, world, dusun, gerai, setup, tank, signLines, menu, speech, bad }
 * @param {(k: string, p?: object) => string} t
 * @returns {string}
 */
export function sceneLabel(info, t) {
  const { world } = info;
  const s = sceneSummary(world, info.phase === 'row' ? 'dusun' : 'gerai');
  const out = [];
  if (info.phase === 'row') {
    out.push(s.x < 0 ? t('game.aria.gate') : t('game.aria.tree', { x: s.x + 1, n: s.trees.length }));
    const list = s.trees.map((tr) => {
      if (tr.picked) return t('game.aria.picked');
      if (tr.thrown) return t('game.aria.thrown');
      return t(`game.state.${tr.state}`);
    });
    if (list.length) out.push(t('game.aria.trees', { list: list.join(', ') }));
    if (info.dusun?.basket) out.push(`${t('game.basket', { n: s.basket })}.`);
    if (info.dusun?.compost) out.push(t('game.aria.compost', { n: s.compost }));
    if (info.dusun?.tank && info.tank != null) out.push(t('game.aria.tank', { n: info.tank, max: info.setup?.tank ?? 0 }));
    if (!info.dusun?.basket && info.dusun?.water) out.push(`${t('game.watered', { n: waterings(world) })}.`);
  } else {
    out.push(t('game.aria.stall'));
    const g = info.gerai ?? {};
    if (g.sign) {
      out.push(info.signLines?.length ? t('game.aria.sign', { text: info.signLines.join(' / ') }) : `${t('game.signBlank')}.`);
    }
    if (g.menu && info.menu?.length) {
      out.push(t('game.aria.menu', { items: info.menu.map((m) => `${m.name} = ${m.text}`).join(', ') }));
    }
    if (g.queue) {
      const total = info.setup?.customers?.length ?? 0;
      out.push(t('game.aria.customers', { n: Math.min(s.customers, total) }));
      if (world.queue.length) out.push(t('game.aria.waiting', { n: world.queue.length }));
    }
    if (g.pasar) out.push(t('game.aria.served', { n: s.served }));
    if (world.changeGiven.length) {
      out.push(t('game.aria.change', { list: world.changeGiven.map((a) => formatMoney(a)).join(', ') }));
    }
    if (info.speech && !g.sign) out.push(t('game.aria.says', { text: info.speech }));
  }
  if (info.bad) out.push(t('game.aria.confused'));
  return out.join(' ');
}

/**
 * Everything the renderer needs for one scenario (pure).
 * @param {object} level
 * @param {object} scenario { id, setup }
 * @param {object|null} result one scenario's run result, or null before a run
 * @param {{ passed?: boolean }} [opts]
 * @returns {object}
 */
export function buildScene(level, scenario, result, opts = {}) {
  const kind = sceneKind(level);
  const setup = scenario?.setup ?? {};
  const played = result
    ? replayLog(setup, result.actions ?? [])
    : { frames: [initialWorld(setup)], events: [], stopAt: null };
  const bad = played.stopAt != null;
  const error = Boolean(result?.error);
  const passed = opts.passed ?? (Boolean(result) && !bad && !error);
  const dusun = kind === 'gerai' ? null : dusunFlags(level, setup);
  const gerai = kind === 'dusun' ? null : geraiFlags(level, setup, kind);
  const nTrees = setup.trees?.length ?? 0;
  const lines = signLines(result?.stdout ?? '');
  let finalTank = null;
  const v = result?.vars?.tank;
  if (dusun?.tank && !bad && typeof v === 'number' && Number.isFinite(v)) finalTank = Math.max(0, v);
  return {
    kind,
    level,
    setup,
    hasResult: Boolean(result),
    frames: played.frames,
    events: played.events,
    stopAt: played.stopAt,
    bad,
    error,
    passed,
    pose: endPose({ bad, error, passed }),
    actionCount: result?.actions?.length ?? 0,
    split: kind === 'pasar' ? firstStallEvent(played.events) : -1,
    dusun,
    dusunLayout: dusun ? dusunLayout({ n: nTrees, ...dusun }) : null,
    gerai,
    geraiLayout: gerai ? geraiLayout(gerai) : null,
    signLines: lines,
    speech: lines.length ? lines[lines.length - 1] : '',
    // The newest variables are the answers (e.g. level 5's change), so keep the last rows.
    menu: menuItems(result?.vars, result?.varTypes, Infinity).slice(-MENU_ROWS),
    finalTank,
  };
}

/**
 * Which part of the scene is on screen when `index` actions have started.
 * @param {object} scene from buildScene
 * @param {number} index current action index (events.length when done)
 * @returns {'row'|'stall'}
 */
export function phaseAt(scene, index) {
  if (scene.kind === 'dusun') return 'row';
  if (scene.kind === 'gerai') return 'stall';
  return scene.split >= 0 && index >= scene.split ? 'stall' : 'row';
}

/** Info for readoutText / sceneLabel for a world in a scene. */
function infoFor(scene, world, phase, done) {
  let tank = scene.dusun?.tank ? tankLevel(world, scene.setup) : null;
  if (done && scene.finalTank != null) tank = scene.finalTank;
  return {
    phase,
    world,
    dusun: scene.dusun,
    gerai: scene.gerai,
    setup: scene.setup,
    tank,
    signLines: scene.signLines,
    menu: scene.menu,
    speech: done ? scene.speech : '',
    bad: done && scene.bad,
  };
}

/**
 * Create the game view on a canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {{ getText?: (k: string, p?: object) => string, onUpdate?: (u: { readout: string, label: string }) => void }} [opts]
 *   getText: i18n t(); onUpdate: called when the card readout or the summary changes
 * @returns {{ show: Function, replay: Function, setSpeed: Function, resize: Function, redraw: Function, destroy: Function, onDone: Function }}
 */
export function createGameView(canvas, { getText = (k) => k, onUpdate = null } = {}) {
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  const win = typeof window !== 'undefined' ? window : null;
  canvas.setAttribute('role', 'img');
  let palette = DEFAULT_PALETTE;
  try {
    palette = readPalette(canvas);
  } catch {
    palette = DEFAULT_PALETTE;
  }

  let scene = null;
  let pos = { index: 0, elapsed: 0 };
  let playing = false;
  let done = false;
  let raf = 0;
  let lastNow = 0;
  let speed = 1;
  let doneFns = [];
  let lastReadout = null;
  let alive = true;

  const mq = win?.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = Boolean(mq?.matches);
  const onMotion = () => {
    reduced = Boolean(mq?.matches);
    draw();
  };
  mq?.addEventListener?.('change', onMotion);

  const msNow = () => stepMs({ speed, count: scene?.actionCount ?? 0 });
  const durationAt = (i) => stepDuration(scene.events[i], msNow(), reduced);

  function stop() {
    if (raf && win?.cancelAnimationFrame) win.cancelAnimationFrame(raf);
    raf = 0;
    playing = false;
  }

  function currentView() {
    const n = scene.events.length;
    if (playing && pos.index < n) {
      const i = pos.index;
      const event = scene.events[i];
      const ms = msNow();
      return {
        index: i,
        before: scene.frames[i],
        after: scene.frames[i + 1],
        event,
        p: reduced ? 1 : clamp(pos.elapsed / ms, 0, 1),
        reduced,
        done: false,
        pose: 'idle',
        shake: event.bad && !reduced ? shakeOffset(pos.elapsed) : 0,
        badEvent: event.bad ? event : null,
      };
    }
    const last = done ? scene.frames[scene.frames.length - 1] : scene.frames[0];
    return {
      index: done ? n : 0,
      before: last,
      after: last,
      event: null,
      p: 1,
      reduced,
      done,
      pose: done ? scene.pose : 'idle',
      shake: 0,
      badEvent: done && scene.stopAt != null ? scene.events[scene.stopAt] : null,
    };
  }

  function draw() {
    if (!ctx || !scene || !alive) return;
    const view = currentView();
    const phase = phaseAt(scene, view.index);
    const bw = canvas.width || SCENE_W;
    const bh = canvas.height || SCENE_H;
    ctx.setTransform(bw / SCENE_W, 0, 0, bh / SCENE_H, 0, 0);
    ctx.clearRect(0, 0, SCENE_W, SCENE_H);
    const sc = {
      palette,
      getText,
      setup: scene.setup,
      finalTank: scene.finalTank,
      flags: scene.gerai,
      signLines: scene.signLines,
      menu: scene.menu,
      speech: scene.speech,
    };
    if (phase === 'row') drawDusun(ctx, scene.dusunLayout, view, sc);
    else drawGerai(ctx, scene.geraiLayout, view, sc);

    const readout = readoutText(infoFor(scene, view.after, phase, view.done), getText);
    if (readout !== lastReadout) {
      lastReadout = readout;
      emit(readout);
    }
  }

  function finalLabel() {
    const n = scene.events.length;
    const world = scene.frames[scene.frames.length - 1];
    return sceneLabel(infoFor(scene, world, phaseAt(scene, scene.hasResult ? n : 0), scene.hasResult), getText);
  }

  function emit(readout) {
    const label = finalLabel();
    canvas.setAttribute('aria-label', label);
    onUpdate?.({ readout, label });
  }

  function finish() {
    stop();
    done = true;
    draw();
    for (const fn of [...doneFns]) {
      try {
        fn({ passed: scene.passed, bad: scene.bad });
      } catch (err) {
        console.error(err);
      }
    }
  }

  function tick(now) {
    raf = 0;
    if (!alive || !playing) return;
    const dt = lastNow ? Math.min(MAX_DT, now - lastNow) : 0;
    lastNow = now;
    pos = advance(pos, dt, scene.events.length, durationAt);
    if (pos.index >= scene.events.length) {
      finish();
      return;
    }
    draw();
    raf = win.requestAnimationFrame(tick);
  }

  function start() {
    stop();
    pos = { index: 0, elapsed: 0 };
    done = false;
    if (!scene?.hasResult) {
      draw();
      return;
    }
    playing = true;
    lastNow = 0;
    draw();
    if (win?.requestAnimationFrame) raf = win.requestAnimationFrame(tick);
    else finish();
  }

  function resize() {
    if (!alive) return;
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    const cssW = rect?.width || 0;
    const cssH = rect?.height || 0;
    if (cssW > 0 && cssH > 0) {
      const dpr = win?.devicePixelRatio || 1;
      const bw = Math.max(1, Math.round(cssW * dpr));
      const bh = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== bw) canvas.width = bw;
      if (canvas.height !== bh) canvas.height = bh;
    }
    draw();
  }

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

  // The self-hosted fonts may finish loading after the first draw; canvas text
  // does not update by itself, so draw again when they arrive.
  const fonts = win?.document?.fonts ?? null;
  const onFonts = () => draw();
  fonts?.addEventListener?.('loadingdone', onFonts);

  return {
    /**
     * Show a scenario: its starting world (result null) or a replay of a run.
     * Cancels any replay in progress.
     * @param {object} level
     * @param {object} scenario
     * @param {object|null} result
     * @param {{ passed?: boolean }} [opts] passed: this scenario passed its checks (Robo cheers at the end)
     */
    show(level, scenario, result, opts = {}) {
      stop();
      scene = buildScene(level, scenario, result ?? null, opts);
      lastReadout = null;
      start();
    },
    /** Play the current run again from the start. */
    replay() {
      if (scene) start();
    },
    /**
     * Replay speed (1 or 2); applies at once, also mid-replay.
     * @param {number} s
     */
    setSpeed(s) {
      const next = Number(s) >= 2 ? 2 : 1;
      if (next === speed) return;
      const before = scene ? msNow() : 0;
      speed = next;
      if (playing && before) pos = { ...pos, elapsed: pos.elapsed * (msNow() / before) };
    },
    resize,
    /** Draw again (e.g. after a language change). */
    redraw() {
      lastReadout = null;
      draw();
    },
    /**
     * Call cb whenever a replay finishes (not when it is cancelled).
     * @param {(r: { passed: boolean, bad: boolean }) => void} cb
     * @returns {() => void} unsubscribe
     */
    onDone(cb) {
      doneFns.push(cb);
      return () => {
        doneFns = doneFns.filter((f) => f !== cb);
      };
    },
    /** Whether a replay is running. */
    get playing() {
      return playing;
    },
    destroy() {
      alive = false;
      stop();
      ro?.disconnect();
      mq?.removeEventListener?.('change', onMotion);
      fonts?.removeEventListener?.('loadingdone', onFonts);
      doneFns = [];
      scene = null;
    },
  };
}


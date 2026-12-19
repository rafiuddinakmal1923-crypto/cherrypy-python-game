// Sound engine, recipes and soundtrack scheduler, against a fake AudioContext
// (there is no Web Audio in Node).
import { describe, it, expect, beforeEach } from 'vitest';
import { createAudioEngine, STORAGE_KEY } from '../../src/audio/audio.js';
import { SOUNDS, SOUND_NAMES, MAX_SOUND_SECONDS } from '../../src/audio/sounds.js';
import {
  createMusic, songStep, STEP_SECONDS, LOOP_STEPS, AHEAD_SECONDS, TICK_MS, degreeFreq,
} from '../../src/audio/music.js';
import { audioToggleLabel } from '../../src/ui/audio-toggles.js';
import { t, setLang, _resetForTests } from '../../src/i18n/i18n.js';

const param = (v = 0) => ({
  value: v,
  setValueAtTime() {},
  linearRampToValueAtTime() {},
  exponentialRampToValueAtTime() {},
  cancelScheduledValues() {},
});

/** Records every oscillator with its start/stop times. */
function makeFakeCtx(state = 'running') {
  const ctx = {
    currentTime: 0,
    state,
    oscillators: [],
    resumed: 0,
    destination: { id: 'dest' },
    resume() { this.resumed += 1; this.state = 'running'; return Promise.resolve(); },
    createGain() { return { gain: param(1), connect() {}, disconnect() { this.gone = true; } }; },
    createBiquadFilter() { return { type: '', frequency: param(), Q: param(), connect() {} }; },
    createOscillator() {
      const o = { type: 'sine', frequency: param(), connect() {}, started: null, stopped: null, start(t) { this.started = t; }, stop(t) { this.stopped = t; } };
      ctx.oscillators.push(o);
      return o;
    },
  };
  return ctx;
}

function makeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

function makeDoc() {
  const l = {};
  return {
    hidden: false,
    addEventListener: (n, f) => (l[n] ??= new Set()).add(f),
    removeEventListener: (n, f) => l[n]?.delete(f),
    fire(n) { [...(l[n] ?? [])].forEach((f) => f()); },
    count: (n) => l[n]?.size ?? 0,
  };
}

function makeTimers() {
  const q = [];
  return {
    setTimer: (f, ms) => { const h = { f, ms }; q.push(h); return h; },
    clearTimer: (h) => { if (h) h.f = null; },
    /** Run the oldest pending timer. */
    run() { const x = q.shift(); if (x?.f) x.f(); return Boolean(x?.f); },
    pending: () => q.filter((x) => x.f).length,
  };
}

function setup(over = {}) {
  const ctxs = [];
  const timers = makeTimers();
  const doc = makeDoc();
  const storage = makeStorage();
  const AudioContext = function Fake() { const c = makeFakeCtx(over.state); ctxs.push(c); return c; };
  const engine = createAudioEngine({ AudioContext, storage, document: doc, ...timers, ...over.env });
  return { engine, ctxs, timers, doc, storage, ctx: () => ctxs[0] };
}

describe('toggles', () => {
  it('start off and create no AudioContext', () => {
    const s = setup();
    expect(s.engine.getState()).toEqual({ sfx: false, music: false });
    expect(s.ctxs).toHaveLength(0);
  });
  it('persist in sessionStorage under the cherrypy. prefix', () => {
    expect(STORAGE_KEY.startsWith('cherrypy.')).toBe(true);
    const s = setup();
    s.engine.setSfx(true);
    expect(JSON.parse(s.storage.map.get(STORAGE_KEY))).toEqual({ sfx: true, music: false });
    s.engine.setMusic(true);
    expect(JSON.parse(s.storage.map.get(STORAGE_KEY))).toEqual({ sfx: true, music: true });
  });
  it('restore a saved choice, and ignore junk', () => {
    const e = createAudioEngine({ AudioContext: null, document: null, storage: makeStorage({ [STORAGE_KEY]: '{"sfx":true}' }) });
    expect(e.getState()).toEqual({ sfx: true, music: false });
    const j = createAudioEngine({ AudioContext: null, document: null, storage: makeStorage({ [STORAGE_KEY]: 'nope' }) });
    expect(j.getState()).toEqual({ sfx: false, music: false });
  });
  it('survive blocked storage', () => {
    const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
    const e = createAudioEngine({ AudioContext: null, document: null, storage: bad });
    e.setSfx(true);
    expect(e.getState().sfx).toBe(true);
  });
  it('tell listeners', () => {
    const s = setup();
    const seen = [];
    const off = s.engine.onChange((st) => seen.push(st));
    s.engine.setMusic(true);
    off();
    s.engine.setSfx(true);
    expect(seen).toEqual([{ sfx: false, music: true }]);
  });
  it('create and resume the AudioContext when switched on', () => {
    const s = setup({ state: 'suspended' });
    s.engine.setSfx(true);
    expect(s.ctxs).toHaveLength(1);
    expect(s.ctx().resumed).toBe(1);
    expect(s.ctx().state).toBe('running');
  });
});

describe('play()', () => {
  it('is a no-op while sound effects are off', () => {
    const s = setup();
    expect(s.engine.play('pass')).toBe(false);
    expect(s.ctxs).toHaveLength(0);
  });
  it('is a no-op for an unknown name', () => {
    const s = setup();
    s.engine.setSfx(true);
    const before = s.ctx().oscillators.length;
    expect(s.engine.play('nope')).toBe(false);
    expect(s.ctx().oscillators).toHaveLength(before);
  });
  it('is a silent no-op without AudioContext', () => {
    const e = createAudioEngine({ AudioContext: null, document: null, storage: makeStorage() });
    e.setSfx(true);
    e.setMusic(true);
    expect(e.play('pass')).toBe(false);
    expect(e.init()).toBeTypeOf('function');
  });
  it('is a silent no-op when the constructor throws', () => {
    const e = createAudioEngine({ AudioContext: function Boom() { throw new Error('no'); }, document: null, storage: makeStorage() });
    e.setSfx(true);
    expect(e.play('pass')).toBe(false);
  });
  it('schedules a sound when on', () => {
    const s = setup();
    s.engine.setSfx(true);
    const before = s.ctx().oscillators.length;
    expect(s.engine.play('pass')).toBe(true);
    expect(s.ctx().oscillators.length).toBeGreaterThan(before);
  });
});

describe('recipes', () => {
  it('has the six effects', () => {
    expect(SOUND_NAMES.sort()).toEqual(['hint', 'notYet', 'pass', 'run', 'star', 'unlock']);
  });
  for (const name of SOUND_NAMES) {
    it(`${name} stays within its duration, and under ${MAX_SOUND_SECONDS} s`, () => {
      const ctx = makeFakeCtx();
      const t0 = 10;
      SOUNDS[name].play(ctx, { connect() {} }, t0);
      expect(SOUNDS[name].duration).toBeLessThanOrEqual(MAX_SOUND_SECONDS);
      expect(ctx.oscillators.length).toBeGreaterThan(0);
      for (const o of ctx.oscillators) {
        expect(o.started).toBeGreaterThanOrEqual(t0);
        expect(o.stopped).toBeGreaterThan(o.started);
        expect(o.stopped).toBeLessThanOrEqual(t0 + SOUNDS[name].duration + 1e-9);
      }
    });
  }
});

describe('song', () => {
  it('is 16 bars at 80 bpm and wraps', () => {
    expect(LOOP_STEPS).toBe(128);
    expect(STEP_SECONDS).toBeCloseTo(0.375);
    expect(songStep(LOOP_STEPS + 3)).toEqual(songStep(3));
  });
  it('uses pentatonic notes only', () => {
    const ok = new Set([0, 2, 4, 7, 9]);
    for (let i = 0; i < LOOP_STEPS; i += 1) {
      const f = songStep(i).melody;
      if (f == null) continue;
      const semis = Math.round(12 * Math.log2(f / degreeFreq(0)));
      expect(ok.has(((semis % 12) + 12) % 12)).toBe(true);
    }
  });
  it('varies across the loop', () => {
    const phrase = (p) => Array.from({ length: 32 }, (_, i) => songStep(p * 32 + i).melody).join();
    expect(new Set([0, 1, 2, 3].map(phrase)).size).toBe(4);
  });
});

describe('music scheduler', () => {
  function startMusic() {
    const ctx = makeFakeCtx();
    const timers = makeTimers();
    const out = { connect() {} };
    const m = createMusic(ctx, out, timers);
    return { ctx, timers, m };
  }
  /** Distinct start times of oscillators, in order. */
  const startTimes = (ctx) => [...new Set(ctx.oscillators.map((o) => o.started))].sort((a, b) => a - b);

  it('schedules only inside the look-ahead window, then re-arms its timer', () => {
    const { ctx, timers, m } = startMusic();
    m.start();
    expect(timers.pending()).toBe(1);
    for (const s of startTimes(ctx)) expect(s).toBeLessThan(ctx.currentTime + AHEAD_SECONDS);
    expect(m.isRunning()).toBe(true);
  });
  it('plays 5 s of music without gaps or duplicate steps', () => {
    const { ctx, timers, m } = startMusic();
    m.start();
    while (ctx.currentTime < 5) {
      ctx.currentTime += TICK_MS / 1000;
      timers.run();
    }
    const starts = startTimes(ctx);
    expect(starts.length).toBeGreaterThan(5);
    // Rests leave holes, but every start sits on the step grid: no overlap, no drift.
    for (const x of starts) {
      const k = (x - starts[0]) / STEP_SECONDS;
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6);
    }
    expect(Math.max(...starts)).toBeLessThanOrEqual(ctx.currentTime + AHEAD_SECONDS + 1e-9);
    // Each step was scheduled exactly once: the position matches the time covered.
    const covered = Math.ceil((ctx.currentTime + AHEAD_SECONDS - 0.05) / STEP_SECONDS - 1e-9);
    expect(m.position()).toBe(covered % LOOP_STEPS);
  });
  it('does not fire a burst of old notes after a stall', () => {
    const { ctx, timers, m } = startMusic();
    m.start();
    const n = startTimes(ctx).length;
    ctx.currentTime = 60;
    timers.run();
    expect(startTimes(ctx).length - n).toBeLessThanOrEqual(2);
  });
  it('stops cleanly: no timers left, bus faded and disconnected', () => {
    const { ctx, timers, m } = startMusic();
    m.start();
    const count = ctx.oscillators.length;
    m.stop();
    expect(m.isRunning()).toBe(false);
    timers.run(); // the stale tick must do nothing
    timers.run(); // the disconnect timer
    expect(ctx.oscillators.length).toBe(count);
    expect(timers.pending()).toBe(0);
  });
  it('start twice does not double-schedule; resume continues where it paused', () => {
    const { ctx, timers, m } = startMusic();
    m.start();
    m.start();
    expect(timers.pending()).toBe(1);
    ctx.currentTime = 1;
    timers.run();
    const pos = m.position();
    m.stop();
    m.start();
    expect(m.position()).toBeGreaterThanOrEqual(pos); // continued, not restarted from 0
  });
});

describe('engine music', () => {
  it('starts on toggle, stops on toggle off', () => {
    const s = setup();
    s.engine.setMusic(true);
    expect(s.ctx().oscillators.length).toBeGreaterThan(0);
    expect(s.timers.pending()).toBe(1);
    s.engine.setMusic(false);
    s.timers.run();
    s.timers.run();
    expect(s.timers.pending()).toBe(0);
  });
  it('pauses when the tab is hidden and resumes when visible', () => {
    const s = setup();
    const dispose = s.engine.init();
    s.engine.setMusic(true);
    const n1 = s.ctx().oscillators.length;
    s.doc.hidden = true;
    s.doc.fire('visibilitychange');
    s.timers.run(); // stale tick
    s.ctx().currentTime = 3;
    s.timers.run();
    expect(s.ctx().oscillators.length).toBe(n1);
    s.doc.hidden = false;
    s.doc.fire('visibilitychange');
    for (let i = 0; i < 40; i += 1) { s.ctx().currentTime += 0.025; s.timers.run(); }
    expect(s.ctx().oscillators.length).toBeGreaterThan(n1);
    dispose();
    expect(s.doc.count('visibilitychange')).toBe(0);
  });
  it('does not resume after hiding if music is switched off meanwhile', () => {
    const s = setup();
    s.engine.init();
    s.engine.setMusic(true);
    s.doc.hidden = true;
    s.doc.fire('visibilitychange');
    s.engine.setMusic(false);
    const n = s.ctx().oscillators.length;
    s.doc.hidden = false;
    s.doc.fire('visibilitychange');
    expect(s.ctx().oscillators.length).toBe(n);
  });
  it('a restored "music on" waits for a click or key before making any sound', () => {
    const ctxs = [];
    const timers = makeTimers();
    const doc = makeDoc();
    const storage = makeStorage({ [STORAGE_KEY]: '{"sfx":false,"music":true}' });
    const e = createAudioEngine({ AudioContext: function F() { const c = makeFakeCtx(); ctxs.push(c); return c; }, storage, document: doc, ...timers });
    e.init();
    expect(ctxs).toHaveLength(0);
    expect(timers.pending()).toBe(0);
    doc.fire('pointerdown');
    expect(ctxs).toHaveLength(1);
    expect(ctxs[0].oscillators.length).toBeGreaterThan(0);
    expect(doc.count('pointerdown')).toBe(0);
    expect(doc.count('keydown')).toBe(0);
  });
});

describe('toggle labels', () => {
  beforeEach(() => _resetForTests());
  it('read "<name>: on/off" in English and Malay', () => {
    setLang('en');
    expect(audioToggleLabel('sfx', false, t)).toBe('Sound effects: off');
    expect(audioToggleLabel('music', true, t)).toBe('Music: on');
    setLang('ms');
    expect(audioToggleLabel('sfx', true, t)).toBe('Kesan bunyi: buka');
    expect(audioToggleLabel('music', false, t)).toBe('Muzik: tutup');
  });
});

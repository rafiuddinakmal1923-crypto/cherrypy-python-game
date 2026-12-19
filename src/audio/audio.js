// Audio engine: two independent switches (sound effects, music), both OFF on
// every new session. The choice lives in sessionStorage only, so a fresh
// launch on a shared lab PC starts silent. One lazily created AudioContext,
// created/resumed only after a click on a toggle (or a later click or key
// press when a choice was restored after a reload), so browser autoplay rules
// are respected. If Web Audio is missing, everything is a silent no-op.
import { SOUNDS } from './sounds.js';
import { createMusic } from './music.js';

/** sessionStorage key (the app's `cherrypy.` prefix). */
export const STORAGE_KEY = 'cherrypy.audio.v1';
export const SFX_VOLUME = 0.25;
export const MUSIC_VOLUME = 0.08;

/**
 * Build an engine. All environment access is injectable so tests can run in Node.
 * @param {object} [env]
 * @param {Function|null} [env.AudioContext] constructor (null = unavailable)
 * @param {Storage|null} [env.storage] defaults to sessionStorage
 * @param {Document|null} [env.document] defaults to the page document
 * @param {Function} [env.setTimer]
 * @param {Function} [env.clearTimer]
 */
export function createAudioEngine(env = {}) {
  const g = globalThis;
  const getCtor = () => (env.AudioContext !== undefined ? env.AudioContext : g.AudioContext ?? g.webkitAudioContext ?? null);
  const getStorage = () => {
    if (env.storage !== undefined) return env.storage;
    try {
      return g.sessionStorage ?? null;
    } catch {
      return null;
    }
  };
  const doc = env.document !== undefined ? env.document : g.document ?? null;
  const timers = { setTimer: env.setTimer, clearTimer: env.clearTimer };

  const state = { sfx: false, music: false };
  try {
    const raw = JSON.parse(getStorage()?.getItem(STORAGE_KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      state.sfx = raw.sfx === true;
      state.music = raw.music === true;
    }
  } catch {
    /* unreadable choice: stay silent */
  }

  const listeners = new Set();
  let ctx = null;
  let failed = false;
  let sfxBus = null;
  let musicOut = null;
  let music = null;
  let musicLive = false; // music was started by a gesture and the tab is not hidden
  let gestureOff = null;

  function persist() {
    try {
      getStorage()?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage blocked: the choice lasts until reload */
    }
  }
  const emit = () => listeners.forEach((f) => f({ ...state }));

  function ensure() {
    if (ctx) return ctx;
    const Ctor = getCtor();
    if (failed || !Ctor) return null;
    try {
      ctx = new Ctor();
      sfxBus = ctx.createGain();
      sfxBus.gain.value = SFX_VOLUME;
      sfxBus.connect(ctx.destination);
      musicOut = ctx.createGain();
      musicOut.gain.value = MUSIC_VOLUME;
      musicOut.connect(ctx.destination);
      music = createMusic(ctx, musicOut, timers);
    } catch {
      ctx = null;
      failed = true;
    }
    return ctx;
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') {
      try {
        ctx.resume()?.catch?.(() => {});
      } catch {
        /* ignore */
      }
    }
  }

  const hidden = () => Boolean(doc && doc.hidden);

  function startMusic() {
    if (!ensure()) return;
    resume();
    musicLive = true;
    if (!hidden()) music.start();
  }

  function stopMusic() {
    musicLive = false;
    music?.stop();
  }

  function clearGesture() {
    gestureOff?.();
    gestureOff = null;
  }

  return {
    /** Current switches: `{ sfx, music }`. */
    getState: () => ({ ...state }),

    /** Turn sound effects on or off. Call from a click handler. */
    setSfx(on) {
      state.sfx = Boolean(on);
      persist();
      if (state.sfx && ensure()) {
        resume();
        SOUNDS.run.play(ctx, sfxBus, ctx.currentTime + 0.02); // a little "it's on" blip
      }
      emit();
    },

    /** Turn music on or off. Call from a click handler. */
    setMusic(on) {
      state.music = Boolean(on);
      persist();
      clearGesture();
      if (state.music) startMusic();
      else stopMusic();
      emit();
    },

    /**
     * Play a sound effect by name. A no-op when sound effects are off, the
     * name is unknown, or Web Audio is unavailable.
     * @param {'run'|'pass'|'notYet'|'star'|'hint'|'unlock'} name
     * @returns {boolean} true when it was scheduled
     */
    play(name) {
      const sound = SOUNDS[name];
      if (!state.sfx || !sound || !ensure()) return false;
      resume();
      sound.play(ctx, sfxBus, ctx.currentTime + 0.02);
      return true;
    },

    /** Subscribe to switch changes; returns an unsubscribe function. */
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    /**
     * Hook up the tab-visibility pause, and (when music was left on before a
     * reload) wait for the first click or key press before starting it.
     * @returns {() => void} dispose
     */
    init() {
      if (!doc) return () => {};
      const onVis = () => {
        if (doc.hidden) music?.stop();
        else if (musicLive && state.music) {
          resume();
          music?.start();
        }
      };
      doc.addEventListener('visibilitychange', onVis);
      if (state.music && getCtor()) {
        const go = () => {
          clearGesture();
          if (state.music) startMusic();
        };
        doc.addEventListener('pointerdown', go);
        doc.addEventListener('keydown', go);
        gestureOff = () => {
          doc.removeEventListener('pointerdown', go);
          doc.removeEventListener('keydown', go);
        };
      }
      return () => {
        doc.removeEventListener('visibilitychange', onVis);
        clearGesture();
      };
    },
  };
}

/** The app's one engine. */
const engine = createAudioEngine();

/** @returns {{ sfx: boolean, music: boolean }} */
export const getAudioState = () => engine.getState();
/** @param {boolean} on */
export const setSfx = (on) => engine.setSfx(on);
/** @param {boolean} on */
export const setMusic = (on) => engine.setMusic(on);
/**
 * Play a sound effect if effects are on (silent otherwise).
 * @param {'run'|'pass'|'notYet'|'star'|'hint'|'unlock'} name
 */
export const play = (name) => engine.play(name);
/** @param {(s: { sfx: boolean, music: boolean }) => void} fn */
export const onAudioChange = (fn) => engine.onChange(fn);
/** Start the visibility pause and the restored-choice gesture wait. */
export const initAudio = () => engine.init();

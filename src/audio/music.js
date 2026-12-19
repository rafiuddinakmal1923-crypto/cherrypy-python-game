// Background soundtrack: an original, calm 16-bar loop (C major pentatonic,
// 80 bpm) with a marimba-like melody, a soft pad and a slow bass. It is
// scheduled ahead on the AudioContext clock (look-ahead scheduler), so it
// never stutters and does no heavy work on the main thread.
import { tone } from './sounds.js';

export const BPM = 80;
/** One step is an eighth note, in seconds. */
export const STEP_SECONDS = 60 / BPM / 2;
export const STEPS_PER_BAR = 8;
export const LOOP_BARS = 16;
export const LOOP_STEPS = STEPS_PER_BAR * LOOP_BARS;
/** How often the scheduler wakes, ms. */
export const TICK_MS = 25;
/** How far ahead of the audio clock notes are scheduled, seconds. */
export const AHEAD_SECONDS = 0.12;

const SCALE = [0, 2, 4, 7, 9]; // C D E G A
const midiFreq = (m) => 440 * 2 ** ((m - 69) / 12);
/** Scale degree to Hz: 0 = C4, 5 = C5, 9 = A5. */
export const degreeFreq = (d) => midiFreq(60 + 12 * Math.floor(d / 5) + SCALE[d % 5]);

// One chord per bar, C - Am - F - G, repeated four times over the loop.
const CHORDS = [
  { bass: 48, pad: [60, 64, 67] },
  { bass: 45, pad: [57, 60, 64] },
  { bass: 41, pad: [57, 60, 65] },
  { bass: 43, pad: [59, 62, 67] },
];

// Four 4-bar phrases (32 steps each) of scale degrees; -1 is a rest.
const A = [
  2, -1, 3, -1, 5, -1, 3, 2,
  4, -1, -1, 3, 2, -1, 0, -1,
  3, -1, 4, -1, 5, -1, 4, 3,
  1, -1, 3, -1, 1, -1, -1, -1,
];
const A2 = [...A.slice(0, 24), 1, -1, 3, 5, 3, -1, 1, -1];
const B = [
  5, -1, 7, -1, 6, 5, 3, -1,
  4, -1, 5, -1, 7, -1, 5, 4,
  5, -1, 4, -1, 3, -1, 4, -1,
  6, -1, 5, 3, 1, -1, -1, -1,
];
const A3 = [...A.slice(0, 8), 4, -1, 2, -1, 3, -1, 0, -1, ...A.slice(16)];
const PHRASES = [A, A2, B, A3];

/**
 * What plays at one step of the loop.
 * @param {number} i step index, 0 to LOOP_STEPS - 1 (wraps)
 * @returns {{ bar: number, melody: number|null, bass: number|null, pad: number[]|null, accent: boolean }}
 */
export function songStep(i) {
  const s = ((i % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS;
  const bar = Math.floor(s / STEPS_PER_BAR);
  const pos = s % STEPS_PER_BAR;
  const chord = CHORDS[bar % 4];
  const d = PHRASES[Math.floor(bar / 4)][(bar % 4) * STEPS_PER_BAR + pos];
  return {
    bar,
    melody: d >= 0 ? degreeFreq(d) : null,
    bass: pos === 0 || pos === 4 ? midiFreq(chord.bass) : null,
    pad: pos === 0 ? chord.pad.map((m) => midiFreq(m - 12)) : null,
    accent: pos === 0 || pos === 4,
  };
}

/** Schedule the notes of one step at context time `time`. */
function scheduleStep(ctx, out, i, time) {
  const s = songStep(i);
  if (s.melody) {
    const peak = s.accent ? 0.55 : 0.4;
    tone(ctx, out, { freq: s.melody, start: time, dur: 0.9, type: 'sine', peak, attack: 0.006 });
    tone(ctx, out, { freq: s.melody * 4, start: time, dur: 0.2, type: 'sine', peak: peak * 0.18, attack: 0.004 });
  }
  if (s.bass) tone(ctx, out, { freq: s.bass, start: time, dur: 1.4, type: 'triangle', peak: 0.35, attack: 0.02, cutoff: 500 });
  if (s.pad) {
    for (const f of s.pad) tone(ctx, out, { freq: f, start: time, dur: STEP_SECONDS * STEPS_PER_BAR + 0.4, type: 'sine', peak: 0.1, attack: 0.9 });
  }
}

/**
 * Create the loop player. Nothing plays until `start()`.
 * @param {AudioContext} ctx
 * @param {AudioNode} out where the music goes (already at music volume)
 * @param {{ setTimer?: Function, clearTimer?: Function }} [timers] injectable for tests
 */
export function createMusic(ctx, out, { setTimer = (f, ms) => setTimeout(f, ms), clearTimer = (h) => clearTimeout(h) } = {}) {
  let step = 0;
  let nextTime = 0;
  let timer = null;
  let running = false;
  let bus = null;

  function tick() {
    if (!running) return;
    const now = ctx.currentTime;
    // After a long stall, skip ahead instead of firing a burst of old notes.
    if (nextTime < now - 0.05) nextTime = now + 0.05;
    while (nextTime < now + AHEAD_SECONDS) {
      scheduleStep(ctx, bus, step, nextTime);
      nextTime += STEP_SECONDS;
      step = (step + 1) % LOOP_STEPS;
    }
    timer = setTimer(tick, TICK_MS);
  }

  return {
    /** Start (or resume from where it paused). */
    start() {
      if (running) return;
      bus = ctx.createGain();
      const now = ctx.currentTime;
      bus.gain.setValueAtTime(0.0001, now);
      bus.gain.linearRampToValueAtTime(1, now + 0.3);
      bus.connect(out);
      nextTime = now + 0.05;
      running = true;
      tick();
    },
    /** Stop scheduling and fade out whatever already sounds. The position is kept. */
    stop() {
      if (!running) return;
      running = false;
      clearTimer(timer);
      timer = null;
      const old = bus;
      bus = null;
      const now = ctx.currentTime;
      old.gain.cancelScheduledValues?.(now);
      old.gain.setValueAtTime(old.gain.value ?? 1, now);
      old.gain.linearRampToValueAtTime(0.0001, now + 0.15);
      setTimer(() => old.disconnect?.(), 500);
    },
    isRunning: () => running,
    /** Index of the next step to be scheduled. */
    position: () => step,
  };
}

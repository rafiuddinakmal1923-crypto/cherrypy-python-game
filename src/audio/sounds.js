// Sound effect recipes (Web Audio only; nothing is loaded from a file).
// Every effect is soft and short: a few sine/triangle notes with a quick
// envelope, never a buzzer. Feedback never "blames" the student, so even
// "not yet" is a gentle question mark, not a failure sound.

/** Longest any effect may run, in seconds. */
export const MAX_SOUND_SECONDS = 0.8;

/**
 * Schedule one enveloped note: quick attack, exponential fade to silence.
 * The oscillator stops exactly when the envelope ends (`start + dur`).
 * @param {AudioContext} ctx
 * @param {AudioNode} out destination node
 * @param {object} n
 * @param {number} n.freq Hz
 * @param {number} n.start context time to begin, seconds
 * @param {number} n.dur total length incl. fade, seconds
 * @param {OscillatorType} [n.type]
 * @param {number} [n.peak] peak gain 0..1
 * @param {number} [n.attack] attack time, seconds
 * @param {number} [n.endFreq] glide to this frequency over the note
 * @param {number} [n.cutoff] low-pass cutoff Hz (softens bright timbres)
 */
export function tone(ctx, out, { freq, start, dur, type = 'sine', peak = 0.5, attack = 0.01, endFreq = null, cutoff = null }) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  const end = start + dur;
  const top = Math.min(start + attack, end);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(peak, top);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  let node = osc;
  if (cutoff) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    osc.connect(lp);
    node = lp;
  }
  node.connect(env);
  env.connect(out);
  osc.start(start);
  osc.stop(end);
}

const arp = (ctx, out, t0, freqs, gap, dur, opts) => {
  freqs.forEach((f, i) => tone(ctx, out, { freq: f, start: t0 + i * gap, dur, ...opts }));
};

/**
 * The sound effects. `play(ctx, out, t0)` schedules everything from time `t0`;
 * `duration` is the promised upper bound in seconds.
 * @type {Record<string, { duration: number, play: (ctx: AudioContext, out: AudioNode, t0: number) => void }>}
 */
export const SOUNDS = {
  // Light blip when Run is pressed.
  run: {
    duration: 0.14,
    play: (ctx, out, t0) => tone(ctx, out, { freq: 660, endFreq: 880, start: t0, dur: 0.12, peak: 0.35, cutoff: 3000 }),
  },
  // Cheerful rising arpeggio (C major) when a level passes.
  pass: {
    duration: 0.6,
    play: (ctx, out, t0) => arp(ctx, out, t0, [523.25, 659.25, 783.99, 1046.5], 0.09, 0.3, { type: 'triangle', peak: 0.4, cutoff: 4000 }),
  },
  // Gentle, neutral two-note "hmm" when a run does not pass. A small step, no buzz.
  notYet: {
    duration: 0.5,
    play: (ctx, out, t0) => arp(ctx, out, t0, [392, 349.23], 0.15, 0.3, { type: 'sine', peak: 0.3 }),
  },
  // Sparkle for a newly earned star.
  star: {
    duration: 0.45,
    play: (ctx, out, t0) => {
      arp(ctx, out, t0, [1318.5, 1760, 2093], 0.06, 0.25, { type: 'sine', peak: 0.22 });
      tone(ctx, out, { freq: 2637, start: t0 + 0.18, dur: 0.25, peak: 0.12 });
    },
  },
  // Soft chime when a hint opens.
  hint: {
    duration: 0.7,
    play: (ctx, out, t0) => {
      tone(ctx, out, { freq: 987.77, start: t0, dur: 0.7, peak: 0.3, attack: 0.005 });
      tone(ctx, out, { freq: 1975.5, start: t0, dur: 0.35, peak: 0.1, attack: 0.005 });
    },
  },
  // Small rising flourish when a level or world unlocks.
  unlock: {
    duration: 0.55,
    play: (ctx, out, t0) => arp(ctx, out, t0, [523.25, 783.99, 1046.5, 1318.5], 0.07, 0.25, { type: 'triangle', peak: 0.32, cutoff: 4000 }),
  },
};

/** Names accepted by `play()`. */
export const SOUND_NAMES = Object.keys(SOUNDS);

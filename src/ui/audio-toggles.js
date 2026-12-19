// Sound effects and Music switches for the top bar: two small icon buttons
// with aria-pressed, in a pill like the EN/BM toggle. Both start OFF.
import { t, onLangChange } from '../i18n/i18n.js';
import { getAudioState, setSfx, setMusic, onAudioChange } from '../audio/audio.js';

// Icons drawn in code; the slash shows while the switch is off.
const SPEAKER = '<path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/>';
const NOTE = '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/>';
const SLASH = '<path class="audio-toggle__slash" d="M4 4l16 16"/>';

const KINDS = [
  { kind: 'sfx', icon: SPEAKER, set: setSfx },
  { kind: 'music', icon: NOTE, set: setMusic },
];

/**
 * The accessible name and tooltip of one switch, e.g. "Sound effects: off".
 * @param {'sfx'|'music'} kind
 * @param {boolean} on
 * @param {(key: string) => string} [tr]
 * @returns {string}
 */
export function audioToggleLabel(kind, on, tr = t) {
  return tr(`audio.${kind}.${on ? 'on' : 'off'}`);
}

/**
 * Create the two audio switches.
 * @returns {{ el: HTMLElement, destroy: () => void }}
 */
export function createAudioToggles() {
  const el = document.createElement('div');
  el.className = 'audio-toggle';
  el.setAttribute('role', 'group');

  const buttons = KINDS.map(({ kind, icon, set }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `audio-toggle__btn audio-toggle__btn--${kind}`;
    b.dataset.kind = kind;
    b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icon}${SLASH}</svg>`;
    b.addEventListener('click', () => set(!getAudioState()[kind]));
    el.append(b);
    return b;
  });

  function refresh() {
    el.setAttribute('aria-label', t('audio.group'));
    const state = getAudioState();
    for (const b of buttons) {
      const on = state[b.dataset.kind];
      const label = audioToggleLabel(b.dataset.kind, on);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', label);
      b.title = label;
    }
  }

  refresh();
  const unsubs = [onLangChange(refresh), onAudioChange(refresh)];
  return { el, destroy: () => unsubs.forEach((u) => u()) };
}

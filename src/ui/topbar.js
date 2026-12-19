// Top bar (UI.md §3): 56 px pandan bar with brand, context text, star total,
// sound and music switches, EN/BM toggle, and "Switch student" (map) or a Map link (level screen).
import { t, onLangChange } from '../i18n/i18n.js';
import { createLangToggle } from './lang-toggle.js';
import { createAudioToggles } from './audio-toggles.js';
import { DEFAULT_IDS } from '../store/unlock.js';

/** Stars on offer: three per level (Passed, Short code, Bonus). */
export const TOTAL_STARS = DEFAULT_IDS.length * 3;

/**
 * Total stars earned across all levels of a progress object.
 * @param {object|null} progress
 * @returns {number}
 */
export function starTotal(progress) {
  if (!progress || !progress.levels) return 0;
  let n = 0;
  for (const e of Object.values(progress.levels)) {
    if (e && e.stars) n += Object.values(e.stars).filter(Boolean).length;
  }
  return n;
}

/**
 * Create the top bar.
 * @param {object} ctx app context (store, go)
 * @param {object} [opts]
 * @param {() => string} [opts.context] text after the brand, re-read on every refresh
 * @param {boolean} [opts.showSwitch] show "Switch student" (default true)
 * @param {boolean} [opts.showMap] show a Map link to '#/map' (default false)
 * @param {number} [opts.starsTotal] stars on offer (default: all levels); always shows "<n> / <total> stars"
 * @returns {{ el: HTMLElement, refresh: () => void, destroy: () => void }}
 */
export function createTopbar(ctx, { context = () => '', showSwitch = true, showMap = false, starsTotal = TOTAL_STARS } = {}) {
  const el = document.createElement('header');
  el.className = 'topbar';
  el.innerHTML = `
    <span class="topbar__brand" data-i18n="brand"></span>
    <span class="topbar__context"></span>
    <span class="topbar__spacer"></span>
    <span class="topbar__stars"><span class="topbar__star" aria-hidden="true">★</span><span class="topbar__stars-text"></span></span>
    <span class="topbar__audio"></span>
    <span class="topbar__toggle"></span>
    ${showMap ? '<a class="btn btn-on-pandan topbar__map" href="#/map"></a>' : ''}
    ${showSwitch ? '<button type="button" class="btn btn-on-pandan topbar__switch"></button>' : ''}`;

  const toggle = createLangToggle({ variant: 'pandan' });
  el.querySelector('.topbar__toggle').replaceWith(toggle.el);
  const audioToggles = createAudioToggles();
  el.querySelector('.topbar__audio').replaceWith(audioToggles.el);
  const ctxEl = el.querySelector('.topbar__context');
  const starsEl = el.querySelector('.topbar__stars-text');

  const switchBtn = el.querySelector('.topbar__switch');
  const mapLink = el.querySelector('.topbar__map');
  switchBtn?.addEventListener('click', () => {
    ctx.store.logout();
    ctx.go('#/login');
  });

  function refresh() {
    el.querySelector('.topbar__brand').textContent = t('brand');
    if (switchBtn) switchBtn.textContent = t('topbar.switch');
    if (mapLink) mapLink.textContent = t('topbar.map');
    ctxEl.textContent = context();
    const n = starTotal(ctx.store.progress);
    starsEl.textContent = t('topbar.starsOf', { n, total: starsTotal });
  }

  refresh();
  const unsubs = [onLangChange(refresh), ctx.store.subscribe(refresh), toggle.destroy, audioToggles.destroy];
  return {
    el,
    refresh,
    destroy() {
      unsubs.forEach((u) => u());
    },
  };
}

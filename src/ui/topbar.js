// Top bar (UI.md §3): 56 px pandan bar with brand, context text, star total,
// EN/BM toggle and "Switch student".
import { t, onLangChange } from '../i18n/i18n.js';
import { createLangToggle } from './lang-toggle.js';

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
 * @returns {{ el: HTMLElement, refresh: () => void, destroy: () => void }}
 */
export function createTopbar(ctx, { context = () => '' } = {}) {
  const el = document.createElement('header');
  el.className = 'topbar';
  el.innerHTML = `
    <span class="topbar__brand" data-i18n="brand"></span>
    <span class="topbar__context"></span>
    <span class="topbar__spacer"></span>
    <span class="topbar__stars"><span class="topbar__star" aria-hidden="true">★</span><span class="topbar__stars-text"></span></span>
    <span class="topbar__toggle"></span>
    <button type="button" class="btn btn-on-pandan topbar__switch" data-i18n="topbar.switch"></button>`;

  const toggle = createLangToggle({ variant: 'pandan' });
  el.querySelector('.topbar__toggle').replaceWith(toggle.el);
  const ctxEl = el.querySelector('.topbar__context');
  const starsEl = el.querySelector('.topbar__stars-text');

  el.querySelector('.topbar__switch').addEventListener('click', () => {
    ctx.store.logout();
    ctx.go('#/login');
  });

  function refresh() {
    el.querySelector('.topbar__brand').textContent = t('brand');
    el.querySelector('.topbar__switch').textContent = t('topbar.switch');
    ctxEl.textContent = context();
    starsEl.textContent = t('topbar.stars', { n: starTotal(ctx.store.progress) });
  }

  refresh();
  const unsubs = [onLangChange(refresh), ctx.store.subscribe(refresh), toggle.destroy];
  return {
    el,
    refresh,
    destroy() {
      unsubs.forEach((u) => u());
    },
  };
}

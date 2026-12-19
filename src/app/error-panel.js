// Friendly panel shown when a screen fails to load or render (ARCH-3).
import { applyI18n } from '../i18n/i18n.js';

/**
 * Show "Something went wrong" with a Reload button in `root`.
 * @param {HTMLElement} root element screens render into (cleared first)
 * @param {unknown} [_err] logged by the caller, never shown to the student
 * @param {{ reload?: () => void }} [opts] reload handler (tests pass a stub)
 * @returns {HTMLElement} the panel
 */
export function renderErrorPanel(root, _err, { reload = () => window.location.reload() } = {}) {
  const panel = document.createElement('main');
  panel.className = 'screen error-panel';
  panel.innerHTML = `
    <div class="error-panel__card card">
      <h1 class="error-panel__title" data-autofocus data-i18n="error.title"></h1>
      <p class="error-panel__body" data-i18n="error.body"></p>
      <button type="button" class="btn btn-primary error-panel__reload" data-i18n="error.reload"></button>
    </div>`;
  applyI18n(panel);
  panel.querySelector('.error-panel__reload').addEventListener('click', () => reload());
  if (typeof root.replaceChildren === 'function') root.replaceChildren(panel);
  else root.append(panel);
  return panel;
}

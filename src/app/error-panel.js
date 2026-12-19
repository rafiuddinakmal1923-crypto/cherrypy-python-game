// Friendly panel shown when a screen fails to load or render (ARCH-3).
import { applyI18n } from '../i18n/i18n.js';

/**
 * i18n key of the panel's sentence about the student's work.
 * @param {boolean} saveOk false after a failed write
 * @returns {'error.body'|'error.bodyUnsaved'}
 */
export function errorBodyKey(saveOk) {
  return saveOk === false ? 'error.bodyUnsaved' : 'error.body';
}

/**
 * Show "Something went wrong" with a Reload button in `root`.
 * When saving to this PC is failing (`saveOk` false) it does not claim the
 * progress is saved: it says so and offers Save backup (AP2-9).
 * @param {HTMLElement} root element screens render into (cleared first)
 * @param {unknown} [_err] logged by the caller, never shown to the student
 * @param {{ reload?: () => void, saveOk?: boolean, onBackup?: () => void }} [opts]
 *   reload handler (tests pass a stub); saveOk false = last save failed; onBackup = Save backup handler
 * @returns {HTMLElement} the panel
 */
export function renderErrorPanel(root, _err, { reload = () => window.location.reload(), saveOk = true, onBackup = null } = {}) {
  const unsaved = saveOk === false;
  const panel = document.createElement('main');
  panel.className = 'screen error-panel';
  panel.innerHTML = `
    <div class="error-panel__card card">
      <h1 class="error-panel__title" data-autofocus data-i18n="error.title"></h1>
      <p class="error-panel__body" data-i18n="${errorBodyKey(saveOk)}"></p>
      ${unsaved && onBackup ? '<button type="button" class="btn btn-accent error-panel__backup" data-i18n="map.saveBackup"></button>' : ''}
      <button type="button" class="btn ${unsaved && onBackup ? 'btn-secondary' : 'btn-primary'} error-panel__reload" data-i18n="error.reload"></button>
    </div>`;
  applyI18n(panel);
  panel.querySelector('.error-panel__reload').addEventListener('click', () => reload());
  panel.querySelector('.error-panel__backup')?.addEventListener('click', () => onBackup?.());
  if (typeof root.replaceChildren === 'function') root.replaceChildren(panel);
  else root.append(panel);
  return panel;
}

// World map placeholder (route '#/map') until M7: top bar, welcome card,
// Save backup and a disabled Report card button.
import '../styles/map.css';
import { t, onLangChange, applyI18n } from '../i18n/i18n.js';
import { createTopbar } from '../ui/topbar.js';
import { downloadText } from '../store/download.js';

let cleanups = [];

/**
 * First word of a student's name, for "Welcome back, <first name>!".
 * @param {string} name
 * @returns {string}
 */
export function firstName(name) {
  return String(name ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * @param {HTMLElement} root
 * @param {object} ctx app context
 */
export function render(root, ctx) {
  const { store } = ctx;
  const student = () => store.progress?.student;

  const screen = document.createElement('div');
  screen.className = 'screen map';

  const topbar = createTopbar(ctx, {
    context: () => {
      const s = student();
      return s ? `${s.name} · ${s.school} · ${s.class}` : '';
    },
  });
  cleanups.push(topbar.destroy);

  const main = document.createElement('main');
  main.className = 'map__main';
  main.innerHTML = `
    <section class="card map-welcome">
      <h1 class="map-welcome__title"></h1>
      <p class="map-welcome__text" data-i18n="map.comingSoon"></p>
      <div class="map-welcome__actions">
        <button type="button" class="btn btn-secondary map-save" data-i18n="map.saveBackup"></button>
        <button type="button" class="btn btn-secondary map-report" data-i18n="map.reportCard" disabled></button>
      </div>
    </section>`;
  screen.append(topbar.el, main);
  root.append(screen);

  main.querySelector('.map-save').addEventListener('click', () => {
    store.flush();
    const backup = store.exportBackup();
    if (!backup) return;
    downloadText(backup.fileName, backup.text);
    ctx.toast('backup.saved');
  });

  function refresh() {
    applyI18n(screen);
    // A student with no level activity yet hasn't been here before.
    const isNew = Object.keys(store.progress?.levels ?? {}).length === 0;
    main.querySelector('.map-welcome__title').textContent = t(isNew ? 'map.welcomeNew' : 'map.welcome', { name: firstName(student()?.name) });
  }
  refresh();
  cleanups.push(onLangChange(refresh));
}

/** Remove listeners and subscriptions. */
export function destroy() {
  for (const fn of cleanups) {
    try {
      fn();
    } catch {
      // keep cleaning up
    }
  }
  cleanups = [];
}

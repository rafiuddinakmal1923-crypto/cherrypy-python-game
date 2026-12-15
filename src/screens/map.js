// World map placeholder (route '#/map') until M7: top bar, welcome card,
// a compact list of every level (number, title, stars), Save backup and a
// disabled Report card button.
import '../styles/map.css';
import { t, getLang, onLangChange, applyI18n } from '../i18n/i18n.js';
import { createTopbar } from '../ui/topbar.js';
import { downloadText } from '../store/download.js';
import { escapeHtml } from '../ui/mini-markdown.js';
import { pickText } from './level-logic.js';
import { starsText } from './level-view.js';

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
      <h2 class="map-levels__title" data-i18n="map.levelsTitle"></h2>
      <ol class="map-levels"></ol>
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

  // Level list (placeholder until the real map in M7).
  let levels = [];
  const list = main.querySelector('.map-levels');
  function renderLevels() {
    const lang = getLang();
    list.innerHTML = levels.map((level) => {
      const stars = store.progress?.levels?.[String(level.id)]?.stars;
      const n = ['passed', 'short', 'bonus'].filter((k) => stars?.[k]).length;
      const title = pickText(level.title, lang);
      const label = t('map.levelLink', { n: level.id, title, stars: n });
      return `<li><a class="map-level" href="#/level/${level.id}" aria-label="${escapeHtml(label)}">
        <span class="map-level__n">${level.id}</span>
        <span class="map-level__title">${escapeHtml(title)}</span>
        <span class="map-level__stars" aria-hidden="true">${starsText(stars)}</span></a></li>`;
    }).join('');
  }
  let alive = true;
  cleanups.push(() => {
    alive = false;
  });
  Promise.resolve(ctx.levels).then((loaded) => {
    if (!alive) return;
    levels = loaded?.levels ?? [];
    renderLevels();
  }, () => {});

  function refresh() {
    applyI18n(screen);
    renderLevels();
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

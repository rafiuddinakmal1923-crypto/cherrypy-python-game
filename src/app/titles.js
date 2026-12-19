// Browser tab title per route (A11Y-3). Pure: no DOM.
import { pickText } from '../screens/level-logic.js';

/**
 * Document title for a route.
 * @param {{ path: string, params?: Record<string, string> }|null} route from router.current
 * @param {{ levels?: Array<{ id: number, title?: object }> }|null} loaded loaded levels (may be null)
 * @param {string} lang
 * @param {(key: string, params?: object) => string} t
 * @returns {string} e.g. "Level 8 · Only the ripe one · Robo Pak Abu"
 */
export function documentTitle(route, loaded, lang, t) {
  const app = t('app.title');
  const path = route?.path ?? '#/';
  if (path === '#/map') return t('title.page', { page: t('topbar.map'), app });
  if (path === '#/report') return t('title.page', { page: t('map.reportCard'), app });
  if (path === '#/level/:id') {
    const n = Number(route?.params?.id);
    const level = (loaded?.levels ?? []).find((l) => l.id === n);
    const title = level ? pickText(level.title, lang) : '';
    if (Number.isFinite(n)) {
      return title ? t('title.level', { n, title, app }) : t('title.levelOnly', { n, app });
    }
  }
  return app;
}

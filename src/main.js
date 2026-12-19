// App shell (SDD §4): loads config, starts the Python preload at once,
// creates the progress store, sets the language and starts the hash router.
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import { t, getLang, setLang, onLangChange } from './i18n/i18n.js';
import { createStore, progressIdFromKey } from './store/store.js';
import { triggerBackup } from './app/backup.js';
import { renderErrorPanel } from './app/error-panel.js';
import { createStrayErrorHandler } from './app/stray-errors.js';
import { documentTitle } from './app/titles.js';
import { createRunner } from './runner/runner.js';
import { createPythonStatus } from './app/python-status.js';
import { createRouter } from './router.js';
import * as loginScreen from './screens/login.js';
import * as mapScreen from './screens/map.js';
import { parseLevelId } from './screens/level-view.js';
import { loadLevels } from './levels/loader.js';
import { canEnterLevel } from './presenter/presenter-logic.js';
import { installPresenter } from './presenter/presenter.js';
import { initAudio } from './audio/audio.js';

const DEFAULT_CONFIG = { defaultLang: 'en', runTimeoutMs: 5000 };

/** Reads public/config.json (a local file next to index.html); defaults if it can't be read. */
async function loadConfig() {
  try {
    const res = await fetch('./config.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { ...DEFAULT_CONFIG, ...(data && typeof data === 'object' ? data : {}) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

/** Polite toast region (UI.md §4.7). Text follows the language while shown. */
function createToast() {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  document.body.append(el);
  let timer = null;
  let clearTimer = null;
  let shown = null;
  onLangChange(() => {
    if (shown) el.textContent = t(shown.key, shown.params);
  });
  return function toast(key, params) {
    shown = { key, params };
    clearTimeout(clearTimer);
    el.textContent = t(key, params);
    el.classList.add('toast--show');
    clearTimeout(timer);
    timer = setTimeout(() => {
      el.classList.remove('toast--show');
      shown = null;
      // After the fade, so a screen reader doesn't find stale text later (A11Y-9).
      clearTimer = setTimeout(() => {
        if (!shown) el.textContent = '';
      }, 400);
    }, 4000);
  };
}

/** Save-failed banner (UI.md §4.7) with a Save backup button. */
function createBanner(store, toast) {
  const el = document.createElement('div');
  el.className = 'banner banner--alert';
  el.setAttribute('role', 'alert');
  el.hidden = true;
  el.innerHTML = '<span class="banner__text"></span><button type="button" class="btn btn-secondary banner__btn"></button>';
  document.body.append(el);
  const text = el.querySelector('.banner__text');
  const btn = el.querySelector('.banner__btn');
  const refresh = () => {
    text.textContent = t('banner.saveFailed');
    btn.textContent = t('map.saveBackup');
  };
  refresh();
  btn.addEventListener('click', () => {
    if (triggerBackup(store)) toast('backup.saved');
  });
  // The banner is fixed at the top; #app gets padding of the same height so nothing is covered (QA-4).
  const root = document.documentElement;
  const sync = () => {
    if (el.hidden) {
      root.classList.remove('has-banner');
      root.style.removeProperty('--banner-h');
    } else {
      root.style.setProperty('--banner-h', `${el.offsetHeight}px`);
      root.classList.add('has-banner');
    }
  };
  onLangChange(() => {
    refresh();
    sync();
  });
  window.addEventListener('resize', sync);
  const banner = {
    get visible() {
      return !el.hidden;
    },
    show() {
      el.hidden = false;
      sync();
    },
    hide() {
      el.hidden = true;
      sync();
    },
  };
  store.onSaveState(({ ok }) => (ok ? banner.hide() : banner.show()));
  return banner;
}

async function boot() {
  const config = await loadConfig();
  const timeoutMs = Number(config.runTimeoutMs) > 0 ? Number(config.runTimeoutMs) : DEFAULT_CONFIG.runTimeoutMs;
  const python = createPythonStatus((handlers) => createRunner({ ...handlers, timeoutMs }));
  // Level files are bundled; load them once at boot and share the promise.
  // loadLevels never rejects: a broken level is reported in `errors` and skipped.
  const levels = loadLevels().then((loaded) => {
    if (loaded.errors.length) console.warn('Some levels could not be loaded', loaded.errors);
    return loaded;
  });

  const store = createStore();
  setLang(store.lastSummary()?.lang ?? config.defaultLang);

  // Keep the student's remembered language in step with the toggle.
  onLangChange((lang) => {
    if (store.progress && store.progress.lang !== lang) store.setLang(lang);
  });

  // Save what's pending if the tab is closed or hidden (lab PCs log out).
  window.addEventListener('pagehide', () => store.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') store.flush();
  });

  const toast = createToast();
  const banner = createBanner(store, toast);

  // A stray error is logged and the student is told (at most every 30 s); the page keeps working (ARCH-3).
  // If saving is failing, the toast says so instead of claiming progress is saved (AP2-9).
  const onStray = createStrayErrorHandler({ toast, saveOk: () => store.saveOk() });
  window.addEventListener('error', (e) => {
    // Browsers report this harmless layout notice as an error event.
    if (/ResizeObserver loop/.test(String(e.message ?? ''))) return;
    onStray(e.error ?? e.message);
  });
  window.addEventListener('unhandledrejection', (e) => onStray(e.reason));

  // Another tab saved this student's progress: merge it in (ARCH-8). Screens
  // that subscribe to the store (the map) refresh on their own.
  window.addEventListener('storage', (e) => {
    const id = store.progress?.student.id;
    if (id && progressIdFromKey(e.key) === id && typeof store.reloadFromStorage === 'function') {
      store.reloadFromStorage();
    }
  });

  // Fetch the level chunk (editor, game renderer) once Python is ready, while the
  // student is still typing their details, so the first level opens at once (PERF-4).
  let prefetched = false;
  python.subscribe((s) => {
    if (s.phase !== 'ready' || prefetched) return;
    prefetched = true;
    const go = () => import('./screens/level.js').catch(() => {});
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 3000 });
    else setTimeout(go, 500);
  });

  const needsStudent = (c) => (c.store.progress ? null : '#/login');
  const routes = [
    { path: '#/', screen: loginScreen },
    { path: '#/login', screen: loginScreen },
    { path: '#/map', screen: mapScreen, guard: needsStudent },
    {
      path: '#/level/:id',
      // Loaded on first use: the editor and game renderer are its own chunk (keeps
      // the start-up bundle under Vite's 500 kB warning). Bundled locally, no network.
      load: () => import('./screens/level.js'),
      guard: (c, params) => {
        const login = needsStudent(c);
        if (login) return login;
        const id = parseLevelId(params?.id);
        if (!id) return '#/map';
        // A locked level (FR-06) goes back to the map; the PIN dialog there can unlock it.
        // Presenter mode (this tab only, FR-37) may open any level without unlocking it.
        if (!canEnterLevel(c.store.progress, id, c.presenter?.active === true)) {
          // Same friendly lead as the map's locked-level dialog (A2-9).
          c.toast('map.lockedLead', { n: id, prev: Math.max(1, id - 1) });
          return '#/map';
        }
        return null;
      },
    },
    {
      path: '#/report',
      // Its own chunk too (report builder, robo.py text for the .py export).
      load: () => import('./screens/report.js'),
      guard: needsStudent,
    },
  ];
  if (import.meta.env.DEV) {
    routes.push({ path: '#/dev', load: () => import('./screens/dev.js') });
  }

  const ctx = {
    store,
    python,
    config,
    levels,
    i18n: { t, getLang, setLang, onLangChange },
    toast,
    banner,
    go: (hash) => router.go(hash),
  };
  const router = createRouter(document.querySelector('#app'), routes, ctx, {
    renderError: (root, err) => renderErrorPanel(root, err, {
      saveOk: store.saveOk(),
      onBackup: () => {
        if (triggerBackup(store)) toast('backup.saved');
      },
    }),
  });
  ctx.router = router;

  // Tab title follows the screen and the language (A11Y-3).
  const updateTitle = async () => {
    const route = router.current;
    let loaded = null;
    try {
      loaded = await levels;
    } catch {
      // titles fall back to the app name
    }
    document.title = documentTitle(route, loaded, getLang(), t);
  };
  router.onChange(updateTitle);
  onLangChange(updateTitle);
  ctx.presenter = installPresenter(ctx);
  initAudio();
  await router.start();
}

boot().catch((err) => {
  console.error('Start-up failed', err);
  const root = document.querySelector('#app');
  if (root) renderErrorPanel(root, err);
});

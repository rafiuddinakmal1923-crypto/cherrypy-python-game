// Welcome and login screen (UI.md §4.1, Figma frame "1 · Welcome and login").
// Routes '#/' and '#/login'. Left: hero with the Python loading bar.
// Right: "Continue as" card, the login form and "Load a backup file".
import '../styles/login.css';
import { t, getLang, setLang, onLangChange, applyI18n } from '../i18n/i18n.js';
import { createLangToggle } from '../ui/lang-toggle.js';
import { heroIllustration, iconChevronRight, iconDownload } from '../ui/art.js';

let cleanups = [];

/** Set an element's i18n key (and params) and fill it now. */
function setKey(el, key, params) {
  el.setAttribute('data-i18n', key);
  if (params) el.setAttribute('data-i18n-params', JSON.stringify(params));
  else el.removeAttribute('data-i18n-params');
  el.textContent = t(key, params);
}

/**
 * First letter of a name for the avatar, upper-cased.
 * @param {string} name
 * @returns {string}
 */
export function initialOf(name) {
  const ch = [...String(name ?? '').trim()][0] ?? '?';
  return ch.toLocaleUpperCase();
}

/**
 * i18n key and params for the "Continue as" meta line.
 * @param {{ school: string, class: string, levelReached: number, stars: number }} summary
 * @returns {{ key: string, params: object }}
 */
export function continueMeta(summary) {
  const base = { school: summary.school, class: summary.class };
  if (!summary.stars) return { key: 'login.continueMetaNew', params: base };
  return { key: 'login.continueMeta', params: { ...base, level: summary.levelReached, stars: summary.stars } };
}

/**
 * @param {HTMLElement} root
 * @param {object} ctx app context
 */
export function render(root, ctx) {
  const { store, python } = ctx;
  const summary = store.lastSummary();

  const screen = document.createElement('main');
  screen.className = 'screen login';
  screen.innerHTML = `
    <section class="login-hero">
      <div class="login-hero__inner">
        <div class="login-hero__top">
          <span class="login-hero__brand" data-i18n="brand"></span>
          <span class="login-hero__toggle"></span>
        </div>
        <div class="login-hero__titles">
          <h1 class="login-hero__title" data-i18n="app.title"></h1>
          <p class="login-hero__tagline" data-i18n="login.tagline"></p>
        </div>
        <div class="login-hero__art">${heroIllustration()}</div>
        <div class="py-status" data-phase="loading">
          <div class="py-status__row">
            <span class="py-status__label" data-i18n="loading.python"></span>
            <span class="py-status__pct">0%</span>
          </div>
          <div class="py-status__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="py-status__fill"></div>
          </div>
          <p class="py-status__caption" data-i18n="loading.typeWhile"></p>
          <div class="py-status__failed" hidden>
            <p class="py-status__failed-text" role="alert" data-i18n="loading.failed"></p>
            <button type="button" class="btn btn-accent py-status__retry" data-i18n="loading.retry"></button>
          </div>
        </div>
      </div>
    </section>
    <section class="login-panel">
      <div class="login-panel__col">
        ${summary ? `
        <button type="button" class="continue-card">
          <span class="continue-card__avatar" aria-hidden="true"></span>
          <span class="continue-card__text">
            <span class="continue-card__name"></span>
            <span class="continue-card__meta"></span>
          </span>
          <span class="continue-card__chevron">${iconChevronRight()}</span>
        </button>
        <div class="login-divider"><span data-i18n="login.or"></span></div>` : ''}
        <form class="login-form card" novalidate>
          <h2 class="login-form__title" data-i18n="login.title"></h2>
          ${['name', 'school', 'class'].map((f) => `
          <div class="field">
            <label class="field__label" for="login-${f}" data-i18n="login.${f}"></label>
            <input class="field__input" id="login-${f}" name="${f}" type="text" maxlength="40"
              autocomplete="off" spellcheck="false" data-i18n-placeholder="login.${f}Placeholder" />
          </div>`).join('')}
          <button type="submit" class="btn btn-primary login-form__start" data-i18n="login.start" disabled></button>
        </form>
        <div class="login-backup">
          <button type="button" class="link-button login-backup__btn">${iconDownload()}<span data-i18n="login.loadBackup"></span></button>
          <input class="login-backup__file" type="file" accept=".json,application/json" hidden tabindex="-1" />
          <p class="login-backup__error" role="alert"></p>
        </div>
      </div>
    </section>`;
  root.append(screen);

  // Language toggle on the hero.
  const toggle = createLangToggle({ variant: 'pandan' });
  screen.querySelector('.login-hero__toggle').replaceWith(toggle.el);
  cleanups.push(toggle.destroy);

  // Continue card.
  const card = screen.querySelector('.continue-card');
  if (card && summary) {
    card.querySelector('.continue-card__avatar').textContent = initialOf(summary.name);
    setKey(card.querySelector('.continue-card__name'), 'login.continue', { name: summary.name });
    const meta = continueMeta(summary);
    setKey(card.querySelector('.continue-card__meta'), meta.key, meta.params);
    card.addEventListener('click', () => {
      const p = store.continueLast();
      if (!p) {
        card.nextElementSibling?.remove();
        card.remove();
        return;
      }
      // The language showing now is the one the student chose on this screen.
      store.setLang(getLang());
      ctx.go('#/map');
    });
  }

  // Form.
  const form = screen.querySelector('.login-form');
  const inputs = [...form.querySelectorAll('.field__input')];
  const start = form.querySelector('.login-form__start');
  const filled = () => inputs.every((i) => i.value.trim() !== '');
  const syncStart = () => {
    start.disabled = !filled();
  };
  form.addEventListener('input', syncStart);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!filled()) return;
    const fields = Object.fromEntries(inputs.map((i) => [i.name, i.value]));
    const p = store.login(fields, getLang());
    if (p) ctx.go('#/map');
  });

  // Load backup.
  const fileInput = screen.querySelector('.login-backup__file');
  const errorEl = screen.querySelector('.login-backup__error');
  const clearError = () => {
    errorEl.removeAttribute('data-i18n');
    errorEl.textContent = '';
  };
  screen.querySelector('.login-backup__btn').addEventListener('click', () => {
    clearError();
    fileInput.click();
  });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = ''; // so the same file can be chosen again
    if (!file) return;
    let text;
    try {
      text = await file.text();
    } catch {
      setKey(errorEl, 'backup.invalid');
      return;
    }
    const res = await store.importBackup(text, {
      confirmReplace: ({ name }) => window.confirm(t('backup.confirmReplace', { name })),
    });
    if (res.ok) {
      store.setLang(getLang());
      ctx.toast('backup.loaded');
      ctx.go('#/map');
    } else if (res.error === 'invalid') {
      setKey(errorEl, 'backup.invalid');
    }
  });

  // Python loading bar.
  const status = screen.querySelector('.py-status');
  const label = status.querySelector('.py-status__label');
  const pctEl = status.querySelector('.py-status__pct');
  const track = status.querySelector('.py-status__track');
  const fill = status.querySelector('.py-status__fill');
  const caption = status.querySelector('.py-status__caption');
  const failed = status.querySelector('.py-status__failed');
  status.querySelector('.py-status__retry').addEventListener('click', () => python.retry());

  function showPython(s) {
    status.dataset.phase = s.phase;
    const isFailed = s.phase === 'failed';
    failed.hidden = !isFailed;
    for (const el of [status.querySelector('.py-status__row'), track]) el.hidden = isFailed;
    caption.hidden = s.phase !== 'loading';
    const pct = s.phase === 'ready' ? 100 : s.pct;
    pctEl.textContent = `${pct}%`;
    fill.style.width = `${pct}%`;
    track.setAttribute('aria-valuenow', String(pct));
    setKey(label, s.phase === 'ready' ? 'loading.ready' : 'loading.python');
    track.setAttribute('aria-label', t(s.phase === 'ready' ? 'loading.ready' : 'loading.python'));
  }

  // Fill every static string, then the dynamic ones.
  applyI18n(screen);
  showPython(python.state);
  syncStart();
  cleanups.push(python.subscribe(showPython));

  // Language switch: refill every string in place; typed values and focus stay.
  cleanups.push(onLangChange(() => {
    applyI18n(screen);
    showPython(python.state);
  }));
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

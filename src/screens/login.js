// Welcome and login screen (UI.md §4.1, Figma frame "1 · Welcome and login").
// Routes '#/' and '#/login'. Left: hero with the Python loading bar.
// Right: "Continue as" card, the login form and "Load a backup file".
import '../styles/login.css';
import { t, getLang, setLang, onLangChange, applyI18n } from '../i18n/i18n.js';
import { createLangToggle } from '../ui/lang-toggle.js';
import { heroIllustration, iconChevronRight, iconDownload } from '../ui/art.js';
import { openDialog } from '../ui/dialog.js';
import { cleanField } from '../store/store.js';
import { listSavedStudents, findExact, findNearMatch, visibleSavedCount, MAX_SAVED_STUDENTS } from '../app/students.js';

let cleanups = [];

/** localStorage, or null where it is blocked. */
function safeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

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
  const allSaved = listSavedStudents(safeStorage(), Infinity);
  const saved = allSaved.slice(0, MAX_SAVED_STUDENTS);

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
        ${saved.length ? `
        <div class="continue-list${saved.length > 1 ? ' continue-list--many' : ''}" role="group" data-i18n-aria="login.savedTitle">
          ${saved.map(() => `
          <button type="button" class="continue-card">
            <span class="continue-card__avatar" aria-hidden="true"></span>
            <span class="continue-card__text">
              <span class="continue-card__name"></span>
              <span class="continue-card__meta"></span>
            </span>
            <span class="continue-card__chevron">${iconChevronRight()}</span>
          </button>`).join('')}
        </div>
        ${saved.length > visibleSavedCount(saved.length, false).visible ? '<button type="button" class="link-button continue-more" aria-expanded="false"></button>' : ''}
        <div class="login-divider"><span data-i18n="login.or"></span></div>` : ''}
        <form class="login-form card" novalidate>
          <h2 class="login-form__title" data-i18n="login.title"></h2>
          ${['name', 'school', 'class'].map((f) => `
          <div class="field">
            <label class="field__label" for="login-${f}" data-i18n="login.${f}"></label>
            <input class="field__input" id="login-${f}" name="${f}" type="text" maxlength="40"
              autocomplete="off" spellcheck="false" data-i18n-placeholder="login.${f}Placeholder" />
            <p class="field__error" id="login-${f}-error" hidden></p>
          </div>`).join('')}
          <button type="submit" class="btn btn-primary login-form__start" data-i18n="login.start"></button>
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

  // "Continue as" cards: every student saved on this PC, most recent first.
  const enter = (fields) => {
    // The language showing now is the one the student chose on this screen.
    const p = store.login(fields, getLang());
    if (p) ctx.go('#/map');
  };
  screen.querySelectorAll('.continue-card').forEach((card, i) => {
    const sv = saved[i];
    card.querySelector('.continue-card__avatar').textContent = initialOf(sv.name);
    setKey(card.querySelector('.continue-card__name'), 'login.continue', { name: sv.name });
    const meta = continueMeta(sv);
    setKey(card.querySelector('.continue-card__meta'), meta.key, meta.params);
    card.addEventListener('click', () => enter({ name: sv.name, school: sv.school, class: sv.class }));
  });

  // At most 3 cards until "Show all (n)", so the form stays above the fold (QA2-4).
  const cards = [...screen.querySelectorAll('.continue-card')];
  const moreBtn = screen.querySelector('.continue-more');
  const showCards = (expanded) => {
    const { visible } = visibleSavedCount(cards.length, expanded);
    cards.forEach((c, i) => {
      c.hidden = i >= visible;
    });
    if (moreBtn) {
      moreBtn.hidden = expanded;
      moreBtn.setAttribute('aria-expanded', String(expanded));
    }
  };
  const fillMore = () => {
    if (moreBtn) moreBtn.textContent = t('login.showAll', { n: cards.length });
  };
  showCards(false);
  fillMore();
  cleanups.push(onLangChange(fillMore));
  moreBtn?.addEventListener('click', () => {
    showCards(true);
    cards[visibleSavedCount(cards.length, false).visible]?.focus();
  });

  // Form. The button stays enabled; a missing field gets its own message (A11Y-6).
  const form = screen.querySelector('.login-form');
  const inputs = [...form.querySelectorAll('.field__input')];
  const setFieldError = (input, hasError) => {
    const msg = form.querySelector(`#${input.id}-error`);
    if (hasError) {
      msg.setAttribute('data-i18n', `login.err.${input.name}`);
      msg.textContent = t(`login.err.${input.name}`);
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', msg.id);
    } else {
      msg.removeAttribute('data-i18n');
      msg.textContent = '';
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
    msg.hidden = !hasError;
  };
  form.addEventListener('input', (e) => {
    if (e.target.matches?.('.field__input') && e.target.value.trim() !== '') setFieldError(e.target, false);
  });

  /** "Is this you?" for a near match; resolves with the fields to log in with. */
  function askNearMatch(near, typed) {
    return new Promise((resolve) => {
      const dialog = document.createElement('div');
      dialog.className = 'small-dialog near-dialog';
      dialog.innerHTML = `
        <div class="small-dialog__inner">
          <h2 class="small-dialog__title" id="near-title"></h2>
          <p class="small-dialog__body near-dialog__body"></p>
          <p class="small-dialog__body near-dialog__line near-dialog__typed"></p>
          <p class="small-dialog__body near-dialog__line near-dialog__saved"></p>
          <div class="small-dialog__actions">
            <button type="button" class="btn btn-secondary near-dialog__no"></button>
            <button type="button" class="btn btn-secondary near-dialog__yes"></button>
          </div>
        </div>`;
      const passedText = (n) =>
        n === 0 ? t('login.near.passed0') : n === 1 ? t('login.near.passed1') : t('login.near.passedN', { n });
      const fill = () => {
        dialog.querySelector('.small-dialog__title').textContent = t('login.near.title');
        dialog.querySelector('.near-dialog__body').textContent = t('login.near.body');
        dialog.querySelector('.near-dialog__typed').textContent = t('login.near.typed', { name: typed.name, school: typed.school, class: typed.class });
        dialog.querySelector('.near-dialog__saved').textContent = t('login.near.saved', {
          name: near.name, school: near.school, class: near.class, progress: passedText(near.passed ?? 0),
        });
        dialog.querySelector('.near-dialog__no').textContent = t('login.near.no');
        dialog.querySelector('.near-dialog__yes').textContent = t('login.near.yes', { name: near.name });
      };
      fill();
      const off = onLangChange(fill);
      let answer = typed;
      const handle = openDialog(screen, {
        dialog,
        labelledBy: 'near-title',
        // "No, I'm new" first: an Enter press never logs into someone else's record (QA2-3).
        initialFocus: dialog.querySelector('.near-dialog__no'),
        returnFocus: () => inputs[0],
        onClose: (reason) => {
          off();
          // Esc = go back and fix the typing: no profile is made.
          resolve(reason === 'escape' ? null : answer);
        },
      });
      dialog.querySelector('.near-dialog__yes').addEventListener('click', () => {
        answer = { name: near.name, school: near.school, class: near.class };
        handle.close('action', null);
      });
      dialog.querySelector('.near-dialog__no').addEventListener('click', () => {
        answer = typed;
        handle.close('action', null);
      });
    });
  }

  let submitting = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting) return;
    const missing = inputs.filter((i) => i.value.trim() === '');
    inputs.forEach((i) => setFieldError(i, missing.includes(i)));
    if (missing.length) {
      missing[0].focus();
      return;
    }
    const typed = Object.fromEntries(inputs.map((i) => [i.name, cleanField(i.value)]));
    submitting = true;
    try {
      let fields = typed;
      if (!findExact(typed, allSaved)) {
        const near = findNearMatch(typed, allSaved);
        if (near) fields = await askNearMatch(near, typed);
      }
      if (fields) enter(fields);
    } finally {
      submitting = false;
    }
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
      confirmReplace: (info) => window.confirm(
        info.localPassed != null && info.backupPassed != null
          ? t('backup.confirmReplaceCounts', { name: info.name, local: info.localPassed, backup: info.backupPassed })
          : t('backup.confirmReplace', { name: info.name }),
      ),
    });
    if (res.ok) {
      store.setLang(getLang());
      ctx.toast('backup.loaded');
      ctx.go('#/map');
    } else if (res.error === 'invalid') {
      setKey(errorEl, 'backup.invalid');
    } else if (res.error === 'cancelled') {
      ctx.toast('backup.cancelled');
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
  cleanups.push(python.subscribe(showPython));

  // Language switch: refill every string in place; typed values and focus stay.
  cleanups.push(onLangChange(() => {
    applyI18n(screen);
    for (const i of inputs) {
      if (i.getAttribute('aria-invalid') === 'true') setFieldError(i, true);
    }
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

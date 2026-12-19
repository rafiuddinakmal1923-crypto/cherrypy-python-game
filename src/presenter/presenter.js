// Presenter mode (UI.md §4.6; SRS FR-37, FR-38): Ctrl+Shift+P + facilitator PIN
// turns on a slim panel and scales the app up for a projector.
//
// State lives only in this module (this tab's memory): it is never written to
// the student's progress, localStorage or sessionStorage, and a reload leaves
// presenter mode. Other PCs and other tabs are not affected.
import '../styles/presenter.css';
import { t, getLang, onLangChange } from '../i18n/i18n.js';
import { openDialog } from '../ui/dialog.js';
import { escapeHtml } from '../ui/mini-markdown.js';
import { DEFAULT_IDS, checkPin, facilitatorUnlock, nextLevelToPlay, canOpenLevel } from '../store/unlock.js';
import {
  LEVEL_COUNT, isPresenterShortcut, clampLevel, routeLevelId, presenterLayout, solutionText, levelOptionLabel,
} from './presenter-logic.js';

const LEVEL_NUMBERS = Object.freeze([...Array(LEVEL_COUNT)].map((_, i) => i + 1));

/**
 * Presenter PIN dialog. The PIN is only read from the field, compared and cleared.
 * @param {object} ctx app context (config)
 * @param {() => void} onSuccess called after the dialog closes on a correct PIN
 * @returns {{ close: Function }}
 */
function openPinDialog(ctx, onSuccess) {
  const opener = document.activeElement;
  const dialog = document.createElement('div');
  dialog.className = 'small-dialog pin-dialog';
  dialog.innerHTML = `
    <form class="small-dialog__form" novalidate>
      <h2 class="small-dialog__title" id="presenter-pin-title"></h2>
      <p class="small-dialog__body pin-dialog__body"></p>
      <div class="field">
        <label class="field__label" for="presenter-pin-input"></label>
        <input class="field__input pin-dialog__input" id="presenter-pin-input" type="password" inputmode="numeric"
          autocomplete="off" maxlength="4" pattern="[0-9]*" spellcheck="false" aria-describedby="presenter-pin-msg" />
      </div>
      <p class="pin-dialog__msg" id="presenter-pin-msg" role="status" aria-live="polite"></p>
      <div class="small-dialog__actions">
        <button type="button" class="btn btn-secondary pin-dialog__cancel"></button>
        <button type="submit" class="btn btn-primary pin-dialog__unlock"></button>
      </div>
    </form>`;
  const form = dialog.querySelector('form');
  const input = dialog.querySelector('.pin-dialog__input');
  const msg = dialog.querySelector('.pin-dialog__msg');
  let msgKey = null;

  function fill() {
    dialog.querySelector('.small-dialog__title').textContent = t('presenter.title');
    dialog.querySelector('.pin-dialog__body').textContent = t('presenter.pinBody');
    dialog.querySelector('.field__label').textContent = t('pin.label');
    dialog.querySelector('.pin-dialog__cancel').textContent = t('common.cancel');
    dialog.querySelector('.pin-dialog__unlock').textContent = t('common.ok');
    msg.textContent = msgKey ? t(msgKey) : '';
  }
  fill();
  const offLang = onLangChange(fill);

  const handle = openDialog(document.body, {
    dialog,
    labelledBy: 'presenter-pin-title',
    initialFocus: input,
    returnFocus: () => (opener?.isConnected ? opener : null),
    onClose: () => {
      offLang();
      input.value = '';
    },
  });

  // Digits only, so a slip of the keyboard doesn't count as a wrong PIN.
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '').slice(0, 4);
    if (digits !== input.value) input.value = digits;
  });
  dialog.querySelector('.pin-dialog__cancel').addEventListener('click', () => handle.close('action'));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = input.value;
    input.value = '';
    if (!/^\d{4}$/.test(value)) {
      msgKey = 'pin.short';
      fill();
      input.focus();
      return;
    }
    if (!checkPin(value, ctx.config)) {
      msgKey = 'pin.wrong';
      fill();
      input.focus();
      return;
    }
    handle.close('action', null);
    onSuccess();
  });
  return handle;
}

/**
 * Install the Ctrl+Shift+P / Ctrl+Alt+P shortcut. Call once at boot, after ctx.router exists.
 * @param {object} ctx app context: store, config, levels (promise), toast, go, router
 * @returns {{ readonly active: boolean, open: () => void, exit: () => void }}
 *   `active` is read by the level route guard.
 */
export function installPresenter(ctx) {
  const root = document.documentElement;
  let active = false;
  let panel = null; // { el, ... } while on
  let levelsLoaded = null; // resolved ctx.levels
  let selected = 1;
  let shown = null; // null | 'solution' | 'bonus'
  let opener = null;
  let offRoute = null;
  let offLang = null;
  let offStore = null;

  Promise.resolve(ctx.levels).then((l) => {
    levelsLoaded = l;
    if (panel) refresh();
  }, () => {});

  const levelData = (id) => levelsLoaded?.levels?.find((l) => l.id === id);
  const hasStudent = () => !!ctx.store.progress;
  const dialogOpen = () => !!document.querySelector('.modal-scrim');

  function applyLayout() {
    const lay = presenterLayout(window.innerWidth, window.innerHeight);
    root.style.setProperty('--presenter-scale', String(lay.scale));
    root.style.setProperty('--presenter-panel-w', `${lay.panelPx}px`);
  }

  function currentRouteLevel() {
    return routeLevelId(ctx.router?.current?.hash ?? window.location.hash);
  }

  function buildPanel() {
    const el = document.createElement('aside');
    el.className = 'presenter-panel';
    el.innerHTML = `
      <div class="presenter-panel__inner">
        <h2 class="presenter-panel__title" tabindex="-1"></h2>
        <div class="presenter-field">
          <label class="presenter-field__label" for="presenter-level"></label>
          <select class="presenter-select" id="presenter-level"></select>
        </div>
        <div class="presenter-buttons">
          <button type="button" class="btn btn-accent presenter-btn" data-act="solution" aria-controls="presenter-solution"></button>
          <button type="button" class="btn btn-on-pandan presenter-btn" data-act="bonus" aria-controls="presenter-solution"></button>
        </div>
        <section class="presenter-solution" id="presenter-solution" role="region" hidden>
          <pre class="presenter-solution__code" tabindex="0"><code></code></pre>
        </section>
        <div class="presenter-field presenter-unlock">
          <label class="presenter-field__label" for="presenter-unlock-to"></label>
          <div class="presenter-unlock__row">
            <select class="presenter-select" id="presenter-unlock-to"></select>
            <button type="button" class="btn btn-secondary presenter-btn presenter-unlock__go" data-act="unlock"></button>
          </div>
          <p class="presenter-note" id="presenter-note"></p>
        </div>
        <button type="button" class="btn btn-on-pandan presenter-btn presenter-exit" data-act="exit"></button>
      </div>`;
    el.querySelector('.presenter-unlock__go').setAttribute('aria-describedby', 'presenter-note');
    return el;
  }

  /** Fill every text and control from the current state. */
  function refresh() {
    if (!panel) return;
    const lang = getLang();
    const q = (s) => panel.querySelector(s);
    panel.setAttribute('aria-label', t('presenter.panelLabel'));
    q('.presenter-panel__title').textContent = t('presenter.title');
    q('[for="presenter-level"]').textContent = t('presenter.level');
    q('[for="presenter-unlock-to"]').textContent = t('presenter.unlockUpTo');

    const levelSel = q('#presenter-level');
    const optionsFor = () =>
      LEVEL_NUMBERS.map((id) => `<option value="${id}">${escapeHtml(levelOptionLabel(id, levelData(id), lang, t))}</option>`).join('');
    levelSel.innerHTML = optionsFor();
    levelSel.value = String(selected);

    const level = levelData(selected);
    const hasBonus = typeof level?.bonusSolution === 'string' && level.bonusSolution !== '';
    if (shown === 'bonus' && !hasBonus) shown = null;
    const sBtn = q('[data-act="solution"]');
    const bBtn = q('[data-act="bonus"]');
    sBtn.textContent = t(shown === 'solution' ? 'presenter.hideSolution' : 'presenter.showSolution');
    sBtn.setAttribute('aria-expanded', String(shown === 'solution'));
    sBtn.disabled = !level;
    bBtn.textContent = hasBonus || !level ? t(shown === 'bonus' ? 'presenter.hideBonus' : 'presenter.showBonus') : t('presenter.noBonus');
    bBtn.setAttribute('aria-expanded', String(shown === 'bonus'));
    bBtn.disabled = !hasBonus;

    const box = q('#presenter-solution');
    box.hidden = shown === null || !level;
    if (!box.hidden) {
      box.setAttribute('aria-label', t(shown === 'bonus' ? 'presenter.bonusLabel' : 'presenter.solutionLabel', { n: selected }));
      q('code').textContent = solutionText(level, shown); // textContent: code is never parsed as HTML
    }

    const unlockSel = q('#presenter-unlock-to');
    const keep = unlockSel.value;
    unlockSel.innerHTML = LEVEL_NUMBERS.map((id) => `<option value="${id}">${id}</option>`).join('');
    unlockSel.value = keep || String(selected);
    const student = hasStudent();
    unlockSel.disabled = !student;
    q('[data-act="unlock"]').disabled = !student;
    q('[data-act="unlock"]').textContent = t('presenter.unlock');
    q('#presenter-note').textContent = student ? '' : t('presenter.needStudent');
    q('[data-act="exit"]').textContent = t('presenter.exit');
  }

  function setSelected(id, { fromRoute = false } = {}) {
    const next = clampLevel(id, selected);
    if (next !== selected) shown = null;
    selected = next;
    if (fromRoute && panel) {
      const unlockSel = panel.querySelector('#presenter-unlock-to');
      if (unlockSel) unlockSel.value = String(Math.max(next, Number(unlockSel.value) || 1));
    }
    refresh();
  }

  function onPanelClick(e) {
    const btn = e.target.closest('button[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'solution') {
      shown = shown === 'solution' ? null : 'solution';
      refresh();
    } else if (act === 'bonus') {
      shown = shown === 'bonus' ? null : 'bonus';
      refresh();
    } else if (act === 'unlock') {
      const upTo = clampLevel(panel.querySelector('#presenter-unlock-to').value, 1);
      const p = ctx.store.progress;
      if (!p) return;
      const res = facilitatorUnlock(p, upTo, DEFAULT_IDS, { nowIso: new Date().toISOString() });
      if (res.unlocked.length > 0) {
        ctx.store.update((q) => {
          q.levels = res.progress.levels;
        });
        ctx.store.saveNow();
      }
      toastBelowBar('presenter.unlocked', { n: upTo });
    } else if (act === 'exit') {
      exit();
    }
  }

  async function onLevelChange(e) {
    const id = clampLevel(e.target.value, selected);
    setSelected(id);
    if (!hasStudent()) return; // login screen: only the solution follows the selector
    await ctx.go(`#/level/${id}`);
    panel?.querySelector('#presenter-level')?.focus({ preventScroll: true }); // keep the keyboard in the panel
  }

  // The toast normally sits in the top bar's centre, where it would cover the student's
  // school and class; for presenter messages it drops just below the bar instead (D3-6).
  let toastTimer = null;
  function toastBelowBar(key, params) {
    root.classList.add('toast-below-bar');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => root.classList.remove('toast-below-bar'), 4600);
    ctx.toast(key, params);
  }

  function open() {
    if (active) return;
    active = true;
    opener = document.activeElement;
    panel = buildPanel();
    document.body.append(panel);
    root.classList.add('presenter');
    applyLayout();
    window.addEventListener('resize', applyLayout);

    const fromRoute = currentRouteLevel();
    const student = ctx.store.progress;
    selected = fromRoute ?? (student ? nextLevelToPlay(student, DEFAULT_IDS) : 1);
    shown = null;
    refresh();

    panel.addEventListener('click', onPanelClick);
    panel.querySelector('#presenter-level').addEventListener('change', onLevelChange);
    offRoute = ctx.router?.onChange?.((r) => {
      const id = routeLevelId(r.hash);
      if (id) setSelected(id, { fromRoute: true });
      else refresh(); // e.g. a student logged in or out
    });
    offLang = onLangChange(refresh);
    offStore = ctx.store.subscribe?.(() => refresh());
    toastBelowBar('presenter.on');
    panel.querySelector('.presenter-panel__title').focus({ preventScroll: true });
  }

  function exit() {
    if (!active) return;
    active = false;
    offRoute?.();
    offLang?.();
    offStore?.();
    offRoute = offLang = offStore = null;
    window.removeEventListener('resize', applyLayout);
    panel?.remove();
    panel = null;
    root.classList.remove('presenter');
    root.style.removeProperty('--presenter-scale');
    root.style.removeProperty('--presenter-panel-w');
    shown = null;
    toastBelowBar('presenter.off');

    // Locks apply again: a level the student hasn't unlocked goes back to the map.
    const id = currentRouteLevel();
    const progress = ctx.store.progress;
    const back = id && progress && !canOpenLevel(progress, id, DEFAULT_IDS) ? ctx.go('#/map') : null;
    Promise.resolve(back).then(() => {
      const usable = opener?.isConnected && opener !== document.body && opener !== root && document.querySelector('#app')?.contains(opener);
      const target = usable ? opener : document.querySelector('#app h1') ?? document.querySelector('#app');
      if (target && typeof target.focus === 'function') {
        if (target.getAttribute('tabindex') === null && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) {
          target.setAttribute('tabindex', '-1');
        }
        target.focus({ preventScroll: true });
      }
      opener = null;
    });
  }

  function onKeydown(e) {
    if (!isPresenterShortcut(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (dialogOpen()) return;
    if (active) {
      // Already on: the shortcut moves focus into the panel, and back to the page from there.
      if (panel.contains(document.activeElement)) {
        const target = document.querySelector('#app h1') ?? document.querySelector('#app');
        target?.setAttribute?.('tabindex', '-1');
        target?.focus?.({ preventScroll: true });
      } else {
        panel.querySelector('#presenter-level')?.focus({ preventScroll: true });
      }
      return;
    }
    openPinDialog(ctx, open);
  }
  document.addEventListener('keydown', onKeydown, true);

  return {
    get active() {
      return active;
    },
    open,
    exit,
  };
}
